import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { generateSecret, generateURI, verify } from 'otplib'
import QRCode from 'qrcode'
import { mfaKey } from '../config.js'

const options = { algorithm: 'sha1', digits: 6, period: 30 }

export function createSecret() {
  return generateSecret({ length: 20 })
}

// Bind each encrypted value to its Firestore document so it cannot be swapped.
export function encryptSecret(secret, path) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', mfaKey, iv)
  cipher.setAAD(Buffer.from(path))
  const ciphertext = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()])
  return {
    iv: iv.toString('base64'),
    ciphertext: ciphertext.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
  }
}

export function decryptSecret(encrypted, path) {
  const iv = Buffer.from(encrypted.iv, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', mfaKey, iv, { authTagLength: 16 })
  decipher.setAAD(Buffer.from(path))
  decipher.setAuthTag(Buffer.from(encrypted.tag, 'base64'))
  const bytes = decipher.update(encrypted.ciphertext, 'base64')
  return Buffer.concat([bytes, decipher.final()]).toString('utf8')
}

export function enrollmentQr(secret, email) {
  const uri = generateURI({ ...options, issuer: 'ClientFlow', label: email, secret })
  return QRCode.toDataURL(uri, { width: 288, margin: 4 })
}

export async function verifiedStep(secret, token, nowMs) {
  const epoch = Math.floor(nowMs / 1000)
  const result = await verify({ ...options, secret, token, epoch, epochTolerance: 0 })
  return result.valid ? Math.floor(epoch / options.period) : null
}
