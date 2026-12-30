import { createHash, randomBytes } from 'node:crypto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { generate } from 'otplib'
import request from 'supertest'

// Transactions work on a private copy. Retry if another commit won the race.
let documents
const database = {
  doc(path) {
    return {
      path,
      async get() { return { data: () => documents.get(path) } },
      async create(data) {
        if (documents.has(path)) throw new Error('Duplicate test document')
        documents.set(path, data)
      },
      async delete() { documents.delete(path) },
    }
  },
  async runTransaction(callback) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const original = documents
      const draft = structuredClone(original)
      const result = await callback({
        async get(ref) { return { data: () => draft.get(ref.path) } },
        update(ref, fields) { Object.assign(draft.get(ref.path), fields) },
        delete(ref) { draft.delete(ref.path) },
        create(ref, fields) {
          if (draft.has(ref.path)) throw new Error('Duplicate test document')
          draft.set(ref.path, fields)
        },
      })
      if (documents !== original) continue
      documents = draft
      return result
    }
    throw new Error('Too many transaction retries')
  },
}

vi.mock('../src/db.js', () => ({
  getDb: async () => database,
  checkFirestore: async () => 'ok',
  reportDatabaseError: vi.fn(),
}))

const origin = 'http://localhost:5173'
process.env.NODE_ENV = 'test'
process.env.APP_ORIGIN = origin
process.env.JWT_SECRET = randomBytes(32).toString('base64')
process.env.MFA_ENC_KEY = randomBytes(32).toString('base64')
const { default: app } = await import('../src/app.js')
const { issuePendingSession } = await import('../src/utils/session.js')
const { decryptSecret, verifiedStep } = await import('../src/utils/totp.js')

const credentials = { email: 'test@example.com', password: 'temporary password' }
const userId = createHash('sha256').update(credentials.email).digest('hex')
const userPath = `users/${userId}`
const user = () => documents.get(userPath)
let now

beforeEach(() => {
  now = 1800000010000
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  documents = new Map([[userPath, {
    email: credentials.email, name: 'Test User', mfaEnabled: false, lastTotpStep: -1,
    mfaFailedAttempts: 0, mfaWindowEndsAtMs: 0, mfaSecretEnc: null,
  }]])
})

afterEach(() => vi.restoreAllMocks())

function post(action, cookie, body = {}) {
  return request(app).post('/api/auth/' + action).set('Origin', origin).set('Cookie', cookie).send(body)
}

function session(cookie) {
  return request(app).get('/api/auth/session').set('Cookie', cookie)
}

async function challenge() {
  let cookie
  const response = {
    set() {},
    cookie(name, value) { cookie = name + '=' + value },
  }
  await issuePendingSession(response, userId, user().mfaEnabled)
  const path = Array.from(documents.keys()).at(-1)
  return { cookie, path }
}

async function setup() {
  const pending = await challenge()
  const result = await post('mfa/setup', pending.cookie).expect(200)
  const encrypted = documents.get(pending.path).pendingSecretEnc
  const secret = decryptSecret(encrypted, pending.path)
  return { ...pending, secret, encrypted, result }
}

function code(secret, offset = 0) {
  return generate({ secret, epoch: Math.floor(now / 1000) + offset, digits: 6, period: 30, algorithm: 'sha1' })
}

function wrongCode(token) {
  return token === '000000' ? '111111' : '000000'
}

test('matches a six-digit SHA-1 reference code, including a leading zero', async () => {
  // RFC 6238 SHA-1 test secret and the last six digits of the 1111111109 vector.
  const sample = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
  expect(await verifiedStep(sample, '081804', 1111111109000)).toBe(37037036)
})

