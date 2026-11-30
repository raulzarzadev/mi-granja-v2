'use client'

import Link from 'next/link'
import { useBilling } from '@/hooks/useBilling'
import { getTierById } from '@/types/billing'

interface PlanMenuSectionProps {
  onNavigate: () => void
}

export function PlanMenuSection({ onNavigate }: PlanMenuSectionProps) {
  const { usage, subscription, isLoading } = useBilling()
  const currentTier = getTierById(
    usage?.currentTierId ?? subscription?.tierId ?? 'free',
    usage?.tiers,
  )

  return (
    <div className="p-2" role="none">
      <Link
        href="/plan"
        role="menuitem"
        onClick={onNavigate}
        className="flex min-h-16 items-center gap-3 rounded-lg px-2 py-3 text-gray-900 transition-colors hover:bg-green-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700"
      >
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-green-50 text-green-700"
        >
          <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
              d="M3.75 7.5h16.5m-15 9h3m-3.75 3h15a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5h-15A1.5 1.5 0 0 0 3 6v12a1.5 1.5 0 0 0 1.5 1.5Z"
            />
          </svg>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Plan {currentTier.label}</span>
          <span className="mt-0.5 block text-sm text-gray-600">
            {isLoading || !usage ? 'Consultando uso…' : `${usage.animalCount} animales activos`}
          </span>
          <span className="mt-1 block text-xs font-medium text-green-700">
            Ver planes y cambiar
          </span>
        </span>
        <span aria-hidden="true" className="text-gray-400">
          →
        </span>
      </Link>
    </div>
  )
}
