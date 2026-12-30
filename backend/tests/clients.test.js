import { beforeEach, expect, test, vi } from 'vitest'
import request from 'supertest'
import { randomBytes } from 'node:crypto'

const store = new Map()
let nextId = 0
const ref = (path, id) => ({ id, path: path + '/' + id })
const collection = path => ({
        doc: id => ref(path, id),
        add: async item => { const id = String(++nextId).padStart(20, '0'); store.set(path + '/' + id, item); return ref(path, id) },
        orderBy() { return this },
        limit() { return this },
        get: async () => ({ docs: [...store.entries()].filter(([key]) => key.startsWith(path + '/')).map(([key, value]) => ({ id: key.slice(path.length + 1), data: () => value })) })
})
const db = { collection, runTransaction: async cb => cb({ get: async ref => ({ exists: store.has(ref.path), data: () => store.get(ref.path) }), update: (ref, data) => store.set(ref.path, { ...store.get(ref.path), ...data }), delete: ref => store.delete(ref.path) }) }
vi.mock('../src/db.js', () => ({ getDb: async () => db, checkFirestore: async () => 'ok', reportDatabaseError: vi.fn() }))
vi.mock('../src/utils/session.js', async importOriginal => ({ ...await importOriginal(), readSession: async req => req.get('x-test-user') ? { userId: req.get('x-test-user'), stage: req.get('x-test-stage') || 'full' } : null }))
process.env.NODE_ENV = 'test'
process.env.APP_ORIGIN = 'http://localhost:5173'
process.env.JWT_SECRET = randomBytes(32).toString('base64')
process.env.MFA_ENC_KEY = randomBytes(32).toString('base64')
const { default: app } = await import('../src/app.js')
beforeEach(() => { store.clear(); nextId = 0 })
const call = (method, path, user, stage = 'full') => { const r = request(app)[method](path).set('Origin', process.env.APP_ORIGIN); return user ? r.set('x-test-user', user).set('x-test-stage', stage) : r }
test('requires a full session for every client operation', async () => {
    for (const [method, path] of [['get', '/api/clients'], ['post', '/api/clients'], ['patch', '/api/clients/00000000000000000001'], ['delete', '/api/clients/00000000000000000001']]) { expect((await call(method, path)).status).toBe(401); expect((await call(method, path, 'alice', 'verify')).status).toBe(403) }
})
test('rejects invalid payloads, unknown fields and IDs', async () => {
    for (const body of [{}, { name: '  ' }, { name: 'Acme', email: 'bad' }, { name: 'Acme', ownerId: 'bob' }, { name: 'Acme', createdAt: 1 }]) expect((await call('post', '/api/clients', 'alice').send(body)).status).toBe(400)
    expect((await call('patch', '/api/clients/not-an-id', 'alice').send({ name: 'X' })).status).toBe(400)
    expect((await call('delete', '/api/clients/not-an-id', 'alice')).status).toBe(400)
    expect((await call('patch', '/api/clients/00000000000000000001', 'alice').send({})).status).toBe(400)
})
test('CRUD stays within the authenticated owner scope', async () => {
    const created = await call('post', '/api/clients', 'alice').send({ name: ' Acme ', email: 'a@example.com' })
    expect(created.status).toBe(201)
    expect(created.body.item.name).toBe('Acme')
    const url = '/api/clients/' + created.body.item.id
    expect((await call('get', '/api/clients', 'alice')).body.items).toHaveLength(1)
    expect((await call('get', '/api/clients', 'bob')).body.items).toEqual([])
    expect((await call('patch', url, 'bob').send({ name: 'Stolen' })).status).toBe(404)
    expect((await call('delete', url, 'bob')).status).toBe(404)
    const updated = await call('patch', url, 'alice').send({ notes: 'updated' })
    expect(updated.status).toBe(200)
    expect(updated.body.item).toMatchObject({ name: 'Acme', notes: 'updated' })
    expect((await call('delete', url, 'alice')).status).toBe(204)
    expect((await call('get', '/api/clients', 'alice')).body.items).toEqual([])
})