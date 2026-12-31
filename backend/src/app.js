import express from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { checkFirestore } from './db.js'
import authRouter from './routes/auth.js'
import clientsRouter from './routes/clients.js'
import { checkOrigin, loadSession, requireFullSession } from './middleware/auth.js'
import { handleError } from './middleware/errors.js'

const app = express()

if (process.env.NODE_ENV === 'production') {
  // Nginx must replace X-Forwarded-For and X-Forwarded-Proto with the client IP and scheme.
  app.set('trust proxy', 'loopback')
}

app.use(helmet())
app.use('/api/auth', (request, response, next) => {
  response.set('Cache-Control', 'no-store')
  next()
})
app.use('/api', checkOrigin)
app.use(express.json({ limit: '32kb' }))
app.use(cookieParser())
app.use('/api/auth', authRouter)
app.use('/api/clients', (request, response, next) => { response.set('Cache-Control', 'no-store'); next() }, loadSession, requireFullSession, clientsRouter)

app.get('/api/health', async (request, response) => {
  const firestore = await checkFirestore()
  const healthy = firestore === 'ok'
  response.set('Cache-Control', 'no-store')
  response.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'unavailable',
    backend: 'ok',
    firestore,
  })
})

app.use('/api', (request, response) => {
  response.status(404).json({ message: 'API route not found' })
})

app.use(handleError)

export default app
