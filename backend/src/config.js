function readKey(name) {
  const value = process.env[name] ?? ''
  const key = Buffer.from(value, 'base64')
  if (key.length !== 32 || key.toString('base64') !== value) {
    throw new Error(`${name} must contain 32 random bytes encoded as Base64.`)
  }
  return key
}

export const appOrigin = process.env.APP_ORIGIN
const url = URL.parse(appOrigin)
if (!url || !['http:', 'https:'].includes(url.protocol) || url.origin !== appOrigin) {
  throw new Error('Set APP_ORIGIN to the exact frontend origin without a trailing slash.')
}
if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') {
  throw new Error('APP_ORIGIN must use HTTPS in production.')
}

export const jwtSecret = readKey('JWT_SECRET')
export const mfaKey = readKey('MFA_ENC_KEY')
if (jwtSecret.equals(mfaKey)) {
  throw new Error('Use different keys for JWT_SECRET and MFA_ENC_KEY.')
}
