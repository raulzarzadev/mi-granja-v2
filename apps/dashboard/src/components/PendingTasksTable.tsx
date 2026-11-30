'use client'

import { useMemo, useState } from 'react'
import { FarmTaskModal } from '@/components/FarmTaskRow'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import { dueLabel } from '@/components/PendingRow'
import { REMINDER_TYPE_ICONS, ReminderDetailModal } from '@/components/ReminderRow'
import type { FarmPendingTask } from '@/hooks/useFarmPendingTasks'
import { formatShortRelativeTime } from '@/lib/relative-time'
import type { Reminder } from '@/types'

export type PendingTableItem =
  | { id: string; dueDate: Date; task: FarmPendingTask; reminder?: never }
  | { id: string; dueDate: Date; reminder: Reminder; task?: never }

type SortKey = 'created' | 'date' | 'type' | 'animal'
const columns: { key: SortKey; label: string }[] = [
  { key: 'created', label: 'Creado hace' },
  { key: 'date', label: 'Vencimiento' },
  { key: 'type', label: 'Tipo' },
  { key: 'animal', label: 'Animal(es)' },
]
// Las tareas calculadas no tienen fecha de creación propia; no usar el alta del animal.
const createdDate = (item: PendingTableItem): Date | null => {
  if (!item.reminder?.createdAt) return null
  const date = new Date(item.reminder.createdAt)
  return Number.isNaN(date.getTime()) ? null : date
}
const exactDate = (date: Date) =>
  date.toLocaleString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
const title = (item: PendingTableItem) =>
  item.task
    ? `${item.task.kind === 'parto' ? 'Parto' : 'Destete'} · ${item.task.animal.animalNumber}`
    : item.reminder.title
const type = (item: PendingTableItem) =>
  item.task ? (item.task.kind === 'parto' ? 'Parto' : 'Destete') : 'Recordatorio'
const animals = (item: PendingTableItem) =>
  item.task
    ? item.task.animal.animalNumber || 'Sin número'
    : item.reminder.animalNumbers?.join(', ') || item.reminder.animalNumber || '—'
const daysUntil = (date: Date) => {
  const today = new Date()
  return Math.round(
    (new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() -
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) /
      86400000,
  )
}

/** Tabla de pendientes: vencidos primero; orden configurable dentro de cada grupo. */
export default function PendingTasksTable({
  items,
  onRegister,
}: {
  items: PendingTableItem[]
  onRegister: (task: FarmPendingTask) => void
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({
    key: 'date',
    dir: 'asc',
  })
  const [selected, setSelected] = useState<PendingTableItem | null>(null)
  const rows = useMemo(
    () =>
      [...items].sort((a, b) => {
        const overdue = Number(daysUntil(b.dueDate) < 0) - Number(daysUntil(a.dueDate) < 0)
        if (overdue) return overdue
        if (sort.key === 'created') {
          const left = createdDate(a)?.getTime()
          const right = createdDate(b)?.getTime()
          if (left === undefined || right === undefined) {
            if (left !== right) return left === undefined ? 1 : -1
          } else if (left !== right) return (left - right) * (sort.dir === 'asc' ? 1 : -1)
        }
        const comparison =
          sort.key === 'date'
            ? a.dueDate.getTime() - b.dueDate.getTime()
            : (sort.key === 'type' ? type(a) : animals(a)).localeCompare(
                sort.key === 'type' ? type(b) : animals(b),
                'es',
                { numeric: true },
              )
        return comparison * (sort.dir === 'asc' ? 1 : -1) || a.id.localeCompare(b.id)
      }),
    [items, sort],
  )
  if (!rows.length)
    return (
      <p className="py-4 text-sm text-gray-500">No hay pendientes con los filtros aplicados.</p>
    )
  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Pendientes, con vencidos primero</caption>
          <thead className="border-b border-gray-200 bg-gray-50 text-xs text-gray-600">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    sort.key === column.key
                      ? sort.dir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="px-3 py-1"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSort((previous) => ({
                        key: column.key,
                        dir: previous.key === column.key && previous.dir === 'asc' ? 'desc' : 'asc',
                      }))
                    }
                    className="flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded font-medium hover:text-green-800 focus-visible:outline-2 focus-visible:outline-green-700"
                  >
                    {column.label}
                    <span aria-hidden="true">
                      {sort.key === column.key ? (sort.dir === 'asc' ? '↑' : '↓') : '↕'}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((item) => {
              const days = daysUntil(item.dueDate)
              const created = createdDate(item)
              return (
                <tr key={item.id} className="hover:bg-green-50/50">
                  <td className="whitespace-nowrap px-3 py-3 text-gray-900">
                    {created ? (
                      <time dateTime={created.toISOString()}>
                        <span className="block">{formatShortRelativeTime(created)}</span>
                        <span className="mt-0.5 block text-xs text-gray-500">
                          {exactDate(created)}
                        </span>
                      </time>
                    ) : (
                      <span title="Pendiente calculado sin fecha de creación propia">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <time dateTime={item.dueDate.toISOString()}>
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${days < 0 ? 'bg-red-50 text-red-700' : days === 0 ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-600'}`}
                      >
                        {days < 0 ? `Hace ${Math.abs(days)}d` : dueLabel(days)}
                      </span>
                      <span className="mt-0.5 block text-xs text-gray-500">
                        {exactDate(item.dueDate)}
                      </span>
                    </time>
                  </td>
                  <td className="min-w-48 px-3 py-1">
                    <button
                      type="button"
                      onClick={() => setSelected(item)}
                      className="min-h-11 cursor-pointer rounded py-2 text-left text-gray-900 hover:text-green-800 focus-visible:outline-2 focus-visible:outline-green-700"
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <EmojiIcon
                          emoji={
                            item.task
                              ? item.task.kind === 'parto'
                                ? '🤰'
                                : '🍼'
                              : (REMINDER_TYPE_ICONS[item.reminder.type] ?? '📝')
                          }
                        />
                        {type(item)}
                      </span>
                      <span className="mt-0.5 block text-xs text-gray-500">{title(item)}</span>
                    </button>
                  </td>
                  <td className="px-3 py-3 text-gray-600">{animals(item)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {selected?.task && (
        <FarmTaskModal
          task={selected.task}
          isOpen
          onClose={() => setSelected(null)}
          onRegister={onRegister}
        />
      )}
      {selected?.reminder && (
        <ReminderDetailModal
          reminder={selected.reminder}
          isOpen
          onClose={() => setSelected(null)}
        />
      )}
    </>
  )
}
