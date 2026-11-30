import type { FarmExpense } from '@mi-granja/shared/types/expenses'
import { createSlice, type PayloadAction } from '@reduxjs/toolkit'

const slice = createSlice({
  name: 'expenses',
  initialState: { scope: '', items: [] as FarmExpense[] },
  reducers: {
    setExpenses: (state, action: PayloadAction<{ scope: string; items: FarmExpense[] }>) => {
      state.scope = action.payload.scope
      state.items = action.payload.items
    },
  },
})
export const { setExpenses } = slice.actions
export const expensesReducer = slice.reducer
