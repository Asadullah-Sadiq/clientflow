import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db.js'
import { maxMfaAttempts, newSession, setSessionCookie } from '../utils/session.js'
import { createSecret, decryptSecret, encryptSecret, enrollmentQr, verifiedStep } from '../utils/totp.js'

const router = Router()
const tokenSchema = z.strictObject({ token: z.string().regex(/^\d{6}$/) })
const windowMs = 5 * 60 * 1000

const expired = { status: 401, message: 'Your sign-in expired. Please sign in again.' }
const wrongStage = { status: 403, code: 'MFA_WRONG_STAGE', message: 'Check your sign-in and try again.' }
const exhausted = {
  status: 429,
  code: 'MFA_CHALLENGE_EXHAUSTED',
  message: 'Too many incorrect codes. Please sign in again.',
}

function rateLimited(windowEnd, now) {
  return {
    status: 429,
    code: 'MFA_RATE_LIMITED',
    message: 'Too many incorrect codes. Wait before trying again.',
    retryAfter: Math.ceil((windowEnd - now) / 1000),
  }
}

function sendFailure(response, result) {
  if (result.retryAfter) response.set('Retry-After', String(result.retryAfter))
  return response.status(result.status).json({ message: result.message, code: result.code })
}

// Re-read both records on every transaction retry, including after a competing login.
async function withChallenge(session, operation) {
  const db = await getDb()
  const sessionRef = db.doc(`sessions/${session.sid}`)
  const userRef = db.doc(`users/${session.userId}`)
  return db.runTransaction(async transaction => {
    const pending = (await transaction.get(sessionRef)).data()
    const user = (await transaction.get(userRef)).data()
    const now = Date.now()
    if (!pending || !user || pending.userId !== session.userId || pending.stage !== session.stage ||
        !(pending.expiresAtMs > now) || session.expiresAtMs <= now) {
      return expired
    }
    if (pending.stage === 'enroll' && user.mfaEnabled) {
      transaction.delete(sessionRef)
      return { status: 409, code: 'MFA_ALREADY_ENROLLED', message: 'MFA is already set up. Please sign in again.' }
    }
    if (pending.stage === 'verify' && !user.mfaEnabled) return wrongStage
    if (pending.attempts >= maxMfaAttempts) return exhausted
    return operation({ db, transaction, pending, user, sessionRef, userRef, now })
  })
}

router.use((request, response, next) => {
  if (!request.session) return sendFailure(response, expired)
  if (request.session.stage === 'full') return sendFailure(response, wrongStage)
  next()
})

router.post('/setup', async (request, response) => {
  if (request.session.stage !== 'enroll') return sendFailure(response, wrongStage)
  z.strictObject({}).parse(request.body ?? {})
  const result = await withChallenge(request.session, ({ transaction, pending, user, sessionRef }) => {
    if (pending.pendingSecretEnc) {
      return { secret: decryptSecret(pending.pendingSecretEnc, sessionRef.path), email: user.email }
    }
    const secret = createSecret()
    transaction.update(sessionRef, { pendingSecretEnc: encryptSecret(secret, sessionRef.path) })
    return { secret, email: user.email }
  })
  if (result.status) return sendFailure(response, result)
  const qrDataUrl = await enrollmentQr(result.secret, result.email)
  response.json({ qrDataUrl })
})

async function verifyChallenge(context, token) {
  const { db, transaction, pending, user, sessionRef, userRef, now } = context
  const enrolling = pending.stage === 'enroll'
  if (enrolling && !pending.pendingSecretEnc) {
    return { status: 409, code: 'MFA_SETUP_REQUIRED', message: 'Scan the QR code before verifying.' }
  }

  const inWindow = user.mfaWindowEndsAtMs > now
  const failures = inWindow ? user.mfaFailedAttempts : 0
  const windowEnd = inWindow ? user.mfaWindowEndsAtMs : now + windowMs
  if (failures >= maxMfaAttempts) return rateLimited(windowEnd, now)

  const secret = enrolling
    ? decryptSecret(pending.pendingSecretEnc, sessionRef.path)
    : decryptSecret(user.mfaSecretEnc, userRef.path)
  const step = await verifiedStep(secret, token, now)
  if (step === null || step <= user.lastTotpStep) {
    const attempts = pending.attempts + 1
    transaction.update(sessionRef, { attempts })
    transaction.update(userRef, { mfaFailedAttempts: failures + 1, mfaWindowEndsAtMs: windowEnd })
    // Return errors so Firestore commits the failed attempt before we respond.
    if (attempts >= maxMfaAttempts) return exhausted
    if (failures + 1 >= maxMfaAttempts) return rateLimited(windowEnd, now)
    return { status: 403, message: 'Invalid or expired code. Try a fresh code.' }
  }

  const updates = { lastTotpStep: step, mfaFailedAttempts: 0, mfaWindowEndsAtMs: 0 }
  if (enrolling) {
    updates.mfaEnabled = true
    updates.mfaSecretEnc = encryptSecret(secret, userRef.path)
  }
  const sid = randomUUID()
  const fullSession = newSession(pending.userId, 'full')
  transaction.update(userRef, updates)
  transaction.delete(sessionRef)
  transaction.create(db.doc(`sessions/${sid}`), fullSession)
  return { sid, fullSession }
}

router.post('/verify', async (request, response) => {
  const { token } = tokenSchema.parse(request.body)
  const result = await withChallenge(request.session, context => verifyChallenge(context, token))
  if (result.status) return sendFailure(response, result)
  setSessionCookie(response, result.sid, result.fullSession)
  response.json({ stage: 'full' })
})

export default router
