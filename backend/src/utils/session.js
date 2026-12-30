import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { jwtSecret } from '../config.js'
import { getDb } from '../db.js'

const cookieName = 'cf_session'
export const maxMfaAttempts = 5
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
}
const tokenOptions = { issuer: 'clientflow', audience: 'clientflow' }

function lifetimeSeconds(stage) {
  return stage === 'full' ? 8 * 60 * 60 : 5 * 60
}

export function newSession(userId, stage) {
  return {
    userId,
    stage,
    expiresAtMs: (Math.floor(Date.now() / 1000) + lifetimeSeconds(stage)) * 1000,
    attempts: 0,
    pendingSecretEnc: null,
  }
}

export function setSessionCookie(response, sid, session) {
  const { userId, stage, expiresAtMs } = session
  const exp = expiresAtMs / 1000
  const token = jwt.sign({ sid, stage, exp, iat: exp - lifetimeSeconds(stage) }, jwtSecret, {
    ...tokenOptions,
    subject: userId,
    algorithm: 'HS256',
  })
  response.set('X-Session-TTL-Ms', String(Math.max(0, expiresAtMs - Date.now())))
  response.cookie(cookieName, token, { ...cookieOptions, maxAge: lifetimeSeconds(stage) * 1000 })
}

export async function issuePendingSession(response, userId, mfaEnabled) {
  const sid = randomUUID()
  const stage = mfaEnabled ? 'verify' : 'enroll'
  const session = newSession(userId, stage)
  const db = await getDb()
  await db.doc(`sessions/${sid}`).create(session)
  setSessionCookie(response, sid, session)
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
  if (!Number.isInteger(exp) || !['enroll', 'verify', 'full'].includes(stage)) return null
  if (typeof sub !== 'string' || !/^[a-f0-9]{64}$/.test(sub)) return null
  if (typeof sid !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(sid)) return null

  const db = await getDb()
  const snapshot = await db.doc(`sessions/${sid}`).get()
  const session = snapshot.data()
  if (!session || session.userId !== sub || session.stage !== stage) return null
  if (!Number.isFinite(session.expiresAtMs) || session.expiresAtMs <= Date.now()) return null
  return {
    sid,
    userId: sub,
    stage,
    attempts: session.attempts,
    expiresAtMs: Math.min(exp * 1000, session.expiresAtMs),
  }
}

export async function revokeSession(session, response) {
  if (session) {
    const db = await getDb()
    await db.doc(`sessions/${session.sid}`).delete()
  }
  response.clearCookie(cookieName, cookieOptions)
}
