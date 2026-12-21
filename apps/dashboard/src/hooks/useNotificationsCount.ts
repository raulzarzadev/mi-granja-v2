'use client'

import { useFarmPendingTasks } from '@/hooks/useFarmPendingTasks'
import { useReminders } from '@/hooks/useReminders'
import { independentReminders } from '@/lib/pending-reminders'

/**
 * Avisos que piden atención: recordatorios de hoy y vencidos más partos y destetes
 * vencidos (los próximos no cuentan). Lo comparten la campana y la pestaña Recordatorios.
 */
export function useNotificationsCount() {
  const { reminders, getOverdueReminders, getTodayReminders } = useReminders()
  const overdueTasks = useFarmPendingTasks().filter((task) => task.daysUntil < 0)
  const dueReminders = independentReminders(
    [...getOverdueReminders(), ...getTodayReminders()],
    overdueTasks,
  )
  return { count: dueReminders.length + overdueTasks.length, overdueTasks, dueReminders, reminders }
}
