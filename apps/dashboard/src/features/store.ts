import { configureStore } from '@reduxjs/toolkit'
import { animalRecordsReducer } from './animalRecords/animalRecordsSlice'
import { animalsReducer } from './animals/animalsSlice'
import { authReducer } from './auth/authSlice'
import { billingReducer } from './billing/billingSlice'
import { breedingReducer } from './breeding/breedingSlice'
import { expensesReducer } from './expenses/expensesSlice'
import { farmReducer } from './farm/farmSlice'
import { notificationPreferencesReducer } from './notifications/notificationPreferencesSlice'
import { remindersReducer } from './reminders/remindersSlice'
import { salesReducer } from './sales/salesSlice'

export const store = configureStore({
  reducer: {
    auth: authReducer,
    animals: animalsReducer,
    animalRecords: animalRecordsReducer,
    billing: billingReducer,
    breeding: breedingReducer,
    reminders: remindersReducer,
    farm: farmReducer,
    notificationPreferences: notificationPreferencesReducer,
    sales: salesReducer,
    expenses: expensesReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        // Deshabilitar verificación de serializabilidad ya que usamos serializeObj
        ignoredActions: [],
        ignoredPaths: [],
      },
    }),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
