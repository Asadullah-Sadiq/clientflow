import { appOrigin } from '../config.js'
import { readSession } from '../utils/session.js'

export function checkOrigin(request, response, next) {
  const isMutation = ['POST', 'PATCH', 'DELETE'].includes(request.method)
  if (isMutation && request.get('Origin') !== appOrigin) {
    return response.status(403).json({ message: 'Request origin is not allowed.' })
  }
  next()
}

export async function loadSession(request, response, next) {
  request.session = await readSession(request)
  next()
}

export function requireFullSession(request, response, next) {
  if (!request.session) {
    return response.status(401).json({ message: 'Sign in to continue.' })
  }
  if (request.session.stage !== 'full') {
    return response.status(403).json({ message: 'MFA verification is required.' })
  }
  next()
}
