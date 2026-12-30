import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { jwtSecret } from '../config.js'
import { getDb } from '../db.js'

const cookieName = 'cf_session'
const lifetimeSeconds = 5 * 60
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
}
const tokenOptions = { issuer: 'clientflow', audience: 'clientflow' }

export async function issuePendingSession(response, userId, mfaEnabled) {
  const sid = randomUUID()
  const stage = mfaEnabled ? 'verify' : 'enroll'
  const token = jwt.sign({ sid, stage }, jwtSecret, {
    ...tokenOptions,
    subject: userId,
    algorithm: 'HS256',
    expiresIn: lifetimeSeconds,
  })

  const db = await getDb()
  await db.doc(`sessions/${sid}`).create({
    userId,
    stage,
    expiresAtMs: Date.now() + lifetimeSeconds * 1000,
    attempts: 0,
    pendingSecretEnc: null,
  })
  response.cookie(cookieName, token, { ...cookieOptions, maxAge: lifetimeSeconds * 1000 })
  return stage
}

export async function readSession(request) {
  const token = request.cookies[cookieName]
  if (!token) return null

  let claims
  try {
    claims = jwt.verify(token, jwtSecret, { ...tokenOptions, algorithms: ['HS256'] })
  } catch {
    return null
  }

  const { sid, sub, stage, exp } = claims
  if (!Number.isInteger(exp) || !['enroll', 'verify'].includes(stage)) return null
  if (typeof sub !== 'string' || !/^[a-f0-9]{64}$/.test(sub)) return null
  if (typeof sid !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(sid)) return null

  const db = await getDb()
  const snapshot = await db.doc(`sessions/${sid}`).get()
  const session = snapshot.data()
  if (!session || session.userId !== sub || session.stage !== stage) return null
  if (!Number.isFinite(session.expiresAtMs) || session.expiresAtMs <= Date.now()) return null
  return { sid, userId: sub, stage }
}

export async function revokeSession(session, response) {
  if (session) {
    const db = await getDb()
    await db.doc(`sessions/${session.sid}`).delete()
  }
  response.clearCookie(cookieName, cookieOptions)
}
