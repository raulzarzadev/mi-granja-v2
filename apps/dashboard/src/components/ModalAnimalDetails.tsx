'use client'

import React, { useEffect } from 'react'
import { useSelector } from 'react-redux'
import { Modal } from '@/components/Modal'
import { RootState } from '@/features/store'
import { useModal } from '@/hooks/useModal'
import { trackAnimalViewed } from '@/lib/analytics/track'
import { Animal } from '@/types/animals'
import AnimalDetailView from './AnimalDetailView'

interface ModalAnimalDetailsProps {
  animal: Animal
  triggerComponent?: React.ReactNode
  isOpen?: boolean
  onClose?: () => void
}

/**
 * Modal que contiene el formulario de animales
 * Incluye botón trigger y manejo del modal
 */
const ModalAnimalDetails: React.FC<ModalAnimalDetailsProps> = ({
  animal,
  triggerComponent,
  isOpen: controlledIsOpen,
  onClose: controlledOnClose,
}) => {
  const { isOpen: uncontrolledIsOpen, openModal, closeModal: closeUncontrolledModal } = useModal()
  const isControlled = controlledIsOpen !== undefined
  const isOpen = isControlled ? controlledIsOpen : uncontrolledIsOpen
  const closeModal = controlledOnClose ?? closeUncontrolledModal
  const freshAnimal =
    useSelector((state: RootState) => state.animals.animals.find((a) => a.id === animal.id)) ??
    animal

  useEffect(() => {
    if (isOpen) trackAnimalViewed({ species: animal.type })
  }, [isOpen, animal.id])

  return (
    <>
      {!isControlled &&
        (triggerComponent ? (
          <div onClick={openModal} className="cursor-pointer">
            {triggerComponent}
          </div>
        ) : (
          <button
            onClick={openModal}
            className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors"
          >
            Información
          </button>
        ))}
      <Modal
        isOpen={isOpen}
        onClose={closeModal}
        title={
          <span className="max-sm:sr-only sm:text-sm sm:font-semibold sm:text-slate-500">
            Detalles del animal
          </span>
        }
        size="xl"
        contentClassName="!p-0"
      >
        {freshAnimal && <AnimalDetailView animal={freshAnimal} onDeleted={closeModal} />}
        {!freshAnimal && (
          <div className="text-center text-gray-500">No se encontró información del animal.</div>
        )}
      </Modal>
    </>
  )
}

export default ModalAnimalDetails
