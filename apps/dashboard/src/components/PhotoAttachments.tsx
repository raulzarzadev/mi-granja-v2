'use client'
import { MAX_RECORD_PHOTOS } from '@mi-granja/shared/lib/photos'
import Image from 'next/image'
import { useEffect, useId, useRef, useState } from 'react'
import { PiTrash } from 'react-icons/pi'
import { useAppFeedback } from '@/components/AppFeedbackProvider'

export default function PhotoAttachments({
  value = [],
  onChange,
  disabled = false,
  onBusyChange,
}: {
  value?: string[]
  onChange: (urls: string[]) => void
  disabled?: boolean
  onBusyChange?: (busy: boolean) => void
}) {
  const id = useId()
  const { confirmAction } = useAppFeedback()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const lock = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        Fotos (opcional)
      </label>
      <input
        id={id}
        type="file"
        multiple
        accept="image/*,.heic,.heif,.tif,.tiff"
        disabled={disabled || busy}
        className="block min-h-11 w-full min-w-0 text-sm file:mr-2 file:min-h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-green-50 file:px-3 file:text-green-800"
        onChange={async (event) => {
          const files = Array.from(event.target.files || [])
          event.target.value = ''
          if (!files.length || disabled || lock.current) return
          if (value.length + files.length > MAX_RECORD_PHOTOS) {
            setError('Puedes guardar hasta 12 fotos.')
            return
          }
          lock.current = true
          setBusy(true)
          onBusyChange?.(true)
          setError('')
          const urls = [...value]
          try {
            const { compressAnimalPhoto, uploadFarmPhoto } = await import('@/lib/animal-photo')
            for (const [index, file] of files.entries()) {
              if (!mounted.current) break
              setStatus(`Preparando foto ${index + 1} de ${files.length}…`)
              const image = await compressAnimalPhoto(file)
              if (!mounted.current) break
              const url = await uploadFarmPhoto(image)
              urls.push(url)
              if (mounted.current) onChange([...urls])
            }
          } catch {
            if (mounted.current)
              setError(
                'No se pudo subir la foto. Las anteriores siguen aquí; vuelve a seleccionarla para reintentar.',
              )
          } finally {
            lock.current = false
            if (mounted.current) {
              setBusy(false)
              setStatus('')
              onBusyChange?.(false)
            }
          }
        }}
      />
      <p className="text-sm text-gray-500">
        Hasta 12 fotos, de hasta 50 MB por original. Se optimizan antes de subir.
      </p>
      {status && (
        <p role="status" className="text-sm text-green-700">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {value.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {value.map((url, index) => (
            <div
              key={`${url}-${index}`}
              className="overflow-hidden rounded-lg border border-gray-200 bg-white"
            >
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir foto ${index + 1}`}
              >
                <Image
                  src={url}
                  alt={`Foto ${index + 1}`}
                  width={180}
                  height={140}
                  unoptimized
                  className="aspect-[4/3] w-full object-cover"
                />
              </a>
              <button
                type="button"
                disabled={disabled || busy}
                aria-label={`Quitar foto ${index + 1}`}
                onClick={async () => {
                  if (
                    await confirmAction({
                      title: 'Quitar foto',
                      message: '¿Quitar esta foto? El cambio se aplicará al guardar.',
                      confirmLabel: 'Quitar foto',
                      danger: true,
                    })
                  )
                    onChange(value.filter((_, itemIndex) => itemIndex !== index))
                }}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                <PiTrash aria-hidden />
                Quitar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
