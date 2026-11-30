'use client'
import { useSelector } from 'react-redux'
import type { RootState } from '@/features/store'
import { useFarmMembers } from '@/hooks/useFarmMembers'
import { canManageExpenses } from '@/lib/expenses'
export function useExpenseAccess() {
  const user = useSelector((state: RootState) => state.auth.user)
  const farm = useSelector((state: RootState) => state.farm.currentFarm)
  const { collaborators } = useFarmMembers(farm?.id)
  const member = collaborators.find((item) => item.userId === user?.id && item.isActive)
  return canManageExpenses(farm?.ownerId, user?.id, member?.role, member?.isActive)
}
