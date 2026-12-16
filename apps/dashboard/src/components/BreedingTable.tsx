'use client'

import React, { useMemo, useState } from 'react'
import Button from '@/components/buttons/Button'
import ButtonConfirm from '@/components/buttons/ButtonConfirm'
import DataTable, { ColumnDef } from '@/components/DataTable'
import { Modal } from '@/components/Modal'
import { formatDate } from '@/lib/dates'
import { highestOffspringInbreeding } from '@/lib/inbreeding'
import { Animal, animals_types_labels } from '@/types/animals'
import { BreedingRecord } from '@/types/breedings'
import { getFemaleBreedingStatus } from './Dashboard/Animals/helpers/breedingViewHelpers'
import { InbreedingIndex } from './InbreedingIndex'
import InfoNote from './InfoNote'

interface BreedingTableProps {
  records: BreedingRecord[]
  animals: Animal[]
  onSelect: (record: BreedingRecord) => void
  onDelete: (recordIds: string[]) => void
  onConfirmPregnancy?: (record: BreedingRecord) => void
  onFinish?: (record: BreedingRecord) => void | Promise<void>
  toolbar?: React.ReactNode
  renderCard?: (row: {
    record: BreedingRecord
    male: Animal | undefined
    status: ReturnType<typeof getBreedingStatus>
  }) => React.ReactNode
}

function getBreedingStatus(record: BreedingRecord, animals: Animal[]) {
  let pending = 0
  let pregnant = 0
  let pregnantInOtherBreeding = 0
  let births = 0
  let totalOffspring = 0
  let aborted = 0

  for (const f of record.femaleBreedingInfo) {
    const status = getFemaleBreedingStatus(f, animals, record)
    if (status === 'abortada') {
      aborted++
    } else if (status === 'parida') {
      births++
      totalOffspring += f.offspring?.length || 0
    } else if (status === 'embarazada') {
      pregnant++
    } else if (status === 'embarazada_otra_monta') {
      pregnantInOtherBreeding++
    } else {
      pending++
    }
  }

  return { pending, pregnant, pregnantInOtherBreeding, births, totalOffspring, aborted }
}

function statusLabel(s: ReturnType<typeof getBreedingStatus>) {
  const parts: string[] = []
  if (s.pending > 0) parts.push(`${s.pending} pend`)
  if (s.pregnant > 0) parts.push(`${s.pregnant} emb`)
  if (s.pregnantInOtherBreeding > 0) {
    parts.push(
      `${s.pregnantInOtherBreeding} gestante${s.pregnantInOtherBreeding !== 1 ? 's' : ''} en otra monta`,
    )
  }
  if (s.births > 0) parts.push(`${s.births} partos`)
  if (s.aborted > 0) parts.push(`${s.aborted} aborto${s.aborted !== 1 ? 's' : ''}`)
  return parts.join(' / ') || '-'
}

function statusColor(s: ReturnType<typeof getBreedingStatus>) {
  if (s.pending > 0) return 'bg-yellow-100 text-yellow-800'
  if (s.pregnant > 0) return 'bg-blue-100 text-blue-800'
  if (s.pregnantInOtherBreeding > 0) return 'bg-orange-100 text-orange-800'
  if (s.births > 0) return 'bg-green-100 text-green-800'
  if (s.aborted > 0) return 'bg-red-100 text-red-800'
  return 'bg-gray-100 text-gray-600'
}

type EnrichedBreeding = {
  record: BreedingRecord
  male: Animal | undefined
  status: ReturnType<typeof getBreedingStatus>
  highestInbreeding: ReturnType<typeof highestOffspringInbreeding>
}

