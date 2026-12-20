import Tabs from '@/components/Tabs'

interface EtapaTab {
  label: string
  count: number
  badgeCount?: number
  content: React.ReactNode
}

interface Props {
  etapasTabs: EtapaTab[]
}

const TabEtapas: React.FC<Props> = ({ etapasTabs }) => {
  const tabs = etapasTabs
    .filter(({ count }) => count > 0)
    .map(({ count, label, ...tab }) => ({ ...tab, label: `${label} (${count})` }))

  if (!tabs.length) {
    return (
      <p role="status" className="p-3 text-sm text-slate-600">
        No hay animales que coincidan con los filtros en ninguna etapa.
      </p>
    )
  }

  return (
    <div className="mt-2 space-y-3">
      <Tabs tabs={tabs} tabsId="animals-etapas" mobileGridLabel="Etapas de animales" />
    </div>
  )
}

export default TabEtapas
