'use client'

import React from 'react'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import { animalAge, computeAnimalStage } from '@/lib/animal-utils'
import {
  Animal,
  AnimalStatus,
  animal_gender_config,
  animal_icon,
  animal_stage_config,
  animal_status_colors,
  animal_status_icons,
  animal_status_labels,
} from '@/types/animals'
import { Icon, IconName } from './Icon/icon'
import ModalAnimalDetails from './ModalAnimalDetails'

interface AnimalTagProps {
  animal: Animal
  onClick?: () => void
  pressed?: boolean
  active?: boolean // para destacar el tag (ej: en la ficha del animal, para mostrar que es el mismo)
  showAge?: boolean
  showSpecies?: boolean
  showStage?: boolean
  size?: 'sm' | 'md'
  showModalOnClick?: boolean // si true, onClick abrirá el modal de detalles del animal
  variant?: 'chip' | 'header' | 'list'
  trailing?: React.ReactNode // contenido extra dentro del chip (ej: menú de acciones)
}

const AnimalTag: React.FC<AnimalTagProps> = ({
  animal,
  onClick,
  active,
  pressed,
  showAge = false,
  showSpecies = true,
  showStage = true,
  size = 'sm',
  showModalOnClick = false,
  variant = 'chip',
  trailing,
}) => {
  const status = (animal.status || 'activo') as AnimalStatus
  const inactive = status !== 'activo'

  // Edad: si muerto/vendido con statusAt, calcular a esa fecha
  const age = (() => {
    if (!showAge) return null
    if ((status === 'muerto' || status === 'vendido') && animal.statusAt) {
      const end = new Date(animal.statusAt as any)
      return animalAge(animal, { format: 'short', endDate: end })
    }
    return animalAge(animal, { format: 'short' })
  })()

  const stageCfg = animal_stage_config[animal.computedStage ?? computeAnimalStage(animal)]
  const genderCfg = animal_gender_config[animal.gender]
  const speciesIcon = animal_icon[animal.type]
  const statusLabel = animal_status_labels[status]
  const statusColor = animal_status_colors[status]
  const statusEmoji = animal_status_icons[status]
  const Tag = onClick ? 'button' : 'span'

  const isHeader = variant === 'header'
  const isList = variant === 'list'
  const chipSize = size === 'md' ? 'gap-1.5 px-3 py-2 text-sm' : 'gap-1 px-2 py-1 text-xs'
  const genderSize = size === 'md' ? 'w-6 h-6' : 'w-4 h-4'
  const genderIconSize = size === 'md' ? 4 : 3

  const tagEl = (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={pressed}
      className={`${isList ? 'w-full min-h-11 text-left whitespace-normal' : 'whitespace-nowrap'} transition-all ${
        isHeader
          ? `inline-flex flex-col items-start gap-1 text-lg font-semibold ${
              active ? 'text-green-700' : inactive ? 'text-gray-500' : 'text-gray-900'
            }`
          : `inline-flex items-center rounded-md font-medium ${chipSize} ${
              active
                ? 'bg-green-50 text-gray-900 border border-green-500 shadow-sm'
                : inactive
                  ? 'bg-gray-100 text-gray-500 border border-gray-200'
                  : 'bg-white text-gray-800 border border-gray-200'
            }`
      } ${onClick || showModalOnClick ? 'cursor-pointer hover:shadow-sm' : ''} ${
        (onClick || showModalOnClick) && !active && !inactive && !isHeader
          ? 'hover:border-green-400'
          : ''
      }`}
    >
      <span className={`inline-flex items-center gap-2 ${isList ? 'w-full min-w-0' : ''}`}>
        {isHeader && (
          <span className="text-2xl" title={animal.type}>
            <EmojiIcon emoji={speciesIcon} />
          </span>
        )}
        {!isHeader && showSpecies && (
          <span className={size === 'md' ? 'text-base' : 'text-sm'} title={animal.type}>
            <EmojiIcon emoji={speciesIcon} />
          </span>
        )}
        {!isHeader && showStage && stageCfg ? (
          <span title={stageCfg.label} className={size === 'md' ? 'text-base' : 'text-sm'}>
            <EmojiIcon emoji={stageCfg.icon} />
          </span>
        ) : null}
        {!isHeader ? (
          <span
            className={`inline-flex items-center justify-center rounded-full font-bold ${
              animal.gender === 'macho' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
            } ${genderSize}`}
            title={genderCfg.label}
          >
            <Icon icon={genderCfg.iconName as IconName} size={genderIconSize} />
          </span>
        ) : null}
        <strong className={isList ? 'min-w-0 flex-1 [overflow-wrap:anywhere]' : undefined}>
          {animal.animalNumber}
        </strong>
        {isHeader && (
          <span
            className={`inline-flex items-center justify-center rounded-full font-bold ${
              animal.gender === 'macho' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
            } w-7 h-7`}
            title={genderCfg.label}
          >
            <Icon icon={genderCfg.iconName as IconName} size={5} />
          </span>
        )}
        {!isHeader && (
          <span title={statusLabel} className="sr-only">
            <EmojiIcon emoji={statusEmoji} />
          </span>
        )}
        {age && age !== 'No registrado' && (
          <span
            className={`${isList ? 'shrink-0 text-slate-500' : ''} ${isHeader ? 'text-sm' : size === 'md' ? 'text-xs' : 'text-[10px]'} ${isList ? '' : active ? 'text-gray-500' : 'text-gray-400'}`}
          >
            {age}
          </span>
        )}
        {!isHeader && trailing ? (
          <span className="inline-flex items-center">{trailing}</span>
        ) : null}
      </span>
      {isHeader && (
        <span className="inline-flex items-center gap-2">
          {stageCfg && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${stageCfg.color}`}
            >
              <span>
                <EmojiIcon emoji={stageCfg.icon} />
              </span>
              <span>{stageCfg.label}</span>
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${statusColor}`}
          >
            <EmojiIcon emoji={statusEmoji} />
            <span>{statusLabel}</span>
          </span>
        </span>
      )}
    </Tag>
  )

  if (showModalOnClick) {
    return <ModalAnimalDetails animal={animal} triggerComponent={tagEl} />
  }

  return tagEl
}

export default AnimalTag
