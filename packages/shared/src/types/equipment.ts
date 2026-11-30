export const equipment_kinds = ['machinery', 'tool', 'infrastructure'] as const
export type EquipmentKind = (typeof equipment_kinds)[number]
export const equipment_kind_labels: Record<EquipmentKind, string> = {
  machinery: 'Maquinaria',
  tool: 'Herramientas',
  infrastructure: 'Infraestructura',
}
export const equipment_statuses = ['active', 'maintenance', 'retired'] as const
export type EquipmentStatus = (typeof equipment_statuses)[number]
export const equipment_status_labels: Record<EquipmentStatus, string> = {
  active: 'En uso',
  maintenance: 'En mantenimiento',
  retired: 'De baja',
}
export interface FarmEquipment {
  id: string
  farmId: string
  name: string
  kind: EquipmentKind
  status: EquipmentStatus
  serialNumber: string
  notes: string
  photoUrls?: string[]
  acquiredAt?: Date
  purchaseExpenseId?: string
  createdBy: string
  createdAt: Date
  updatedAt: Date
}
export type EquipmentInput = Pick<
  FarmEquipment,
  'name' | 'kind' | 'status' | 'serialNumber' | 'notes' | 'acquiredAt' | 'photoUrls'
>
export interface EquipmentPurchaseInput {
  /** Present only when editing the same expense's existing purchase. */
  equipmentId?: string
  name?: string
  kind?: EquipmentKind
  serialNumber?: string
}