test('password login, enrollment, refresh, logout and a later verification login', async () => {
  documents.clear()
  await post('register', '', { name: 'Test User', ...credentials }).expect(201)
  const agent = request.agent(app)
  const send = (action, body) => agent.post('/api/auth/' + action).set('Origin', origin).send(body)
  await send('login', credentials).expect(200, { stage: 'enroll' })
  await send('mfa/setup', {}).expect(200)
  const path = Array.from(documents.keys()).at(-1)
  const secret = decryptSecret(documents.get(path).pendingSecretEnc, path)
  await send('mfa/verify', { token: await code(secret) }).expect(200, { stage: 'full' })
  await agent.get('/api/auth/session').expect(200, {
    stage: 'full', user: { name: 'Test User', email: credentials.email },
  })
  await send('logout', {}).expect(204)
  await agent.get('/api/auth/session').expect(200, { stage: 'anonymous' })
  await send('login', credentials).expect(200, { stage: 'verify' })
  await send('mfa/setup', {}).expect(403)
  await send('mfa/verify', { token: await code(secret) }).expect(403)
  now += 30000
  await send('mfa/verify', { token: await code(secret) }).expect(200, { stage: 'full' })
  expect(user().mfaFailedAttempts).toBe(0)
})

test('repeated setup reuses a single encrypted secret and sends only the QR', async () => {
  const { cookie, result, path, secret, encrypted } = await setup()
  const again = await post('mfa/setup', cookie).expect('Cache-Control', 'no-store').expect(200)
  expect(Object.keys(result.body)).toEqual(['qrDataUrl'])
  expect(result.body.qrDataUrl.startsWith('data:image/png;base64,')).toBe(true)
  expect(again.body.qrDataUrl === result.body.qrDataUrl).toBe(true)
  expect(JSON.stringify(documents.get(path)).includes(secret)).toBe(false)
  expect(() => decryptSecret(encrypted, userPath)).toThrow()
  expect(() => decryptSecret({ ...encrypted, tag: Buffer.alloc(16).toString('base64') }, path)).toThrow()
  expect(user().mfaEnabled).toBe(false)
})

test('rotates the challenge into a fresh eight-hour session only once', async () => {
  const { cookie, secret, path, encrypted } = await setup()
  const token = await code(secret)
  const attempts = await Promise.all([post('mfa/verify', cookie, { token }), post('mfa/verify', cookie, { token })])
  expect(attempts.map(item => item.status).sort()).toEqual([200, 401])
  const success = attempts.find(item => item.status === 200)
  expect(success.body).toEqual({ stage: 'full' })
  expect(success.headers['cache-control']).toBe('no-store')
  const fullCookie = success.headers['set-cookie'][0]
  expect(fullCookie.includes('Max-Age=28800')).toBe(true)
  expect(fullCookie.includes('HttpOnly')).toBe(true)
  expect(fullCookie.includes('SameSite=Lax')).toBe(true)
  expect(documents.has(path)).toBe(false)
  expect(documents.size).toBe(2)
  expect(user().mfaSecretEnc.iv === encrypted.iv).toBe(false)
  expect(decryptSecret(user().mfaSecretEnc, userPath) === secret).toBe(true)
  await session(cookie).expect(200, { stage: 'anonymous' })
  const full = fullCookie.split(';')[0]
  await post('mfa/verify', full, { token }).expect(403)
  await post('mfa/setup', full).expect(403)
  now += 8 * 3600000
  await session(full).expect(200, { stage: 'anonymous' })
})

test('rejects missing sessions, missing setup, malformed tokens and expired challenges', async () => {
  await post('mfa/setup', '').expect(401)
  const { cookie, path } = await challenge()
  const missing = await post('mfa/verify', cookie, { token: '000000' }).expect(409)
  expect(missing.body.code).toBe('MFA_SETUP_REQUIRED')
  for (const token of [123456, '00000', '12345x', '1234567']) {
    await post('mfa/verify', cookie, { token }).expect('Cache-Control', 'no-store').expect(400)
  }
  expect(documents.get(path).attempts).toBe(0)
  now += 300000
  await post('mfa/setup', cookie).expect(401)
  await post('mfa/verify', cookie, { token: '000000' }).expect(401)
})

