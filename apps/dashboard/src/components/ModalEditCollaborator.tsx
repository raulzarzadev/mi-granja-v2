'use client'

import React, { useEffect, useState } from 'react'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import InputIconSelect from '@/components/inputs/InputIconSelect'
import { useFarmMembers } from '@/hooks/useFarmMembers'
import { formatDate, toDate } from '@/lib/dates'
import { COLLABORATOR_ROLES, DEFAULT_PERMISSIONS, FarmCollaborator } from '@/types/collaborators'
import { FarmPermission } from '@/types/farm'
import { Modal } from './Modal'

const modules: Record<FarmPermission['module'], string> = {
  animals: 'Animales',
  breeding: 'Empadres',
  reminders: 'Recordatorios',
  areas: 'Áreas',
  collaborators: 'Colaboradores',
  reports: 'Reportes',
  invitations: 'Invitaciones',
}
const actions = { create: 'Crear', read: 'Ver', update: 'Editar', delete: 'Eliminar' } as const

interface ModalEditCollaboratorProps {
  isOpen: boolean
  onClose: () => void
  collaborator: FarmCollaborator | null
  farmId?: string
}

/**
 * Modal para editar información de un colaborador
 */
const ModalEditCollaborator: React.FC<ModalEditCollaboratorProps> = ({
  isOpen,
  onClose,
  collaborator,
  farmId,
}) => {
  const { updateCollaborator } = useFarmMembers(farmId)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [permissions, setPermissions] = useState<FarmPermission[]>([])
  const [formData, setFormData] = useState({
    role: collaborator?.role || ('caretaker' as const),
    notes: collaborator?.notes || '',
  })

  // Actualizar formData cuando cambia el collaborator
  useEffect(() => {
    if (collaborator) {
      setError(null)
      setPermissions(collaborator.permissions.map((p) => ({ ...p, actions: [...p.actions] })))
      setFormData({
        role: collaborator.role as typeof formData.role,
        notes: collaborator.notes || '',
      })
    }
  }, [collaborator])

  const selectedRole = COLLABORATOR_ROLES.find((role) => role.value === formData.role)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (isLoading || !collaborator) {
      return
    }

    setError(null)
    setIsLoading(true)
    try {
      await updateCollaborator(collaborator.id, {
        role: formData.role,
        permissions,
        notes: formData.notes.trim() || null,
      })

      onClose()
    } catch (error) {
      console.error('Error updating collaborator:', error)
      setError(
        'No se pudieron guardar los permisos. Conservamos tus cambios para que puedas reintentar.',
      )
    } finally {
      setIsLoading(false)
    }
  }

  const handleChange = (field: keyof typeof formData, value: string) => {
    if (field === 'role')
      setPermissions(
        DEFAULT_PERMISSIONS[value as FarmCollaborator['role']].map((p) => ({
          ...p,
          actions: [...p.actions],
        })),
      )
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }))
  }

  if (!collaborator) {
    return null
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isLoading) onClose()
      }}
      title="Editar permisos"
      size="md"
      footer={
        <div className="flex justify-end space-x-3 pt-6 border-t border-gray-200">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md font-medium transition-colors disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="edit-collaborator-form"
            disabled={isLoading}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isLoading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                Guardando...
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
                Guardar Cambios
              </>
            )}
          </button>
        </div>
      }
    >
      <form id="edit-collaborator-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Información del colaborador (no editable) */}
        <div className="bg-gray-50 rounded-lg p-4">
          <div className="flex items-center gap-3 mb-2">
            <span className="text-2xl">
              <EmojiIcon emoji={selectedRole?.icon || '👤'} />
            </span>
            <div>
              <h4 className="font-semibold text-gray-900">
                {collaborator.email || collaborator.userId}
              </h4>
              <p className="text-sm text-gray-500">
                Se unió:{' '}
                {collaborator.acceptedAt
                  ? formatDate(toDate(collaborator.acceptedAt))
                  : 'Pendiente'}
              </p>
            </div>
          </div>
        </div>

        {/* Rol */}
        <div>
          <label
            htmlFor="collaboratorRole"
            className="block text-sm font-medium text-gray-700 mb-2"
          >
            Rol en la Granja *
          </label>
          <InputIconSelect
            id="collaboratorRole"
            value={formData.role}
            onChange={(role) => handleChange('role', role)}
            options={COLLABORATOR_ROLES.map((role) => ({
              value: role.value,
              label: role.label,
              icon: role.icon,
            }))}
          />

          {selectedRole && <p className="text-sm text-gray-600 mt-2">{selectedRole.description}</p>}
        </div>

        <fieldset disabled={isLoading} className="space-y-3">
          <legend className="font-medium text-gray-900">Permisos del colaborador</legend>
          <p className="text-sm text-gray-600">
            Cambiar el rol restablece sus permisos iniciales. Gerentes y administradores conservan
            la gestión del equipo.
          </p>
          {Object.entries(modules).map(([module, label]) => (
            <fieldset key={module} className="rounded-lg border border-gray-200 p-3">
              <legend className="px-1 text-sm font-medium">{label}</legend>
              <div className="grid grid-cols-2 gap-1">
                {Object.entries(actions).map(([action, actionLabel]) => (
                  <label
                    key={action}
                    className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={permissions.some(
                        (p) =>
                          p.module === module && p.actions.includes(action as keyof typeof actions),
                      )}
                      onChange={(event) =>
                        setPermissions((prev) => {
                          const current = prev.find((p) => p.module === module)?.actions || []
                          return [
                            ...prev.filter((p) => p.module !== module),
                            {
                              module: module as FarmPermission['module'],
                              actions: event.target.checked
                                ? [...current, action as keyof typeof actions]
                                : current.filter((a) => a !== action),
                            },
                          ]
                        })
                      }
                    />
                    {actionLabel}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}

        {/* Notas */}
        <div>
          <label
            htmlFor="collaboratorNotes"
            className="block text-sm font-medium text-gray-700 mb-2"
          >
            Notas (opcional)
          </label>
          <textarea
            id="collaboratorNotes"
            value={formData.notes}
            onChange={(e) => handleChange('notes', e.target.value)}
            placeholder="Información adicional sobre este colaborador..."
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
      </form>
    </Modal>
  )
}

export default ModalEditCollaborator
