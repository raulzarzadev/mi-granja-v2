'use client'

import { createContext, useContext } from 'react'
import { IconLabel } from './Icon/emoji-icons'

export const MobileSubmenuContext = createContext(false)

export function MobileTabGrid({
  label,
  items,
  activeIndex,
  onSelect,
}: {
  label: string
  items: {
    label: string
    badgeCount?: number
    mobileOrder?: number
    hideInNavigation?: boolean
    hideOnMobile?: boolean
  }[]
  activeIndex: number
  onSelect: (index: number) => void
}) {
  const submenu = useContext(MobileSubmenuContext)
  const layout = submenu ? 'gap-1 rounded-xl border border-slate-200 bg-white p-1.5 mt-3' : 'gap-2'
  const button = submenu
    ? 'justify-start rounded-lg px-2 py-1 text-left text-[13px] leading-4'
    : 'justify-center rounded-xl px-1 py-1.5 text-sm'
  const active = submenu
    ? 'border-green-300 bg-green-50 text-green-900 font-semibold ring-1 ring-inset ring-green-600'
    : 'border-green-700 bg-green-700 text-white'
  const inactive = submenu
    ? 'border-transparent text-slate-600'
    : 'border-slate-200 bg-white text-slate-700'
  return (
    <div role="group" aria-label={label} className={`mb-2 grid grid-cols-2 sm:hidden ${layout}`}>
      {submenu && (
        <h3 className="col-span-2 mx-2 border-b border-slate-100 pt-1 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </h3>
      )}
      {items
        .map((tab, index) => ({ tab, index }))
        .filter(({ tab }) => !tab.hideInNavigation && !tab.hideOnMobile)
        .sort((a, b) => (a.tab.mobileOrder ?? a.index * 10) - (b.tab.mobileOrder ?? b.index * 10))
        .map(({ tab, index }) => (
          <button
            key={tab.label}
            type="button"
            aria-pressed={activeIndex === index}
            onClick={() => onSelect(index)}
            className={`flex min-h-11 min-w-0 flex-wrap cursor-pointer items-center gap-1 border font-medium [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-800 ${button} ${activeIndex === index ? active : `${inactive} hover:bg-green-50`}`}
          >
            <IconLabel
              label={tab.label}
              className="min-w-0 [overflow-wrap:anywhere]"
              iconClassName="size-4"
            />
            {!!tab.badgeCount && (
              <span
                className={`rounded-full px-1.5 text-xs font-semibold ${activeIndex === index && !submenu ? 'bg-white/20' : 'bg-slate-100'}`}
              >
                {tab.badgeCount}
              </span>
            )}
          </button>
        ))}
    </div>
  )
}
