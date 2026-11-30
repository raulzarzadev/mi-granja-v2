import {
  type EquipmentInput,
  type EquipmentPurchaseInput,
  equipment_kinds,
  equipment_statuses,
} from '../types/equipment'
import { validatePhotoUrls } from './photos'

export function validateEquipmentPurchase(input: EquipmentPurchaseInput): string | null {
  if (input.equipmentId) return null
  if (!input.name?.trim() || input.name.length > 120)
    return 'Escribe el nombre del equipo (hasta 120 caracteres).'
  if (!equipment_kinds.includes(input.kind!))
    return 'Selecciona Maquinaria, Herramientas o Infraestructura.'
  if ((input.serialNumber?.length || 0) > 120)
    return 'El número de serie admite hasta 120 caracteres.'
  return null
}
export function validateEquipment(input: EquipmentInput): string | null {
  const error = validateEquipmentPurchase({ ...input, equipmentId: undefined })
  if (error) return error
  if (!equipment_statuses.includes(input.status)) return 'Selecciona un estado válido.'
  const photosError = validatePhotoUrls(input.photoUrls)
  if (photosError) return photosError
  if (input.notes.length > 2000) return 'Las notas admiten hasta 2000 caracteres.'
  if (input.acquiredAt && Number.isNaN(input.acquiredAt.getTime()))
    return 'La fecha de adquisición no es válida.'
  return null
}
