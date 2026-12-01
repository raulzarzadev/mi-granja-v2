import { getApp, getApps, initializeApp } from 'firebase/app'
import {
  browserLocalPersistence,
  browserSessionPersistence,
  connectAuthEmulator,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
} from 'firebase/auth'
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'
import { connectStorageEmulator, getStorage } from 'firebase/storage'

const firebaseConfig = process.env.NEXT_PUBLIC_FIREBASE_CONFIG
  ? JSON.parse(process.env.NEXT_PUBLIC_FIREBASE_CONFIG)
  : '{}'

// Inicializar Firebase (evitar re-init en HMR)
const isNewApp = getApps().length === 0
const app = isNewApp ? initializeApp(firebaseConfig) : getApp()

const useEmulator =
  typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_USE_EMULATOR === 'true'

// Restaurar la sesión sin preparar el iframe OAuth: Safari puede dejarlo pendiente.
// El resolver de ventanas se proporciona solo cuando el usuario inicia Google.
export const auth = isNewApp
  ? initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
    })
  : getAuth(app)

// Inicializar Cloud Firestore con persistencia offline (IndexedDB, multi-tab)
// initializeFirestore solo se puede llamar una vez; en HMR usamos getFirestore
export const db = isNewApp
  ? initializeFirestore(app, {
      // El emulador local puede saturar WebChannel con HMR y listeners persistentes.
      experimentalForceLongPolling: useEmulator,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    })
  : getFirestore(app)

// Inicializar Cloud Storage y obtener una referencia al servicio
export const storage = getStorage(app)

// Conectar a emuladores en desarrollo
if (useEmulator) {
  console.log('🔧 Conectando a Firebase Emulators...')
  try {
    const emulatorHost = '127.0.0.1'
    connectAuthEmulator(
      auth,
      `http://${emulatorHost}:${process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_PORT || 9299}`,
      { disableWarnings: true },
    )
    // Usar el proxy de Next en el cliente evita CORS/acceso local en Safari.
    // Los procesos sin navegador siguen conectando directamente al emulador.
    const firestoreHost = typeof window !== 'undefined' ? window.location.hostname : emulatorHost
    const firestorePort =
      typeof window !== 'undefined'
        ? Number(window.location.port || 80)
        : Number(process.env.NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_PORT || 8180)
    connectFirestoreEmulator(db, firestoreHost, firestorePort)
    connectStorageEmulator(
      storage,
      firestoreHost,
      typeof window !== 'undefined'
        ? firestorePort
        : Number(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_PORT || 9399),
    )
    console.log('✅ Firebase Emulators conectados')
  } catch (_e) {
    // Emuladores ya conectados (HMR)
  }
}

export default app