test('rejects adjacent time steps and invalid codes without granting a full session', async () => {
  const { cookie, path, secret } = await setup()
  const current = await code(secret)
  for (const token of [await code(secret, -30), await code(secret, 30), wrongCode(current)]) {
    await post('mfa/verify', cookie, { token }).expect(403)
  }
  expect(documents.get(path).attempts).toBe(3)
  expect(user().mfaFailedAttempts).toBe(3)
  await session(cookie).expect(200, { stage: 'enroll' })
})

test('fifth failed code exhausts a challenge and a fresh challenge retains the account limit', async () => {
  const { cookie, secret, path } = await setup()
  const token = wrongCode(await code(secret))
  for (let i = 0; i < 4; i++) await post('mfa/verify', cookie, { token }).expect(403)
  const blocked = await post('mfa/verify', cookie, { token }).expect(429)
  expect(blocked.body.code).toBe('MFA_CHALLENGE_EXHAUSTED')
  await post('mfa/verify', cookie, { token: await code(secret) }).expect(429)
  expect(documents.get(path).attempts).toBe(5)
  await session(cookie).expect(200, { stage: 'anonymous' })
  now += 30000
  const other = await setup()
  const limited = await post('mfa/verify', other.cookie, { token: await code(other.secret) }).expect(429)
  expect(limited.body.code).toBe('MFA_RATE_LIMITED')
  expect(limited.headers['retry-after']).toBe('270')
  expect(documents.get(other.path).attempts).toBe(0)
  now += 270000
  await post('mfa/verify', other.cookie, { token: await code(other.secret) }).expect(200)
  expect(user().mfaWindowEndsAtMs).toBe(0)
})

test('counts concurrent failures across two pending challenges without losing increments', async () => {
  const first = await setup()
  const second = await setup()
  const fail = async pending => post('mfa/verify', pending.cookie, { token: wrongCode(await code(pending.secret)) })
  await Promise.all([fail(first), fail(second)])
  await Promise.all([fail(first), fail(second)])
  const results = await Promise.all([fail(first), fail(second)])
  expect(results.map(result => result.body.code)).toEqual(['MFA_RATE_LIMITED', 'MFA_RATE_LIMITED'])
  expect(user().mfaFailedAttempts).toBe(5)
})

test('only one of two verification sessions can accept the same time step', async () => {
  const first = await setup()
  await post('mfa/verify', first.cookie, { token: await code(first.secret) }).expect(200)
  now += 30000
  const left = await challenge()
  const right = await challenge()
  const token = await code(first.secret)
  const results = await Promise.all([
    post('mfa/verify', left.cookie, { token }),
    post('mfa/verify', right.cookie, { token }),
  ])
  expect(results.map(result => result.status).sort()).toEqual([200, 403])
  expect(user().lastTotpStep).toBe(Math.floor(now / 30000))
})

test('a failed transaction never sets a full cookie or consumes the pending session', async () => {
  const { path, cookie, secret } = await setup()
  const token = await code(secret)
  vi.spyOn(database, 'runTransaction').mockRejectedValueOnce(new Error('private database detail'))
  const result = await post('mfa/verify', cookie, { token }).expect(500)
  expect(result.headers['set-cookie']).toBeUndefined()
  expect(result.text.includes('private database detail')).toBe(false)
  expect(documents.get(path).stage).toBe('enroll')
  expect(user().mfaEnabled).toBe(false)
  await post('mfa/verify', cookie, { token }).expect(200)
})

test('a stale enrollment cannot overwrite the winning secret, including on a later setup request', async () => {
  const first = await setup()
  const second = await setup()
  const stale = await challenge()
  const submit = async item => post('mfa/verify', item.cookie, { token: await code(item.secret) })
  const results = await Promise.all([submit(first), submit(second)])
  expect(results.map(result => result.status).sort()).toEqual([200, 409])
  const winner = results[0].status === 200 ? first : second
  const conflict = await post('mfa/setup', stale.cookie).expect(409)
  expect(conflict.body.code).toBe('MFA_ALREADY_ENROLLED')
  expect(decryptSecret(user().mfaSecretEnc, userPath) === winner.secret).toBe(true)
  expect(documents.size).toBe(2)
})
