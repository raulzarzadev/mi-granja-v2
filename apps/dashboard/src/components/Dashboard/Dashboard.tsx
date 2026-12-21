'use client'

import React, { useState } from 'react'
import { useSelector } from 'react-redux'
import FarmSection from '@/components/FarmSection'
import Navbar from '@/components/Navbar'
import ProfileSection from '@/components/ProfileSection'
import Tabs from '@/components/Tabs'
import { RootState } from '@/features/store'
import { useExpenseAccess } from '@/hooks/useExpenseAccess'
import { useFarmCRUD } from '@/hooks/useFarmCRUD'
import { trackOnboardingCompleted, trackOnboardingStepCompleted } from '@/lib/analytics/track'
import ModalOnboarding from '../onboarding/ModalOnboarding'
import ModalWelcomeFarm from '../onboarding/ModalWelcomeFarm'
import RecordsTab from '../RecordsTab'
import RemindersTab from '../RemindersTab'
import { AnimalSelectionProvider } from './AnimalSelectionContext'
import AnimalsSection from './Animals/AnimalsSection'
import { initialAnimalFilters, useAnimalFilterState } from './Animals/animals-filters'
import QuickCreateButton, { SidebarAssistantShortcut } from './QuickCreateButton'

/**
 * Dashboard principal de la aplicación
 * Muestra resumen del ganado y permite gestionar animales
 */
const Dashboard: React.FC = () => {
  const canAccessExpenses = useExpenseAccess()
  const { user } = useSelector((state: RootState) => state.auth)
  const { farms, currentFarm } = useFarmCRUD()

  const { filters, setFilters } = useAnimalFilterState()
  const [breedingFilters, setBreedingFilters] = useState(initialAnimalFilters)
  React.useEffect(() => {
    setFilters((prev) => (prev.area.length ? { ...prev, area: [] } : prev))
    setBreedingFilters((prev) => (prev.area.length ? { ...prev, area: [] } : prev))
  }, [currentFarm?.id, setFilters])
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [welcomeFarmName, setWelcomeFarmName] = useState<string | null>(null)

  if (!user) {
    return null
  }

  // Escritorio: Recordatorios primero, bajo Asistente IA y Crear nuevo.
  // Móvil: al centro de la barra inferior (entre Empadres y Registros).
  const tabs = [
    {
      label: '🛎️ Recordatorios',
      sidebarItems: {
        labels: ['📋 Todos', '🤰 Partos', '🍼 Destetes'],
        slugs: ['todos', 'partos', 'destetes'],
        paramKey: 'reminders-section',
      },
      compactOnMobile: true,
      mobileOrder: 25,
      content: <RemindersTab />,
    },
    {
      label: '🐄 Animales',
      content: <AnimalsSection filters={filters} setFilters={setFilters} />,
    },
    {
      label: '🛏️ Empadres',
      sidebarItems: {
        labels: ['🛏️ En curso', '📋 Terminados'],
        slugs: ['en-curso', 'terminados'],
        paramKey: 'breedings-section',
      },
      content: (
        <AnimalsSection
          section="breedings"
          filters={breedingFilters}
          setFilters={setBreedingFilters}
        />
      ),
    },
    {
      label: '🚜 Granja',
      sidebarItems: {
        labels: [
          '📊 Estadísticas',
          '💲 Ventas',
          '⛳ Áreas',
          ...(canAccessExpenses ? ['💰 Gastos', '📦 Insumos', '🛠️ Equipamiento'] : []),
          '👷 Colaboradores',
          '💾 Respaldos',
          '⚙️ Configuración',
        ],
        slugs: [
          'estadisticas',
          'ventas',
          'areas',
          ...(canAccessExpenses ? ['gastos', 'insumos', 'equipamiento'] : []),
          'colaboradores',
          'respaldos',
          'configuracion',
        ],
        paramKey: 'farm-tabs',
      },
      content: <FarmSection />,
    },
    {
      label: '📋 Historial de registros',
      mobileLabel: '📋 Historial',
      slug: 'registros',
      compactOnMobile: true,
      content: <RecordsTab />,
    },
    {
      label: '👤 Perfil',
      hideOnMobile: true,
      hideInNavigation: true,
      content: <ProfileSection />,
    },
  ]

  return (
    <AnimalSelectionProvider key={currentFarm?.id ?? 'no-farm'}>
      <div
        data-dashboard-shell
        className="min-[1100px]:@container/dashboard min-h-screen w-full min-w-0 max-w-full bg-gray-50"
      >
        <Navbar />

        <main className="mx-auto w-full min-w-0 max-w-7xl px-2 py-2 sm:px-3 lg:px-4">
          {/* Si no hay granjas, priorizar creacion/seleccion */}
          {farms.length === 0 ? (
            <FarmSection
              onFarmCreated={(farm) => {
                trackOnboardingStepCompleted({ step_name: 'first_farm_created', step_number: 1 })
                setWelcomeFarmName(farm.name)
              }}
            />
          ) : (
            <Tabs
              tabs={tabs}
              tabsId="dashboard-main"
              initialActiveTab={1}
              sidebarOnDesktop
              bottomOnMobile
              hideScrollbar
              sidebarHeader={currentFarm ? <SidebarAssistantShortcut /> : undefined}
              sidebarScrollHeader={
                currentFarm ? <QuickCreateButton placement="sidebar" hideAssistant /> : undefined
              }
            />
          )}

          <ModalOnboarding
            isOpen={showOnboarding}
            onClose={() => setShowOnboarding(false)}
            source="dashboard"
          />
          <ModalWelcomeFarm
            farmName={welcomeFarmName}
            onClose={() => {
              trackOnboardingCompleted({ action: 'start' })
              setWelcomeFarmName(null)
            }}
            onShowGuide={() => {
              trackOnboardingCompleted({ action: 'show_guide' })
              setWelcomeFarmName(null)
              setShowOnboarding(true)
            }}
          />
        </main>
        {currentFarm && <QuickCreateButton />}
      </div>
    </AnimalSelectionProvider>
  )
}

export default Dashboard
