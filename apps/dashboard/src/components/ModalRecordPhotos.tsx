'use client'
import { useRef, useState } from 'react'
import Button from '@/components/buttons/Button'
import { Modal } from '@/components/Modal'
import PhotoAttachments from '@/components/PhotoAttachments'

export default function ModalRecordPhotos({
  title,
  value,
  allowed,
  onSave,
  onClose,
}: {
  title: string
  value?: string[]
  allowed: boolean
  onSave: (urls: string[]) => Promise<void>
  onClose: () => void
}) {
  const [urls, setUrls] = useState(value || [])
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const close = () => {
    if (!busy.current && !uploading) onClose()
  }
  return (
    <Modal
      isOpen
      onClose={close}
      title={title}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={uploading || saving} onClick={close}>
            Cancelar
          </Button>
          <Button
            color="success"
            disabled={uploading || saving || !allowed}
            onClick={async () => {
              if (!allowed || uploading || busy.current) return
              busy.current = true
              setSaving(true)
              setError('')
              try {
                await onSave(urls)
                onClose()
              } catch {
                setError(
                  'No se pudieron guardar las fotos. Tus cambios siguen aquí; intenta de nuevo.',
                )
              } finally {
                busy.current = false
                setSaving(false)
              }
            }}
          >
            {saving ? 'Guardando…' : 'Guardar fotos'}
          </Button>
        </div>
      }
    >
      <PhotoAttachments
        value={urls}
        onChange={setUrls}
        disabled={!allowed || saving}
        onBusyChange={setUploading}
      />
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </Modal>
  )
}
