import { createHash, randomBytes } from 'node:crypto'
import { beforeEach, expect, test, vi } from 'vitest'
import request from 'supertest'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

const documents = new Map()
const database = {
  doc(path) {
    return {
      async create(data) {
        if (documents.has(path)) throw Object.assign(new Error('Duplicate'), { code: 6 })
        documents.set(path, data)
      },
      async get() {
        return { data: () => documents.get(path) }
      },
      async delete() {
        documents.delete(path)
      },
    }
  },
}

vi.mock('../src/db.js', () => ({
  getDb: () => database,
  reportDatabaseError: vi.fn(),
  checkFirestore: async () => 'ok',
}))

const origin = 'http://localhost:5173'
const secret = randomBytes(32)
const credentials = { email: 'test@example.com', password: 'example password' }
const account = { ...credentials, name: 'Test User' }
const userId = createHash('sha256').update(credentials.email).digest('hex')
const userPath = `users/${userId}`
let app

beforeEach(async () => {
  documents.clear()
  vi.resetModules() // Each test gets fresh in-memory rate limits.
  process.env.NODE_ENV = 'test'
  process.env.APP_ORIGIN = origin
  process.env.JWT_SECRET = secret.toString('base64')
  process.env.MFA_ENC_KEY = randomBytes(32).toString('base64')
  app = (await import('../src/app.js')).default
})

function post(action, body) {
  return request(app).post(`/api/auth/${action}`).set('Origin', origin).send(body)
}

async function signIn(enrolled = false) {
  await post('register', account).expect(201)
  documents.get(userPath).mfaEnabled = enrolled
  const login = await post('login', credentials).expect(200)
  const cookie = login.headers['set-cookie'][0]
  const token = cookie.split(';')[0].slice('cf_session='.length)
  const claims = jwt.verify(token, secret, {
    algorithms: ['HS256'], issuer: 'clientflow', audience: 'clientflow',
  })
  return { login, cookie, claims, header: `cf_session=${token}` }
}

test('registers once under the normalized email hash, even with concurrent requests', async () => {
  const attempts = await Promise.all([
    post('register', account),
    post('register', { ...account, email: ' TEST@Example.com ' }),
  ])
  expect(attempts.map(result => result.status).sort()).toEqual([201, 409])
  expect(documents.size).toBe(1)
  const user = documents.get(userPath)
  expect(user.email).toBe(credentials.email)
  expect(user.mfaEnabled).toBe(false)
  expect(user).not.toHaveProperty('password')
  expect(bcrypt.getRounds(user.passwordHash)).toBe(12)
  expect(await bcrypt.compare(credentials.password, user.passwordHash)).toBe(true)
  for (const result of attempts) {
    expect(Object.keys(result.body)).toEqual(['message'])
    expect(result.headers['set-cookie']).toBeUndefined()
  }
})

test('rejects invalid fields, extra privileges, and passwords shorter than eight characters', async () => {
  for (const invalid of [
    { name: ' ' }, { email: 'bad' }, { password: '1234567' },
    { password: '😀'.repeat(7) }, { mfaEnabled: true },
  ]) {
    await post('register', { ...account, ...invalid }).expect(400)
  }
  await post('login', { ...credentials, stage: 'full' }).expect(400)
  expect(documents.size).toBe(0)
})

test('accepts an eight-character password for registration and login', async () => {
  const password = 'eight123'
  await post('register', { ...account, password }).expect(201)
  await post('login', { ...credentials, password }).expect(200, { stage: 'enroll' })
})

test.each(['a'.repeat(72), 'é'.repeat(36), '😀'.repeat(18)])(
  'accepts 72 UTF-8 bytes and rejects 73 bytes on registration and login (case %#)',
  async password => {
    const oversized = password + 'a'
    await post('register', { ...account, password: oversized }).expect(400)
    expect(documents.size).toBe(0)
    await post('register', { ...account, password }).expect(201)
    await post('login', { ...credentials, password: oversized }).expect(400)
    expect(documents.size).toBe(1)
    await post('login', { ...credentials, password }).expect(200, { stage: 'enroll' })
  },
)

