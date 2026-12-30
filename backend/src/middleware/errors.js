import { ZodError } from 'zod'
import { reportDatabaseError } from '../db.js'

export function handleError(error, request, response, next) {
  if (response.headersSent) return next(error)
  if (error instanceof ZodError || error.type === 'entity.parse.failed') {
    return response.status(400).json({ message: 'Check the form fields and try again.' })
  }
  if (error.type === 'entity.too.large') {
    return response.status(413).json({ message: 'Request too large.' })
  }
  reportDatabaseError(error)
  if (error.cause === 'missing-config' || error.cause === 'invalid-credentials') {
    return response.status(503).json({ message: 'Database connection unavailable. Please try again later.' })
  }
  response.status(500).json({ message: 'Unable to complete the request. Please try again.' })
}
