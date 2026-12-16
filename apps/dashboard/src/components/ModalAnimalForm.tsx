'use client'

import React, { useId, useState } from 'react'
import AnimalForm from '@/components/AnimalForm'
import { Modal } from '@/components/Modal'
import SimpleAnimalForm from '@/components/SimpleAnimalForm'
import { useAnimalCRUD } from '@/hooks/useAnimalCRUD'
import { useModal } from '@/hooks/useModal'
import { Animal } from '@/types/animals'
import BirthRegistration from './BirthRegistration'
import SegmentedControl from './inputs/SegmentedControl'

interface ModalAnimalFormProps {
  open?: boolean
  onClose?: () => void
  showTrigger?: boolean
  initialData?: Animal
  mode?: 'create' | 'edit'
  formVariant?: 'classic' | 'simple'
  openLabel?: React.ReactNode
  triggerClassName?: string
  compact?: boolean
}

/**
 * Modal que contiene el formulario de animales
 * Incluye botón trigger y manejo del modal
 */
const ModalAnimalForm: React.FC<ModalAnimalFormProps> = ({
  open,
  onClose,
  showTrigger = true,
  initialData,
  mode = 'create',
  formVariant = 'classic',
  openLabel,
  triggerClassName,
  compact = false,
}) => {
  const { create: createAnimal, createMany, isLoading, animals } = useAnimalCRUD()
  const modal = useModal()
  const isOpen = open ?? modal.isOpen
  const openModal = modal.openModal
  const [tab, setTab] = useState<'nuevo' | 'parto'>('nuevo')
  const [savingBirth, setSavingBirth] = useState(false)
  const [count, setCount] = useState(0)
  const formId = useId()
  const simple = mode === 'create' && formVariant === 'simple'
  const birthMode = simple && !initialData && tab === 'parto'
  const closeModal = () => {
    setTab('nuevo')
    setCount(0)
    const dismiss = onClose ?? modal.closeModal
    dismiss()
  }

  const handleCreateAnimal = async (
    animalData: Omit<Animal, 'id' | 'farmerId' | 'createdAt' | 'updatedAt'>,
  ) => {
    try {
      await createAnimal(animalData)
      closeModal() // Cerrar modal después de crear
    } catch (error) {
      console.error('Error creating animal:', error)
      throw error
    }
  }

  return (
    <>
      {showTrigger &&
        (compact ? (
          <button
            type="button"
            onClick={openModal}
            className="group inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-green-700 bg-green-600 text-white shadow-sm transition-[background-color,box-shadow,transform] hover:bg-green-700 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 motion-reduce:transform-none md:w-auto md:gap-2 md:rounded-xl md:px-4"
            title="Registrar Animal"
            aria-label="Registrar animal"
          >
            <span className="hidden whitespace-nowrap text-sm font-semibold md:inline">
              Nuevo animal
            </span>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
              className="size-6 transition-transform group-hover:rotate-90 motion-reduce:transform-none"
            >
              <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
            </svg>
          </button>
        ) : (
          <button
            type="button"
            onClick={openModal}
            className={
              triggerClassName ??
              'min-h-11 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2'
            }
          >
            {openLabel ?? (mode === 'create' ? '+ Registrar Animal' : 'Editar Animal')}
          </button>
        ))}

      <Modal
        isOpen={isOpen}
        onClose={() => {
          if (!savingBirth) closeModal()
        }}
        showCloseButton={!savingBirth}
        mobileSheet={birthMode}
        footer={
          birthMode ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={closeModal}
                disabled={savingBirth}
                className="min-h-12 cursor-pointer rounded-xl border border-gray-300 px-4 font-medium hover:bg-gray-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form={formId}
                disabled={savingBirth || !count}
                className="min-h-12 flex-1 cursor-pointer rounded-xl bg-green-700 px-3 font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingBirth
                  ? 'Guardando…'
                  : count === 1
                    ? 'Registrar 1 cría'
                    : count
                      ? `Registrar ${count} crías`
                      : 'Registrar crías'}
              </button>
            </div>
          ) : undefined
        }
        title={mode === 'create' ? 'Registrar Nuevo Animal' : 'Editar Animal'}
        size="lg"
      >
        <div className={formVariant === 'simple' ? 'p-0' : 'p-2 sm:p-4'}>
          {simple ? (
            <>
              {!initialData && (
                <div className="mb-4">
                  <SegmentedControl
                    fullWidth
                    label="Tipo de registro"
                    value={tab}
                    onChange={setTab}
                    disabled={isLoading || savingBirth}
                    options={[
                      { value: 'nuevo', label: 'Nuevo' },
                      { value: 'parto', label: 'Parto' },
                    ]}
                  />
                </div>
              )}
              <div hidden={birthMode}>
                <SimpleAnimalForm
                  onSubmit={handleCreateAnimal}
                  onCancel={closeModal}
                  isLoading={isLoading}
                  initialData={initialData}
                  existingAnimals={animals}
                />
              </div>
              {!initialData && (
                <div hidden={!birthMode}>
                  <BirthRegistration
                    formId={formId}
                    animals={animals}
                    createMany={createMany}
                    onCount={setCount}
                    onSaving={setSavingBirth}
                    onCompleted={closeModal}
                  />
                </div>
              )}
            </>
          ) : (
            <AnimalForm
              onSubmit={handleCreateAnimal}
              onCancel={closeModal}
              isLoading={isLoading}
              initialData={initialData}
              existingAnimals={animals}
            />
          )}
        </div>
      </Modal>
    </>
  )
}

export default ModalAnimalForm
