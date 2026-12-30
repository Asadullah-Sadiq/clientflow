import express from 'express'
import helmet from 'helmet'
import { checkFirestore } from './db.js'

const app = express()

app.use(helmet())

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

export default app
