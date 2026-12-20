'use client'

import { useRouter } from 'next/navigation'
import React, { useMemo, useState } from 'react'
import DashboardSearchBar from '@/components/Dashboard/DashboardSearchBar'
import FarmTaskRegister from '@/components/FarmTaskRegister'
import FirstReminderEmptyState from '@/components/FirstReminderEmptyState'
import HealthRemindersCard from '@/components/HealthRemindersCard'
import PendingTasksTable, { type PendingTableItem } from '@/components/PendingTasksTable'
import ReminderRow from '@/components/ReminderRow'
import Tabs from '@/components/Tabs'
import { type FarmPendingTask, useFarmPendingTasks } from '@/hooks/useFarmPendingTasks'
import { useReminders } from '@/hooks/useReminders'
import { normalizeAnimalSearch, valuesMatchSearch } from '@/lib/animal-search'
import { Reminder } from '@/types'

const startOfDay = (offsetDays = 0) => {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() + offsetDays)
  return date
}

const byDueDate = (a: Reminder, b: Reminder) =>
  new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()

/**
 * Lista única de pendientes: partos y destetes sin registrar (vencidos y de la
 * próxima semana) junto a los recordatorios, agrupados en vencidos, hoy y
 * próximos; completados colapsados al final.
 */
const RemindersTab: React.FC = () => {
  const router = useRouter()
  const { reminders, isLoading } = useReminders()

  const farmTasks = useFarmPendingTasks()
  const [registering, setRegistering] = useState<FarmPendingTask | null>(null)
  const [showCompleted, setShowCompleted] = useState(false)
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    if (!normalizeAnimalSearch(search)) return reminders
    return reminders.filter((r) =>
      valuesMatchSearch(
        [r.title || '', r.description || '', r.animalNumber || '', ...(r.animalNumbers || [])],
        search,
      ),
    )
  }, [reminders, search])

  const groups = useMemo(() => {
    const today = startOfDay().getTime()
    const pending = filtered.filter((r) => !r.completed).sort(byDueDate)
    return {
      pending,
      overdueCount: pending.filter((r) => new Date(r.dueDate).getTime() < today).length,
      completed: filtered.filter((r) => r.completed).sort((a, b) => byDueDate(b, a)),
    }
  }, [filtered])

  const taskGroups = useMemo(() => {
    const tasks = normalizeAnimalSearch(search)
      ? farmTasks.filter((t) =>
          valuesMatchSearch([t.animal.animalNumber || '', t.animal.name || '', t.kind], search),
        )
      : farmTasks
    return {
      partos: tasks.filter((t) => t.kind === 'parto'),
      destetes: tasks.filter((t) => t.kind === 'destete'),
    }
  }, [farmTasks, search])

  const renderList = (list: Reminder[]) => (
    <div className="flex flex-col gap-2">
      {list.map((reminder) => (
        <ReminderRow key={reminder.id} reminder={reminder} />
      ))}
    </div>
  )

  const allPending = useMemo(() => {
    const items: PendingTableItem[] = [
      ...[...taskGroups.partos, ...taskGroups.destetes].map((task) => ({
        id: `task-${task.id}`,
        dueDate: new Date(task.dueDate),
        task,
      })),
      ...groups.pending.map((reminder) => ({
        id: `reminder-${reminder.id}`,
        dueDate: new Date(reminder.dueDate),
        reminder,
      })),
    ]
    return items
  }, [taskGroups, groups.pending])

  const overdueCounts = useMemo(() => {
    const today = startOfDay().getTime()
    const counts = { all: 0, partos: 0, destetes: 0, reminders: 0 }
    for (const item of allPending) {
      if (item.dueDate.getTime() >= today || Number.isNaN(item.dueDate.getTime())) continue
      counts.all += 1
      if (item.task?.kind === 'parto') counts.partos += 1
      else if (item.task?.kind === 'destete') counts.destetes += 1
      else counts.reminders += 1
    }
    return counts
  }, [allPending])

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600" />
        <span className="ml-3 text-gray-600">Cargando recordatorios...</span>
      </div>
    )
  }

  // Granja sin recordatorios: solo el estado vacío (más los seguimientos de sanidad, si hay)
  if (reminders.length === 0 && farmTasks.length === 0) {
    return (
      <div className="space-y-4">
        <FirstReminderEmptyState />
        <HealthRemindersCard />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <DashboardSearchBar
        label="Buscar recordatorios por título, animal o descripción"
        placeholder="Buscar por título, animal, descripción..."
        value={search}
        onChange={setSearch}
      >
        <button
          type="button"
          onClick={() => router.push('/recordatorio/nuevo')}
          className="flex size-11 shrink-0 items-center justify-center sm:size-9 rounded-lg bg-green-600 text-white hover:bg-green-700 transition-colors cursor-pointer"
          title="Nuevo recordatorio"
          aria-label="Nuevo recordatorio"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="w-5 h-5"
            aria-hidden="true"
          >
            <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
          </svg>
        </button>
      </DashboardSearchBar>

      <div className="[&_[role=tabpanel]]:pt-3">
        <Tabs
          tabsId="reminders-section"
          mobileGridLabel="Vistas de recordatorios"
          tabs={[
            {
              label: '📋 Todos',
              badgeCount: overdueCounts.all,
              content: <PendingTasksTable items={allPending} onRegister={setRegistering} />,
            },
            {
              label: '🤰 Partos',
              badgeCount: overdueCounts.partos,
              content: (
                <PendingTasksTable
                  items={allPending.filter((item) => item.task?.kind === 'parto')}
                  onRegister={setRegistering}
                />
              ),
            },
            {
              label: '🍼 Destetes',
              badgeCount: overdueCounts.destetes,
              content: (
                <PendingTasksTable
                  items={allPending.filter((item) => item.task?.kind === 'destete')}
                  onRegister={setRegistering}
                />
              ),
            },
            {
              label: '⏰ Recordatorios',
              badgeCount: overdueCounts.reminders,
              content: (
                <PendingTasksTable
                  items={allPending.filter((item) => Boolean(item.reminder))}
                  onRegister={setRegistering}
                />
              ),
            },
          ]}
        />
      </div>

      <HealthRemindersCard />

      {groups.completed.length > 0 && (
        <section className="pt-4 border-t border-gray-200">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            aria-expanded={showCompleted}
            className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-1 cursor-pointer"
          >
            <span className={`transition-transform ${showCompleted ? 'rotate-90' : ''}`}>▸</span>
            Completados ({groups.completed.length})
          </button>
          {showCompleted && <div className="mt-3">{renderList(groups.completed)}</div>}
        </section>
      )}
      {registering && <FarmTaskRegister task={registering} onClose={() => setRegistering(null)} />}
    </div>
  )
}

export default RemindersTab
