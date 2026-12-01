import { getApps } from 'firebase/app'
import { getAuth, initializeAuth } from 'firebase/auth'

jest.mock('firebase/app', () => ({
  getApps: jest.fn(() => []),
  getApp: () => 'app',
  initializeApp: () => 'app',
}))
jest.mock('firebase/auth', () => ({
  initializeAuth: jest.fn(() => 'auth'),
  getAuth: jest.fn(() => 'existing-auth'),
  connectAuthEmulator: jest.fn(),
  indexedDBLocalPersistence: 'indexeddb',
  browserLocalPersistence: 'local',
  browserSessionPersistence: 'session',
}))
jest.mock('firebase/firestore', () => ({
  getFirestore: () => 'db',
  initializeFirestore: () => 'db',
  persistentLocalCache: jest.fn(),
  persistentMultipleTabManager: jest.fn(),
  connectFirestoreEmulator: jest.fn(),
}))
jest.mock('firebase/storage', () => ({
  getStorage: () => 'storage',
  connectStorageEmulator: jest.fn(),
}))
beforeEach(() => jest.clearAllMocks())
it('restores persisted accounts without initializing the OAuth iframe', () => {
  jest.mocked(getApps).mockReturnValue([])
  jest.isolateModules(() => {
    require('@mi-granja/shared/lib/firebase')
  })
  expect(initializeAuth).toHaveBeenCalledWith('app', {
    persistence: ['indexeddb', 'local', 'session'],
  })
  expect(initializeAuth.mock.calls[0]?.[1]).not.toHaveProperty('popupRedirectResolver')
})
it('reuses the existing auth instance during HMR', () => {
  jest.mocked(getApps).mockReturnValue(['app'] as any)
  jest.isolateModules(() => {
    require('@mi-granja/shared/lib/firebase')
  })
  expect(initializeAuth).not.toHaveBeenCalled()
  expect(getAuth).toHaveBeenCalledWith('app')
})