const BreedingTable: React.FC<BreedingTableProps> = ({
  records,
  animals,
  onSelect,
  onDelete,
  onConfirmPregnancy,
  onFinish,
  toolbar,
  renderCard,
}) => {
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false)
  const [bulkDeleteIds, setBulkDeleteIds] = useState<Set<string>>(new Set())
  const [deleting, setDeleting] = useState(false)
  const [deleteProgress, setDeleteProgress] = useState({ current: 0, total: 0 })
  const [showBulkFinishModal, setShowBulkFinishModal] = useState(false)
  const [bulkFinishIds, setBulkFinishIds] = useState<Set<string>>(new Set())
  const [finishing, setFinishing] = useState(false)
  const [finishProgress, setFinishProgress] = useState({ current: 0, total: 0 })

  const enriched: EnrichedBreeding[] = useMemo(
    () =>
      records.map((r) => ({
        record: r,
        male: animals.find((a) => a.id === r.maleId),
        status: getBreedingStatus(r, animals),
        highestInbreeding: highestOffspringInbreeding(
          animals.find((a) => a.id === r.maleId),
          r.femaleBreedingInfo.map((info) => info.femaleId),
          animals,
        ),
      })),
    [records, animals],
  )

  const columns: ColumnDef<EnrichedBreeding>[] = useMemo(
    () => [
      {
        key: 'breedingId',
        label: 'ID',
        sortable: true,
        sortFn: (a, b) =>
          (a.record.breedingId || '').localeCompare(b.record.breedingId || '', 'es', {
            numeric: true,
          }),
        render: (row) => (
          <span className="font-mono text-gray-700">{row.record.breedingId || 'Sin ID'}</span>
        ),
        className: 'whitespace-nowrap',
        headerClassName: 'w-28',
      },
      {
        key: 'date',
        label: 'Fecha',
        sortable: true,
        sortFn: (a, b) =>
          (a.record.breedingDate?.getTime() || 0) - (b.record.breedingDate?.getTime() || 0),
        render: (row) => (
          <span className="text-gray-700">
            {row.record.breedingDate ? formatDate(row.record.breedingDate, 'dd MMM yy') : '-'}
          </span>
        ),
        className: 'whitespace-nowrap',
      },
      {
        key: 'male',
        label: 'Macho',
        sortable: true,
        sortFn: (a, b) =>
          (a.male?.animalNumber || '').localeCompare(b.male?.animalNumber || '', 'es', {
            numeric: true,
          }),
        render: (row) => (
          <>
            <span className="font-medium text-gray-900">{row.male?.animalNumber || '?'}</span>
            {row.male && (
              <span className="ml-1 text-xs text-gray-500">
                {animals_types_labels[row.male.type]}
              </span>
            )}
          </>
        ),
        className: 'whitespace-nowrap',
      },
      {
        key: 'females',
        label: 'Hembras',
        sortable: true,
        sortFn: (a, b) => a.record.femaleBreedingInfo.length - b.record.femaleBreedingInfo.length,
        render: (row) => <>{row.record.femaleBreedingInfo.length}</>,
        className: 'text-center',
        headerClassName: 'text-center',
      },
      {
        key: 'status',
        label: 'Estado',
        sortable: true,
        sortFn: (a, b) => {
          const scoreA = a.status.pending * 100 + a.status.pregnant * 10
          const scoreB = b.status.pending * 100 + b.status.pregnant * 10
          return scoreB - scoreA
        },
        render: (row) =>
          row.record.status === 'finished' ? (
            <span className="inline-flex px-1.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500">
              Terminada
            </span>
          ) : (
            <span
              className={`inline-flex px-1.5 py-0.5 rounded-full text-xs font-medium ${statusColor(row.status)}`}
            >
              {statusLabel(row.status)}
            </span>
          ),
        className: 'whitespace-nowrap',
      },
      {
        key: 'inbreeding',
        label: 'Consang.',
        sortable: true,
        sortFn: (a, b) => a.highestInbreeding.index - b.highestInbreeding.index,
        render: (row) => (
          <InbreedingIndex
            estimate={row.highestInbreeding}
            male={row.male}
            animals={animals}
            femaleIds={row.record.femaleBreedingInfo.map((info) => info.femaleId)}
            breedingId={row.record.breedingId}
          />
        ),
        className: 'text-center whitespace-nowrap',
        headerClassName: 'text-center',
      },
      {
        key: 'offspring',
        label: 'Crias',
        sortable: true,
        sortFn: (a, b) => a.status.totalOffspring - b.status.totalOffspring,
        render: (row) => <>{row.status.totalOffspring > 0 ? row.status.totalOffspring : '-'}</>,
        className: 'hidden sm:table-cell whitespace-nowrap',
        headerClassName: 'hidden sm:table-cell',
      },
    ],
    [animals],
  )

  const finishTooltip =
    'Al terminar: las hembras sin gestación y los machos regresan a Reproducción; las gestaciones confirmadas se conservan.'

  return (
    <>
      <DataTable
        data={enriched}
        columns={columns}
        rowKey={(row) => row.record.id}
        defaultSortKey="date"
        defaultSortDir="desc"
        sessionStorageKey="mg_last_breeding_id"
        onRowClick={(row) => onSelect(row.record)}
        selectable
        title="Empadres"
        toolbar={toolbar}
        renderCard={renderCard}
        viewModeKey="empadres_view_mode"
        renderBulkActions={(selectedIds, _clearSelection) => {
          const finishableIds = onFinish
            ? new Set(
                Array.from(selectedIds).filter((id) => {
                  const rec = records.find((r) => r.id === id)
                  return rec && rec.status !== 'finished'
                }),
              )
            : new Set<string>()
          return (
            <>
              {onFinish && finishableIds.size > 0 && (
                <Button
                  size="xs"
                  color="warning"
                  icon="check_circle"
                  title={finishTooltip}
                  onClick={() => {
                    setBulkFinishIds(finishableIds)
                    setShowBulkFinishModal(true)
                  }}
                >
                  Terminar
                </Button>
              )}
              <Button
                size="xs"
                color="error"
                icon="delete"
                onClick={() => {
                  setBulkDeleteIds(selectedIds)
                  setShowBulkDeleteModal(true)
                }}
              >
                Eliminar
              </Button>
            </>
          )
        }}
        renderActions={(row) => (
          <>
            {onConfirmPregnancy && row.status.pending > 0 && (
              <Button
                size="xs"
                variant="ghost"
                color="success"
                icon="pregnant"
                onClick={() => onConfirmPregnancy(row.record)}
              >
                Gestación
              </Button>
            )}
            {onFinish && row.record.status !== 'finished' && (
              <ButtonConfirm
                openLabel="Terminar"
                openProps={{
                  size: 'xs',
                  variant: 'ghost',
                  color: 'warning',
                  icon: 'check_circle',
                  title: finishTooltip,
                }}
                confirmProps={{ color: 'warning' }}
                confirmText={`¿Terminar empadre ${row.record.breedingId || row.record.id}?`}
                confirmLabel="Terminar"
                onConfirm={async () => onFinish(row.record)}
              >
                <InfoNote>
                  Al terminar un empadre, las hembras sin gestación y los machos regresan al estado
                  de reproducción
                </InfoNote>
              </ButtonConfirm>
            )}
            <ButtonConfirm
              openLabel="Eliminar"
              openProps={{ size: 'xs', variant: 'ghost', color: 'error', icon: 'delete' }}
              confirmProps={{ color: 'error' }}
              confirmText={`¿Eliminar empadre ${row.record.breedingId || row.record.id}? Esta accion no se puede deshacer.`}
              confirmLabel="Eliminar"
              onConfirm={() => {
                onDelete([row.record.id])
                return undefined
              }}
            />
          </>
        )}
        emptyMessage="No hay empadres."
      />
      <Modal
        isOpen={showBulkDeleteModal}
        onClose={() => setShowBulkDeleteModal(false)}
        title="Eliminar empadres"
      >
        <div className="p-4 space-y-4">
          <p className="text-sm text-gray-700">
            ¿Eliminar {bulkDeleteIds.size} empadre{bulkDeleteIds.size !== 1 ? 's' : ''}? Esta accion
            no se puede deshacer.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              color="neutral"
              disabled={deleting}
              onClick={() => setShowBulkDeleteModal(false)}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              color="error"
              icon="delete"
              disabled={deleting}
              onClick={async () => {
                const ids = Array.from(bulkDeleteIds)
                setDeleting(true)
                setDeleteProgress({ current: 0, total: ids.length })
                for (let i = 0; i < ids.length; i++) {
                  setDeleteProgress({ current: i + 1, total: ids.length })
                  await onDelete([ids[i]])
                }
                setDeleting(false)
                setDeleteProgress({ current: 0, total: 0 })
                setShowBulkDeleteModal(false)
                setBulkDeleteIds(new Set())
              }}
            >
              {deleting
                ? `Eliminando ${deleteProgress.current}/${deleteProgress.total}...`
                : `Eliminar ${bulkDeleteIds.size}`}
            </Button>
          </div>
        </div>
      </Modal>
      <Modal
        isOpen={showBulkFinishModal}
        onClose={() => setShowBulkFinishModal(false)}
        title="Terminar empadres"
      >
        <div className="p-4 space-y-4">
          <p className="text-sm text-gray-700">
            ¿Terminar {bulkFinishIds.size} empadre{bulkFinishIds.size !== 1 ? 's' : ''}?
          </p>
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              color="neutral"
              disabled={finishing}
              onClick={() => setShowBulkFinishModal(false)}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              color="warning"
              icon="check_circle"
              disabled={finishing || !onFinish}
              onClick={async () => {
                if (!onFinish) return
                const ids = Array.from(bulkFinishIds)
                setFinishing(true)
                setFinishProgress({ current: 0, total: ids.length })
                for (let i = 0; i < ids.length; i++) {
                  setFinishProgress({ current: i + 1, total: ids.length })
                  const rec = records.find((r) => r.id === ids[i])
                  if (rec) await onFinish(rec)
                }
                setFinishing(false)
                setFinishProgress({ current: 0, total: 0 })
                setShowBulkFinishModal(false)
                setBulkFinishIds(new Set())
              }}
            >
              {finishing
                ? `Terminando ${finishProgress.current}/${finishProgress.total}...`
                : `Terminar ${bulkFinishIds.size}`}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  )
}

export default BreedingTable
