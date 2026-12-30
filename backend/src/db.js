import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const projectId = process.env.FIREBASE_PROJECT_ID?.trim()
const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST
let connection

async function connectFirestore() {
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
    throw new Error('Missing Firestore settings', { cause: 'missing-config' })
  }

  const credential = applicationDefault()
  // Resolve ADC before Firestore starts its own asynchronous client initialization.
  try {
    await credential.getAccessToken()
  } catch {
    throw new Error('Unable to authenticate with Firestore', { cause: 'invalid-credentials' })
  }
  return getFirestore(initializeApp({ projectId, credential }))
}

export async function getDb() {
  connection ??= connectFirestore().catch(error => {
    connection = undefined
    throw error
  })
  return connection
}

export function reportDatabaseError(error) {
  if (process.env.NODE_ENV !== 'development') return
  if (error.cause === 'missing-config') {
    console.error('Set FIREBASE_PROJECT_ID and GOOGLE_APPLICATION_CREDENTIALS in backend/.env.')
  } else if (error.cause === 'invalid-credentials') {
    console.error('Firebase authentication failed. Check GOOGLE_APPLICATION_CREDENTIALS, the key file and network access.')
  } else if (error.code === 7 || error.code === 'PERMISSION_DENIED') {
    console.error('Firestore denied access. Check the project ID and service account permissions.')
  } else if (error.code === 5) {
    console.error('Firestore database not found. Check the project ID and default database.')
  } else {
    console.error('Database request failed. Check Firestore connectivity and backend settings.')
  }
}

async function readHealthDocument() {
  const db = await getDb()
  // A missing document is also a successful read. No setup writes are needed.
  await db.doc('_health/connectivity').get()
  return 'ok'
}

export async function checkFirestore() {
  let timeout
  try {
    const deadline = new Promise(resolve => {
      timeout = setTimeout(() => resolve('unavailable'), 8000)
    })
    return await Promise.race([readHealthDocument(), deadline])
  } catch (error) {
    reportDatabaseError(error)
    return error.cause === 'missing-config' ? 'not_configured' : 'unavailable'
  } finally {
    clearTimeout(timeout)
  }
}
