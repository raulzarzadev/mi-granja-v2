'use client'

import { ModalActions } from './Modal'

interface Props {
  formId: string
  onCancel: () => void
  label: string
  isLoading?: boolean
  disabled?: boolean
}

export default function AnimalFormActions({ formId, onCancel, label, isLoading, disabled }: Props) {
  return (
    <ModalActions>
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 cursor-pointer rounded-full border border-slate-300 px-4 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 sm:flex-1"
          disabled={isLoading}
        >
          Cancelar
        </button>
        <button
          type="submit"
          form={formId}
          className="min-h-12 cursor-pointer rounded-full bg-green-700 px-4 font-bold text-white hover:bg-green-800 disabled:opacity-50 sm:flex-1"
          disabled={isLoading || disabled}
        >
          {isLoading ? 'Guardando...' : label}
        </button>
      </div>
    </ModalActions>
  )
}