test('uses the same response for unknown users and incorrect passwords', async () => {
  await post('register', account).expect(201)
  const unknown = await post('login', { ...credentials, email: 'other@example.com' }).expect(401)
  const wrong = await post('login', { ...credentials, password: 'wrong' }).expect(401)
  expect(wrong.body).toEqual(unknown.body)
  expect(wrong.headers['set-cookie']).toBeUndefined()
  expect(documents.size).toBe(1)
})

test.each([[false, 'enroll'], [true, 'verify']])('password login with enrolled=%s grants only %s', async (enrolled, stage) => {
  const { login, cookie, claims, header } = await signIn(enrolled)
  expect(login.body).toEqual({ stage })
  expect(cookie).toContain('HttpOnly')
  expect(cookie).toContain('SameSite=Lax')
  expect(cookie).toContain('Max-Age=300')
  expect(claims.sub).toBe(userId)
  expect(claims.exp - claims.iat).toBe(300)
  expect(documents.get(`sessions/${claims.sid}`)).toMatchObject({ stage, userId, attempts: 0 })
  await request(app).get('/api/auth/session').set('Cookie', header)
    .expect('Cache-Control', 'no-store').expect(200, { stage })
  await request(app).get('/api/clients').set('Cookie', header).expect(403)
  await request(app).get('/api/clients').expect(401)
})

test('rejects tampered, expired, mismatched and revoked sessions', async () => {
  const { claims, header } = await signIn()
  const session = documents.get(`sessions/${claims.sid}`)
  const denied = cookie => request(app).get('/api/clients').set('Cookie', cookie).expect(401)
  await denied(header + 'invalid')
  for (const changes of [
    { exp: 1 }, { aud: 'other' }, { iss: 'other' }, { stage: 'full' }, { sid: '../invalid' },
  ]) {
    await denied('cf_session=' + jwt.sign({ ...claims, ...changes }, secret))
  }
  await denied('cf_session=' + jwt.sign(claims, secret, { algorithm: 'HS384' }))
  session.userId = 'a'.repeat(64)
  await denied(header)
  session.userId = userId
  session.stage = 'full'
  await denied(header)
  session.stage = 'enroll'
  session.expiresAtMs = Date.now() - 1
  await denied(header)
  await request(app).get('/api/auth/session').set('Cookie', header).expect(200, { stage: 'anonymous' })
})

test('logout removes the session, clears the cookie and blocks replay', async () => {
  const { header, claims } = await signIn()
  const result = await post('logout').set('Cookie', header).expect(204)
  expect(result.headers['set-cookie'][0]).toMatch(/^cf_session=;/)
  expect(documents.has(`sessions/${claims.sid}`)).toBe(false)
  await request(app).get('/api/clients').set('Cookie', header).expect(401)
  await post('logout').expect(204)
})

test('rejects missing or incorrect origins and oversized JSON', async () => {
  await request(app).post('/api/auth/register').send(account).expect(403)
  await request(app).post('/api/auth/logout').set('Origin', origin + '.example').expect(403)
  await post('login', { password: 'x'.repeat(33000) }).expect(413)
})

test('limits registration and login attempts independently', async () => {
  for (let i = 0; i < 5; i++) await post('register', {}).expect(400)
  await post('register', {}).expect(429)
  for (let i = 0; i < 10; i++) await post('login', {}).expect(400)
  await post('login', {}).expect(429)
})

test('sets Secure on both the production session cookie and its removal', async () => {
  vi.resetModules()
  process.env.NODE_ENV = 'production'
  app = (await import('../src/app.js')).default
  const { cookie, header } = await signIn()
  expect(cookie).toContain('; Secure')
  const result = await post('logout').set('Cookie', header).expect(204)
  expect(result.headers['set-cookie'][0]).toContain('; Secure')
})

test('rejects missing, malformed and reused startup secrets', async () => {
  vi.resetModules()
  delete process.env.JWT_SECRET
  await expect(import('../src/config.js')).rejects.toThrow('JWT_SECRET')

  vi.resetModules()
  process.env.JWT_SECRET = secret.toString('base64')
  process.env.MFA_ENC_KEY = 'too short'
  await expect(import('../src/config.js')).rejects.toThrow('MFA_ENC_KEY')

  vi.resetModules()
  process.env.MFA_ENC_KEY = process.env.JWT_SECRET
  await expect(import('../src/config.js')).rejects.toThrow('different keys')
})
