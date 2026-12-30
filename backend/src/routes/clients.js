import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db.js'

const router = Router()
const fields = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().pipe(z.union([z.literal(''), z.email().max(254)])).optional(),
  phone: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(2000).optional(),
})
const patch = fields.partial().refine(data => Object.keys(data).length > 0)
const idSchema = z.string().regex(/^[a-zA-Z0-9]{20}$/)

router.param('id', (req, res, next, id) => {
  idSchema.parse(id)
  next()
})

function clientsFor(db, req) {
  return db.collection(`users/${req.session.userId}/clients`)
}

router.get('/', async (req, res) => {
  const db = await getDb()
  const snapshot = await clientsFor(db, req).orderBy('createdAt', 'desc').limit(100).get()
  res.json({ items: snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })) })
})

router.post('/', async (req, res) => {
  const data = fields.parse(req.body)
  const db = await getDb()
  const now = Date.now()
  const item = { ...data, createdAt: now, updatedAt: now }
  const ref = await clientsFor(db, req).add(item)
  res.status(201).json({ item: { ...item, id: ref.id } })
})

router.patch('/:id', async (req, res) => {
  const changes = patch.parse(req.body)
  const db = await getDb()
  const ref = clientsFor(db, req).doc(req.params.id)
  const item = await db.runTransaction(async tx => {
    const current = await tx.get(ref)
    if (!current.exists) return null
    const update = { ...changes, updatedAt: Date.now() }
    tx.update(ref, update)
    return { ...current.data(), ...update, id: ref.id }
  })
  if (!item) return res.status(404).json({ message: 'Client not found.' })
  res.json({ item })
})

router.delete('/:id', async (req, res) => {
  const db = await getDb()
  const ref = clientsFor(db, req).doc(req.params.id)
  const deleted = await db.runTransaction(async tx => {
    if (!(await tx.get(ref)).exists) return false
    tx.delete(ref)
    return true
  })
  if (!deleted) return res.status(404).json({ message: 'Client not found.' })
  res.sendStatus(204)
})

export default router
