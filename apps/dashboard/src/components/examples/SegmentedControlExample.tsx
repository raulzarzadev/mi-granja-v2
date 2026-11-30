'use client'

import { useState } from 'react'
import { PiCirclesFour, PiGenderFemale, PiGenderMale } from 'react-icons/pi'
import SegmentedControl from '@/components/inputs/SegmentedControl'

export default function SegmentedControlExample() {
  const [value, setValue] = useState('all')
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        Selección única reutilizable, con iconos, contadores opcionales y navegación con teclado.
      </p>
      <SegmentedControl
        label="Filtrar por sexo"
        value={value}
        onChange={setValue}
        options={[
          { value: 'all', label: 'Todos', icon: <PiCirclesFour />, count: 24 },
          { value: 'male', label: 'Machos', icon: <PiGenderMale />, count: 8 },
          { value: 'female', label: 'Hembras', icon: <PiGenderFemale />, count: 16 },
        ]}
      />
    </div>
  )
}
