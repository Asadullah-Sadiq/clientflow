import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const projectId = process.env.FIREBASE_PROJECT_ID?.trim()
const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST
let db

function connectFirestore() {
  if (emulatorHost) {
    if (process.env.NODE_ENV === 'production' || !projectId?.startsWith('demo-')) {
      throw new Error('The emulator requires a demo project outside production.')
    }
    return getFirestore(initializeApp({ projectId }))
  }

  if (process.env.NODE_ENV === 'test') {
    throw new Error('Tests require the Firestore emulator.')
  }

  if (!projectId || !process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()) {
    return null
  }

  return getFirestore(initializeApp({ projectId, credential: applicationDefault() }))
}

export async function checkFirestore() {
  let timeout
  try {
    db ??= connectFirestore()
    if (!db) return 'not_configured'

    // A missing document is also a successful read. No setup writes are needed.
    const read = db.doc('_health/connectivity').get().then(() => 'ok')
    const deadline = new Promise(resolve => {
      timeout = setTimeout(() => resolve('unavailable'), 8000)
    })
    return await Promise.race([read, deadline])
  } catch {
    return 'unavailable'
  } finally {
    clearTimeout(timeout)
  }
}
