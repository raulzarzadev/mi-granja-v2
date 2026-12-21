import type { FarmPendingTask } from '@/hooks/useFarmPendingTasks'
import type { Reminder } from '@/types'

// Los avisos guardados pueden vencer a medianoche y la tarea a la hora del nacimiento.
const weaningKey = (number: string, date: Date) =>
  `${new Date(date).toDateString()}|${number.trim().toUpperCase()}`

export function independentReminders(reminders: Reminder[], tasks: FarmPendingTask[]) {
  const weanings = new Set(
    tasks
      .filter((task) => task.kind === 'destete' && task.animal.animalNumber)
      .map((task) => weaningKey(task.animal.animalNumber, task.dueDate)),
  )
  if (!weanings.size) return reminders
  return reminders.filter((reminder) => {
    if (reminder.completed) return true
    const match = /^Destete pendiente:\s*(.+)$/i.exec(reminder.title.trim())
    if (!match) return true
    const numbers = reminder.animalNumbers?.length
      ? reminder.animalNumbers
      : [reminder.animalNumber]
    if (
      numbers.length !== 1 ||
      !numbers[0] ||
      numbers[0].trim().toUpperCase() !== match[1].trim().toUpperCase()
    )
      return true
    return !weanings.has(weaningKey(numbers[0], reminder.dueDate))
  })
}
