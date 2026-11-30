'use client'

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PiCaretRight, PiCheck, PiPlus } from 'react-icons/pi'
import { useSelector } from 'react-redux'
import { useAppFeedback } from '@/components/AppFeedbackProvider'
import { RootState } from '@/features/store'
import { useFarmCRUD } from '@/hooks/useFarmCRUD'
import { useFarmMembers } from '@/hooks/useFarmMembers'
import { useMyInvitations } from '@/hooks/useMyInvitations'
import { Farm } from '@/types/farm'
import Button from './buttons/Button'
import FarmAvatar from './FarmAvatar'
import ModalCreateFarm from './ModalCreateFarm'
import ModalEditFarm from './ModalEditFarm'
import MyRole, { getRoleLabel } from './MyRole'

const FarmSwitcherBar = ({
  children,
  trailingAction,
  inNavbar = false,
}: {
  children?: ReactNode
  trailingAction?: ReactNode
  inNavbar?: boolean
}) => {
  const { confirmAction, notify } = useAppFeedback()
  const {
    currentFarm,
    switchFarm,
    loadUserFarms,
    myFarms,
    invitationFarms,
    deletedFarms,
    restoreFarm,
    hardDeleteFarm,
  } = useFarmCRUD()
  const [isRestoring, setIsRestoring] = useState<string | null>(null)
  const [isHardDeleting, setIsHardDeleting] = useState<string | null>(null)
  const [deletedFarmsHidden, setDeletedFarmsHidden] = useState(false)

  const myInv = useMyInvitations()
  const { acceptInvitation } = useFarmMembers(undefined)

  const { user } = useSelector((s: RootState) => s.auth)
  const [selectedInvitationId, setSelectedInvitationId] = useState<string | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const pendingInvs = myInv.getPending()

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDropdownOpen(false)
    }
    document.addEventListener('keydown', handleEscape)
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [])

  const allFarms = useMemo(() => {
    const owned = (myFarms || []).map((f: Farm) => ({ ...f, _type: 'owned' as const }))
    const invited = (invitationFarms || []).map((f: Farm) => ({ ...f, _type: 'invited' as const }))
    return [...owned, ...invited]
  }, [myFarms, invitationFarms])

  const handleFarmSelect = useCallback(
    (farm: Farm & { _type: string }) => {
      if (farm._type === 'invited' && farm.invitationMeta?.status === 'pending') {
        setSelectedInvitationId(farm.invitationMeta!.invitationId)
      } else {
        switchFarm(farm.id)
        setSelectedInvitationId(null)
      }
      setDropdownOpen(false)
    },
    [switchFarm],
  )

  if (allFarms.length === 0) return null

  return (
    <div className={`min-w-0 ${inNavbar ? 'w-full text-gray-900' : '@container/farm w-full'}`}>
      <div className={`flex flex-col gap-2 ${inNavbar ? '' : 'mb-2'}`}>
        <div
          className={
            inNavbar
              ? 'flex min-w-0 items-center gap-2'
              : 'grid grid-cols-1 items-center gap-3 @[768px]/farm:grid-cols-[minmax(240px,1fr)_auto_minmax(180px,1fr)]'
          }
        >
          {/* Farm switcher dropdown */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="relative min-w-0 max-w-full flex-1" ref={dropdownRef}>
              <button
                type="button"
                aria-label={`Seleccionar granja: ${currentFarm?.name || 'Seleccionar granja'}${currentFarm && user && currentFarm.ownerId !== user.id ? ', Colaborador' : ''}`}
                aria-expanded={dropdownOpen}
                onClick={() => setDropdownOpen((p) => !p)}
                className={`flex min-h-11 w-full max-w-full cursor-pointer items-center gap-2 rounded-lg border px-2 py-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${inNavbar ? 'text-white focus-visible:outline-white' : 'focus-visible:outline-green-600'} ${
                  inNavbar
                    ? dropdownOpen
                      ? 'border-white/50 bg-white/20'
                      : 'border-white/25 bg-white/10 hover:bg-white/20'
                    : dropdownOpen
                      ? 'border-green-400 bg-green-50 ring-1 ring-green-200'
                      : 'border-gray-200 bg-gray-50 hover:bg-gray-100'
                }`}
              >
                <FarmAvatar
                  name={currentFarm?.name || 'G'}
                  photoURL={currentFarm?.photoURL}
                  size="sm"
                  className="!h-6 !w-6 shrink-0 !text-xs"
                />
                <span
                  title={currentFarm?.name || 'Seleccionar granja'}
                  className={`min-w-0 max-w-[180px] flex-1 truncate text-left font-semibold ${inNavbar ? 'text-white' : 'text-gray-900'}`}
                >
                  {currentFarm?.name || 'Seleccionar granja'}
                </span>
                {currentFarm && <MyRole farm={currentFarm} membershipLabel onDark={inNavbar} />}
                <svg
                  className={`h-4 w-4 flex-shrink-0 ${inNavbar ? 'text-white/80' : 'text-gray-400'} transition-transform ${dropdownOpen ? 'rotate-180' : ''}`}
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.25a.75.75 0 01-1.06 0L5.25 8.29a.75.75 0 01-.02-1.08z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>

              {dropdownOpen && (
                <div className="absolute left-0 top-full z-50 mt-2 w-full min-w-72 max-w-[calc(100vw-1rem)] rounded-2xl border border-gray-200 bg-white text-gray-900 shadow-xl">
                  <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
                    <h2 className="text-sm font-semibold">Tus granjas</h2>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                      {allFarms.length}
                    </span>
                  </div>
                  <div className="max-h-72 overflow-y-auto overscroll-contain p-1.5">
                    {[
                      {
                        label: 'Mis granjas',
                        farms: allFarms.filter((farm) => farm._type === 'owned'),
                      },
                      {
                        label: 'Colaboraciones',
                        farms: allFarms.filter(
                          (farm) =>
                            farm._type === 'invited' && farm.invitationMeta?.status !== 'pending',
                        ),
                      },
                      {
                        label: 'Invitaciones pendientes',
                        farms: allFarms.filter(
                          (farm) =>
                            farm._type === 'invited' && farm.invitationMeta?.status === 'pending',
                        ),
                      },
                    ]
                      .filter((group) => group.farms.length)
                      .map((group) => (
                        <div key={group.label} className="mb-1 last:mb-0">
                          <p className="px-2.5 pb-1 pt-2 text-xs font-medium text-gray-500">
                            {group.label}
                          </p>
                          {group.farms.map((farm) => {
                            const pending = farm.invitationMeta?.status === 'pending'
                            const selected = !pending && currentFarm?.id === farm.id
                            return (
                              <button
                                key={farm.id}
                                type="button"
                                onClick={() => handleFarmSelect(farm)}
                                aria-current={selected ? 'true' : undefined}
                                className={`flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-green-700 ${selected ? 'bg-green-50 text-green-900' : 'text-gray-800 hover:bg-gray-50'}`}
                              >
                                <FarmAvatar
                                  name={farm.name}
                                  photoURL={farm.photoURL}
                                  size="sm"
                                  className="shrink-0"
                                />
                                <span className="min-w-0 flex-1">
                                  <span
                                    className="block truncate text-sm font-semibold"
                                    title={farm.name}
                                  >
                                    {farm.name}
                                  </span>
                                  <span className="mt-0.5 block text-xs text-gray-500">
                                    {farm._type === 'owned'
                                      ? 'Propietario'
                                      : farm.invitationMeta?.role
                                        ? getRoleLabel(farm.invitationMeta.role)
                                        : 'Colaborador'}
                                  </span>
                                </span>
                                {selected ? (
                                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-green-700">
                                    <PiCheck className="h-4 w-4" aria-hidden="true" />
                                    Actual
                                  </span>
                                ) : pending ? (
                                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-amber-800">
                                    Revisar
                                    <PiCaretRight aria-hidden="true" />
                                  </span>
                                ) : null}
                              </button>
                            )
                          })}
                        </div>
                      ))}
                  </div>
                  {myFarms?.length > 0 && (
                    <div className="border-t border-gray-100 p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateModal(true)
                          setDropdownOpen(false)
                        }}
                        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium text-green-800 hover:bg-green-50 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-green-700"
                      >
                        <PiPlus className="h-5 w-5" aria-hidden="true" />
                        Nueva granja
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Editar granja (icon) */}
            {currentFarm && user?.id === currentFarm.ownerId && (
              <Button
                size="icon"
                variant="ghost"
                color="primary"
                icon="edit"
                onClick={() => setShowEditModal(true)}
                title="Editar granja"
                className="!h-9 !w-9 shrink-0 rounded-full border border-blue-200 bg-blue-50 text-blue-700 shadow-none hover:bg-blue-100"
              />
            )}
          </div>

          {trailingAction && (
            <div className="flex shrink-0 justify-start @[768px]/farm:justify-center @[768px]/farm:justify-self-center">
              {trailingAction}
            </div>
          )}
          {children && <div className="min-w-0 @[768px]/farm:justify-self-end">{children}</div>}
        </div>
        {/* Nueva granja */}
        {/*   TODO agregar este boton mas arriba */}
        {/* <div className="flex gap-2">
          <Button
            size="xs"
            variant="outline"
            color="success"
            icon="add"
            onClick={() => setShowCreateModal(true)}
          >
            Nueva granja
          </Button>
        </div> */}

        {/* Banner de invitacion pendiente */}
        {selectedInvitationId && (
          <div className="flex items-center flex-wrap gap-2 text-xs bg-orange-50 border border-orange-200 px-3 py-2 rounded-md mt-3">
            <span className="text-orange-700 font-medium">Invitacion pendiente</span>
            <button
              className="px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700 text-xs"
              onClick={async () => {
                const inv = pendingInvs.find((i) => i.id === selectedInvitationId)
                if (!inv || !user?.id) return
                try {
                  await acceptInvitation(inv.id, user.id)
                  setSelectedInvitationId(null)
                  await loadUserFarms()
                  switchFarm(inv.farmId)
                  myInv.refresh()
                } catch (e) {
                  console.error(e)
                  notify('No se pudo aceptar la invitación')
                }
              }}
            >
              Aceptar
            </button>
            <button
              className="px-2 py-1 bg-red-500 text-white rounded hover:bg-red-600 text-xs"
              onClick={async () => {
                const inv = pendingInvs.find((i) => i.id === selectedInvitationId)
                if (!inv) return
                try {
                  await myInv.rejectInvitation(inv.id)
                  setSelectedInvitationId(null)
                  await loadUserFarms()
                } catch (e) {
                  console.error(e)
                  notify('No se pudo rechazar la invitación')
                }
              }}
            >
              Rechazar
            </button>
            <button
              className="px-2 py-1 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 text-xs"
              onClick={() => setSelectedInvitationId(null)}
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Banner granjas eliminadas */}
        {deletedFarms.length > 0 && deletedFarmsHidden && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => setDeletedFarmsHidden(false)}
              className="min-h-10 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              Mostrar granjas por eliminar ({deletedFarms.length})
            </button>
          </div>
        )}
        {deletedFarms.length > 0 && !deletedFarmsHidden && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mt-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-red-800">Granjas marcadas para eliminación</p>
              <button
                type="button"
                aria-label="Ocultar granjas marcadas para eliminación"
                title="Ocultar"
                onClick={() => setDeletedFarmsHidden(true)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl leading-none text-red-700 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                ×
              </button>
            </div>
            {deletedFarms.map((farm) => {
              const deletedDate =
                farm.deletedAt instanceof Date ? farm.deletedAt : new Date(farm.deletedAt as any)
              const scheduledDate =
                farm.scheduledDeletionAt instanceof Date
                  ? farm.scheduledDeletionAt
                  : new Date(farm.scheduledDeletionAt as any)
              const daysLeft = Math.max(
                0,
                Math.ceil((scheduledDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
              )
              return (
                <div
                  key={farm.id}
                  className="flex flex-col gap-3 rounded-md border border-red-100 bg-white px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900">{farm.name}</p>
                    <p className="text-xs text-red-600">
                      Eliminada el {deletedDate.toLocaleDateString('es-MX')} ·{' '}
                      {daysLeft > 0 ? `${daysLeft} dias para recuperar` : 'Eliminacion pendiente'}
                    </p>
                  </div>
                  <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
                    <Button
                      size="sm"
                      variant="outline"
                      color="error"
                      className="min-h-11 w-full sm:w-auto"
                      disabled={isHardDeleting === farm.id || isRestoring === farm.id}
                      onClick={async () => {
                        const confirmed = await confirmAction({
                          title: 'Eliminar granja definitivamente',
                          message: `Se eliminarán permanentemente ${farm.name}, sus animales, registros, reproducciones, ventas, recordatorios e invitaciones. Esta acción no se puede deshacer.`,
                          confirmLabel: 'Eliminar definitivamente',
                          cancelLabel: 'Conservar granja',
                          danger: true,
                        })
                        if (!confirmed) return

                        setIsHardDeleting(farm.id)
                        try {
                          await hardDeleteFarm(farm.id)
                          notify('La granja y sus datos se eliminaron permanentemente', 'success')
                        } catch (error) {
                          notify(
                            error instanceof Error
                              ? error.message
                              : 'No se pudo eliminar la granja permanentemente',
                          )
                        } finally {
                          setIsHardDeleting(null)
                        }
                      }}
                    >
                      {isHardDeleting === farm.id ? 'Eliminando...' : 'Eliminar definitivamente'}
                    </Button>
                    <Button
                      size="sm"
                      variant="filled"
                      color="success"
                      className="min-h-11 w-full sm:w-auto"
                      disabled={isRestoring === farm.id || isHardDeleting === farm.id}
                      onClick={async () => {
                        setIsRestoring(farm.id)
                        try {
                          await restoreFarm(farm.id)
                          notify('La granja fue recuperada', 'success')
                        } catch (error) {
                          notify(
                            error instanceof Error
                              ? error.message
                              : 'No se pudo recuperar la granja',
                          )
                        } finally {
                          setIsRestoring(null)
                        }
                      }}
                    >
                      {isRestoring === farm.id ? 'Restaurando...' : 'Recuperar'}
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Modals */}
      <ModalCreateFarm
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        showTrigger={false}
        onCreated={(farm) => {
          setShowCreateModal(false)
          switchFarm(farm.id)
        }}
      />
      <ModalEditFarm
        open={showEditModal}
        onClose={() => setShowEditModal(false)}
        showTrigger={false}
        farm={currentFarm || (undefined as any)}
        onUpdated={() => {
          setShowEditModal(false)
        }}
      />
    </div>
  )
}

export default FarmSwitcherBar
