'use client'

import { useMemo, useState } from 'react'
import AnimalTag from '@/components/AnimalTag'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import { Modal } from '@/components/Modal'
import ModalAnimalDetails from '@/components/ModalAnimalDetails'
import { animalAge } from '@/lib/animal-utils'
import { type Animal, animal_gender_config } from '@/types/animals'

function sortByAnimalNumber(list: Animal[]): Animal[] {
  return [...list].sort((a, b) =>
    (a.animalNumber || '').localeCompare(b.animalNumber || '', 'es', { numeric: true }),
  )
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>'"]/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character] ??
      character,
  )
}

const GENDER_ICON_PATHS = {
  hembra: {
    viewBox: '0 0 256 512',
    path: 'M128 0c35.346 0 64 28.654 64 64s-28.654 64-64 64c-35.346 0-64-28.654-64-64S92.654 0 128 0m119.283 354.179l-48-192A24 24 0 0 0 176 144h-11.36c-22.711 10.443-49.59 10.894-73.28 0H80a24 24 0 0 0-23.283 18.179l-48 192C4.935 369.305 16.383 384 32 384h56v104c0 13.255 10.745 24 24 24h32c13.255 0 24-10.745 24-24V384h56c15.591 0 27.071-14.671 23.283-29.821z',
  },
  macho: {
    viewBox: '0 0 192 512',
    path: 'M96 0c35.346 0 64 28.654 64 64s-28.654 64-64 64-64-28.654-64-64S60.654 0 96 0m48 144h-11.36c-22.711 10.443-49.59 10.894-73.28 0H48c-26.51 0-48 21.49-48 48v136c0 13.255 10.745 24 24 24h16v136c0 13.255 10.745 24 24 24h64c13.255 0 24-10.745 24-24V352h16c13.255 0 24-10.745 24-24V192c0-26.51-21.49-48-48-48z',
  },
} as const

function genderIconSvg(gender: Animal['gender']): string {
  const icon = GENDER_ICON_PATHS[gender]
  return `<svg viewBox="${icon.viewBox}" aria-hidden="true" focusable="false"><path d="${icon.path}" /></svg>`
}

interface AnimalPrintListModalProps {
  title: string
  animals: Animal[]
  onClose: () => void
}

export default function AnimalPrintListModal({
  title,
  animals,
  onClose,
}: AnimalPrintListModalProps) {
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [selectedAnimal, setSelectedAnimal] = useState<Animal | null>(null)
  const sorted = useMemo(() => sortByAnimalNumber(animals), [animals])

  const toggle = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handlePrint = () => {
    const rows = sorted
      .map((animal) => {
        const isChecked = checked.has(animal.id)
        const box = isChecked ? '✓' : ''
        const number = animal.animalNumber || animal.id.slice(0, 6)
        const gender = animal_gender_config[animal.gender]
        const genderClass = animal.gender === 'hembra' ? 'female' : 'male'
        const age = animalAge(animal, { format: 'short' })
        const ageLabel = age === 'No registrado' ? '—' : age
        return `<li><span class="box">${box}</span><span class="gender ${genderClass}" aria-label="${gender.label}">${genderIconSvg(animal.gender)}</span><span class="num">${escapeHtml(number)}</span><span class="age">${escapeHtml(ageLabel)}</span></li>`
      })
      .join('')

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Lista: ${title}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 24px; color: #111; }
  h1 { font-size: 18px; margin: 0 0 16px; }
  .meta { font-size: 12px; color: #555; margin-bottom: 8px; }
  ul { list-style: none; padding: 0; margin: 0; columns: 3; column-gap: 10pt; }
  li { display: flex; align-items: center; gap: 3pt; font-size: 10pt; line-height: 1.1; padding: 2pt 0; margin-bottom: 7pt; break-inside: avoid; }
  .box { margin-inline-end: 3pt; display: inline-grid; place-items: center; flex: 0 0 13pt; height: 13pt; border: 1pt solid #444; border-radius: 2.5pt; font-size: 11pt; font-weight: 700; line-height: 1; }
  .num { font-size: 14pt; font-weight: 700; overflow-wrap: anywhere; }
  .gender { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 12pt; height: 14pt; border-radius: 9999px; font-size: 14px; font-weight: 700; }
  .gender.female { background: #fce7f3; color: #db2777; }
  .gender.male { background: #dbeafe; color: #2563eb; }
  .gender svg { width: 12px; height: 16px; fill: currentColor; }
  .age { margin-inline-start: 2pt; color: #6b7280; }
  @media print { body { padding: 12px; } }
</style>
</head>
<body>
  <h1>Lista de: ${title}</h1>
  <div class="meta">Total: ${sorted.length} · Marcados: ${checked.size}</div>
  <ul>${rows}</ul>
  <script>
    window.addEventListener('load', () => { setTimeout(() => { window.print(); }, 150); });
  </script>
</body>
</html>`

    const printWindow = window.open('', '_blank', 'width=900,height=700')
    if (!printWindow) return
    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()
  }

  return (
    <Modal isOpen onClose={onClose} title={`Lista de: ${title}`} size="xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-gray-600">
          Total: {sorted.length} · Marcados: {checked.size}
        </div>
        <button
          type="button"
          onClick={handlePrint}
          disabled={sorted.length === 0}
          className="min-h-11 px-3 py-1.5 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <EmojiIcon emoji="🖨️" /> Imprimir
        </button>
      </div>

      {sorted.length === 0 ? (
        <div className="text-center text-gray-500 py-8 text-sm">Sin animales en esta categoría</div>
      ) : (
        <div className="columns-[12rem] gap-3">
          {sorted.map((animal) => {
            const isChecked = checked.has(animal.id)
            return (
              <div key={animal.id} className="mb-2 flex break-inside-avoid items-center">
                <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded focus-within:ring-2 focus-within:ring-blue-600">
                  <input
                    type="checkbox"
                    aria-label={`Marcar ${animal.animalNumber}`}
                    checked={isChecked}
                    onChange={() => toggle(animal.id)}
                    className="size-4 cursor-pointer accent-green-700"
                  />
                </label>
                <div className={`min-w-0 flex-1 ${isChecked ? 'opacity-60' : ''}`}>
                  <AnimalTag
                    animal={animal}
                    showAge
                    showSpecies={false}
                    showStage={false}
                    size="md"
                    variant="list"
                    onClick={() => setSelectedAnimal(animal)}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}
      {selectedAnimal && (
        <ModalAnimalDetails
          isOpen
          animal={selectedAnimal}
          onClose={() => setSelectedAnimal(null)}
        />
      )}
    </Modal>
  )
}
