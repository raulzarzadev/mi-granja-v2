'use client'
import TabAreas from '@/components/Dashboard/Animals/tabs/TabAreas'
import { useAnimalCRUD } from '@/hooks/useAnimalCRUD'
import { useFarmCRUD } from '@/hooks/useFarmCRUD'

/** Same editor and domain services as Animales → Áreas, without animal-list filters. */
export default function FarmAreasTab() {
  const { currentFarm } = useFarmCRUD()
  const { animals, isLoading } = useAnimalCRUD()
  if (!currentFarm) return null
  if (isLoading)
    return (
      <p role="status" className="py-4 text-sm text-gray-500">
        Cargando animales de las áreas…
      </p>
    )
  return (
    <TabAreas
      key={currentFarm.id}
      areas={currentFarm.areas || []}
      animals={animals.filter(
        (animal) => animal.status === 'activo' && animal.farmId === currentFarm.id,
      )}
    />
  )
}
