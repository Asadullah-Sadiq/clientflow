import express from 'express'
import helmet from 'helmet'

const app = express()

app.use(helmet())

app.get('/api/health', (request, response) => {
  response.set('Cache-Control', 'no-store')
  response.json({ status: 'ok' })
})

app.use('/api', (request, response) => {
  response.status(404).json({ message: 'API route not found' })
})

export default app
