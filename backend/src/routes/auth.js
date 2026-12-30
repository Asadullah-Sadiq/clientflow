import { createHash, randomUUID } from 'node:crypto'
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { getDb } from '../db.js'
import { loadSession } from '../middleware/auth.js'
import { issuePendingSession, maxMfaAttempts, revokeSession } from '../utils/session.js'
import mfaRouter from './mfa.js'

const router = Router()
const email = z.string().trim().toLowerCase().max(254).email()
const password = z.string().min(1).refine(value => Buffer.byteLength(value, 'utf8') <= 72)
const loginSchema = z.strictObject({ email, password })
const registerSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  email,
  password: password.refine(value => Array.from(value).length >= 8),
})

// Perform the same bcrypt work for an unknown email as for a wrong password.
const dummyHash = bcrypt.hashSync(randomUUID(), 12)

function userIdFor(email) {
  return createHash('sha256').update(email).digest('hex')
}

function limitAttempts(limit) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please try again later.' },
  })
}

router.post('/register', limitAttempts(5), async (request, response) => {
  const { name, email, password } = registerSchema.parse(request.body)
  const passwordHash = await bcrypt.hash(password, 12)
  const db = await getDb()
  const user = db.doc(`users/${userIdFor(email)}`)
  try {
    await user.create({
      name,
      email,
      passwordHash,
      mfaEnabled: false,
      mfaSecretEnc: null,
      lastTotpStep: -1,
      mfaFailedAttempts: 0,
      mfaWindowEndsAtMs: 0,
      createdAt: Date.now(),
    })
  } catch (error) {
    if (error.code === 6 || error.code === 'ALREADY_EXISTS') {
      return response.status(409).json({ message: 'Email already registered. Please sign in.' })
    }
    throw error
  }
  response.status(201).json({ message: 'Account created.' })
})

router.post('/login', limitAttempts(10), async (request, response) => {
  const { email, password } = loginSchema.parse(request.body)
  const userId = userIdFor(email)
  const db = await getDb()
  const snapshot = await db.doc(`users/${userId}`).get()
  const user = snapshot.data()
  const valid = await bcrypt.compare(password, user?.passwordHash ?? dummyHash)
  if (!user || !valid) {
    return response.status(401).json({ message: 'Email or password is incorrect.' })
  }

  const stage = await issuePendingSession(response, userId, user.mfaEnabled)
  response.json({ stage })
})

router.use('/mfa', loadSession, mfaRouter)

router.get('/session', loadSession, async (request, response) => {
  const session = request.session
  if (!session || session.attempts >= maxMfaAttempts) {
    return response.json({ stage: 'anonymous' })
  }
  response.set('X-Session-TTL-Ms', String(Math.max(0, session.expiresAtMs - Date.now())))
  if (session.stage !== 'full') return response.json({ stage: session.stage })

  const db = await getDb()
  const snapshot = await db.doc(`users/${session.userId}`).get()
  const user = snapshot.data()
  if (!user) return response.json({ stage: 'anonymous' })
  response.json({ stage: 'full', user: { name: user.name, email: user.email } })
})

router.post('/logout', loadSession, async (request, response) => {
  await revokeSession(request.session, response)
  response.sendStatus(204)
})

export default router
