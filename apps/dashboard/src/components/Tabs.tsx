'use client'

import { useSearchParams } from 'next/navigation'
import React, {
  createContext,
  KeyboardEvent,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { IconLabel } from './Icon/emoji-icons'
import { MobileSubmenuContext, MobileTabGrid } from './MobileTabGrid'

type Tab = {
  slug?: string
  label: string
  content: ReactNode
  badgeCount?: number
  hideOnMobile?: boolean
  /** Conserva el contenido y su URL, sin mostrar acceso en la navegación. */
  hideInNavigation?: boolean
  /** Posición en la barra inferior móvil (CSS `order`); por defecto índice × 10 */
  mobileOrder?: number
  mobileLabel?: string
  /** Letra más chica en la barra inferior móvil, para etiquetas largas */
  compactOnMobile?: boolean
  description?: string
  sidebarItems?: { labels: string[]; slugs: string[]; paramKey: string }
}

/** Sub-tabs que un Tabs anidado expone al menú lateral del Tabs padre */
type SubTabsInfo = {
  slugs: string[]
  labels: string[]
  badges: Array<number | undefined>
  /** Tabs anidado: el activo se lee de este parámetro de la URL */
  paramKey?: string
  initialActiveTab?: number
  /** Sub-items controlados (ej. filtros): el registrante maneja el activo y la selección */
  activeIndex?: number
  onSelect?: (index: number) => void
}

/**
 * Solo lo provee un Tabs con sidebarOnDesktop, para su nivel inmediato de hijos.
 * Registra sub-tabs y devuelve la función para desregistrarlos.
 */
const SubTabsContext = createContext<((info: SubTabsInfo) => () => void) | null>(null)

/** Evento para sincronizar Tabs cuando otro cambia la URL (pushState no dispara popstate) */
const TABS_URL_CHANGE = 'tabs:url-change'

type TabsProps = {
  tabs: Tab[]
  initialActiveTab?: number
  /** Identificador unico usado como parametro en la URL (ej. ?dashboard-main=animales) */
  tabsId?: string
  /** Si debe persistir el estado (por defecto true) */
  persistState?: boolean
  /** Elemento opcional renderizado al final de la fila de tabs (ej. boton de ayuda) */
  trailingAction?: ReactNode
  /** Oculta la barra visual manteniendo el desplazamiento horizontal */
  hideScrollbar?: boolean
  compact?: boolean
  /** Nombre accesible del selector que sustituye las pestañas en móvil. */
  mobileGridLabel?: string
  /** Muestra todas las secciones y sincroniza el tab activo con el scroll vertical */
  scrollSpy?: boolean
  /** Distancia adicional desde los tabs para activar la siguiente sección */
  scrollSpyOffset?: number
  /** Desde 1100px de ancho disponible muestra los tabs como menú lateral a la izquierda */
  sidebarOnDesktop?: boolean
  /** Fija las pestañas principales al borde inferior en móvil. */
  bottomOnMobile?: boolean
  sidebarHeader?: ReactNode
  sidebarScrollHeader?: ReactNode
}

/** Genera un slug a partir del label del tab, quitando emojis */
const slugify = (label: string): string =>
  label
    .replace(/\p{Emoji_Presentation}/gu, '')
    .replace(/\p{Emoji}\uFE0F?/gu, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

/** Lee un parametro de la URL actual */
const getParam = (key: string): string | null => {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get(key)
}

/** Actualiza un parametro en la URL sin recargar la pagina */
const setParam = (key: string, value: string) => {
  const params = new URLSearchParams(window.location.search)
  params.set(key, value)
  const url = `${window.location.pathname}?${params.toString()}`
  window.history.pushState({}, '', url)
  window.dispatchEvent(new Event(TABS_URL_CHANGE))
}

/** Resuelve el índice activo según el parámetro de la URL (exacto o por prefijo) */
const resolveIndexFromUrl = (paramKey: string, slugs: string[], fallback: number): number => {
  const paramValue = getParam(paramKey)
  if (!paramValue) return fallback
  const idx = slugs.indexOf(paramValue)
  if (idx >= 0) return idx
  // Prefix match — allows stable links when slugs include dynamic counts (e.g. "empadre-5")
  const prefixIdx = slugs.findIndex((s) => s.startsWith(`${paramValue}-`))
  return prefixIdx >= 0 ? prefixIdx : fallback
}

const getScrollableParent = (element: HTMLElement): HTMLElement | Window => {
  let parent = element.parentElement
  while (parent) {
    const overflowY = window.getComputedStyle(parent).overflowY
    if (/(auto|scroll|overlay)/.test(overflowY)) return parent
    parent = parent.parentElement
  }
  return window
}

const bottomNavigationStyles = `
          [data-bottom-navigation]:has([data-dashboard-search]),
          main:has([data-dashboard-search]) ~ .quick-create-floating {
            --search-height: 3.75rem;
          }

          [data-dashboard-search] {
            position: fixed;
            inset-inline: var(--assistant-layout-width, 0px) 0;
            bottom: var(--bottom-nav-height);
            z-index: 39;
            background: white;
            display: flex;
            flex-direction: column-reverse;
            margin: 0;
            border-radius: 0;
            box-shadow: 0 -3px 12px rgb(0 0 0 / 0.06);
          }

          [data-bottom-navigation]:has([data-dashboard-search][data-keyboard-open]) > .tabs-scrollbar-shell {
            display: none;
          }

          [data-dashboard-search][data-keyboard-open] {
            bottom: max(0px, calc(100% - var(--fixed-bottom-edge)));
          }

          [data-dashboard-search] > :first-child {
            padding: 0.5rem max(0.75rem, env(safe-area-inset-right)) 0.5rem max(0.75rem, env(safe-area-inset-left));
          }

          [data-dashboard-search] .animal-filter-options .animal-filter-group {
            display: contents;
          }

          [data-dashboard-search] .animal-filter-options [role="menu"] {
            order: -1;
            flex-basis: 100%;
            max-height: clamp(5.5rem, calc(100dvh - var(--bottom-nav-height) - 17rem), 36dvh);
            margin: 0 0 0.25rem;
            overscroll-behavior: contain;
          }

          [data-dashboard-search][data-keyboard-open] .animal-filter-options {
            display: none;
          }

          [data-dashboard-search] [role="menu"] {
            width: 100%;
            position: static;
            margin-top: 0.25rem;
          }

          [data-dashboard-search] div:has(> [role="menu"]) {
            width: 100%;
          }

          main:has([data-dashboard-search] :is(input:focus, .animal-filter-options)) ~ .quick-create-floating {
            display: none;
          }

          [data-bottom-navigation] [role="tab"][data-compact-on-mobile] {
            font-size: 9px;
            letter-spacing: -0.02em;
          }
          [data-bottom-navigation] {
            --bottom-nav-height: calc(4.125rem + 1px + env(safe-area-inset-bottom, 0px));
            padding-bottom: calc(var(--bottom-nav-height) + 1rem + var(--search-height, 0px));
          }
          [data-bottom-navigation] > .tabs-scrollbar-shell {
            position: fixed;
            inset: auto 0 0 var(--assistant-layout-width, 0px);
            height: var(--bottom-nav-height);
            width: auto;
            overflow: clip;
            box-sizing: border-box;
            z-index: 30;
            border-top: 1px solid rgb(229 231 235);
            background: white;
            padding: 0.375rem max(0.25rem, env(safe-area-inset-right)) env(safe-area-inset-bottom, 0px) max(0.25rem, env(safe-area-inset-left));
            box-shadow: 0 -4px 16px rgb(0 0 0 / 0.05);
          }
          [data-bottom-navigation] > .tabs-scrollbar-shell > .tabs-list-container > [role="tablist"] {
            display: grid;
            grid-template-columns: repeat(var(--mobile-tab-count, 5), minmax(0, 1fr));
            width: 100%;
            min-width: 0;
            gap: 0.125rem;
            overflow: clip;
            padding: 0;
          }
          [data-bottom-navigation] > .tabs-scrollbar-shell > .tabs-list-container > [role="tablist"] > [data-hide-on-mobile] {
            display: none;
          }
          [data-bottom-navigation] > .tabs-scrollbar-shell > .tabs-list-container > [role="tablist"] > [role="tab"] {
            order: var(--mobile-order, 0);
            width: 100%;
            max-width: 100%;
            min-width: 0;
            min-height: 3.75rem;
            justify-content: center;
            padding: 0.375rem 0;
            border: 0;
            border-radius: 0.75rem;
            box-shadow: none;
            font-size: 10px;
            background: white;
            color: rgb(75 85 99);
            transition-property: background-color, color;
          }
          [data-bottom-navigation] > .tabs-scrollbar-shell > .tabs-list-container > [role="tablist"] > [aria-selected="true"] {
            background: rgb(187 247 208);
            color: rgb(21 128 61);
            font-weight: 700;
          }
          [data-bottom-navigation] .bottom-tab-label {
            min-width: 0;
            max-width: 100%;
            flex-direction: column;
            gap: 0.375rem;
          }
          [data-bottom-navigation] .bottom-tab-label > span {
            max-width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          [data-bottom-navigation] .bottom-tab-label > svg {
            width: 1.5rem;
            height: 1.5rem;
          }
          [data-bottom-navigation] .bottom-tab-badge {
            position: absolute;
            top: 0;
            right: 0.125rem;
            background: rgb(185 28 28);
            color: white;
            padding: 0 0.25rem;
          }
          [data-bottom-navigation] .bottom-tab-ring,
          [data-bottom-navigation] > .tabs-scrollbar-shell > .tabs-list-container > .tabs-scrollbar-track {
            display: none;
          }
`

const Tabs: React.FC<TabsProps> = ({
  tabs,
  initialActiveTab = 0,
  tabsId,
  persistState = true,
  trailingAction,
  hideScrollbar = false,
  compact = false,
  mobileGridLabel,
  scrollSpy = false,
  scrollSpyOffset = 160,
  sidebarOnDesktop = false,
  bottomOnMobile = false,
  sidebarHeader,
  sidebarScrollHeader,
}) => {
  // Clases que solo aplican cuando el tab se muestra como menú lateral en escritorio
  const sb = (classes: string) => (sidebarOnDesktop ? classes : '')
  const paramKey = tabsId || 'tab'
  const navigationQuery = useSearchParams()?.toString() || ''

  const slugs = useMemo(
    () => tabs.map((tab, i) => tab.slug || slugify(tab.label) || String(i)),
    [tabs.map((t) => `${t.slug || ''}:${t.label}`).join(',')],
  )

  const resolveTab = useCallback((): number => {
    if (typeof window === 'undefined') return initialActiveTab
    return resolveIndexFromUrl(paramKey, slugs, initialActiveTab)
  }, [paramKey, slugs, initialActiveTab])

  const [activeTab, setActiveTab] = useState(resolveTab)
  const [collapsedMenus, setCollapsedMenus] = useState<Set<string>>(() => new Set())
  const tabListRef = useRef<HTMLDivElement>(null)
  const sidebarShellRef = useRef<HTMLDivElement>(null)
  const sectionRefs = useRef<Array<HTMLElement | null>>([])
  const initialSectionScrollRef = useRef(false)
  const [scrollbar, setScrollbar] = useState({
    visible: false,
    thumbWidth: 0,
    thumbOffset: 0,
  })

  // El espacio útil empieza en la posición real del lateral, debajo del navbar.
  useEffect(() => {
    if (!sidebarOnDesktop) return
    const shell = sidebarShellRef.current
    if (!shell) return
    let frame = 0
    const measure = () => {
      frame = 0
      const viewport = window.visualViewport
      const top = viewport?.offsetTop ?? 0
      const bottom = top + (viewport?.height ?? window.innerHeight)
      const available = Math.max(
        44,
        bottom - Math.max(top + 16, shell.getBoundingClientRect().top) - 16,
      )
      const value = `${Math.floor(available)}px`
      if (shell.style.getPropertyValue('--sidebar-available-height') !== value) {
        shell.style.setProperty('--sidebar-available-height', value)
      }
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('resize', schedule)
    document.addEventListener('scroll', schedule, true)
    window.visualViewport?.addEventListener('resize', schedule)
    window.visualViewport?.addEventListener('scroll', schedule)
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
    if (shell.parentElement) observer?.observe(shell.parentElement)
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('resize', schedule)
      document.removeEventListener('scroll', schedule, true)
      window.visualViewport?.removeEventListener('resize', schedule)
      window.visualViewport?.removeEventListener('scroll', schedule)
    }
  }, [sidebarOnDesktop])

  const updateScrollbar = useCallback(() => {
    const tabList = tabListRef.current
    if (!tabList || hideScrollbar) return

    const viewportWidth = tabList.clientWidth
    const maxScrollLeft = tabList.scrollWidth - viewportWidth

    if (maxScrollLeft <= 0 || viewportWidth === 0) {
      setScrollbar((current) =>
        current.visible ? { visible: false, thumbWidth: 0, thumbOffset: 0 } : current,
      )
      return
    }

    const thumbWidth = Math.max((viewportWidth / tabList.scrollWidth) * viewportWidth, 24)
    const maxThumbOffset = viewportWidth - thumbWidth
    const thumbOffset = (tabList.scrollLeft / maxScrollLeft) * maxThumbOffset

    setScrollbar({
      visible: true,
      thumbWidth,
      thumbOffset,
    })
  }, [hideScrollbar])

  useEffect(() => {
    const tabList = tabListRef.current
    if (!tabList || hideScrollbar) return

    updateScrollbar()
    tabList.addEventListener('scroll', updateScrollbar, { passive: true })
    window.addEventListener('resize', updateScrollbar)

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollbar) : null
    resizeObserver?.observe(tabList)
    Array.from(tabList.children).forEach((child) => {
      resizeObserver?.observe(child)
    })

    return () => {
      tabList.removeEventListener('scroll', updateScrollbar)
      window.removeEventListener('resize', updateScrollbar)
      resizeObserver?.disconnect()
    }
  }, [hideScrollbar, slugs, trailingAction, updateScrollbar])

  // Sync con URL al montar y al navegar back/forward
  useEffect(() => {
    setActiveTab(resolveTab())

    const onPopState = () => setActiveTab(resolveTab())
    window.addEventListener('popstate', onPopState)
    window.addEventListener(TABS_URL_CHANGE, onPopState)
    return () => {
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener(TABS_URL_CHANGE, onPopState)
    }
  }, [resolveTab, navigationQuery])

  // Registrar mis tabs en el menú lateral del Tabs padre (si lo hay)
  const inMobileMenu = useContext(MobileSubmenuContext)
  const registerInParent = useContext(SubTabsContext)
  const labelsKey = tabs.map((t) => t.label).join(',')
  const badgesKey = tabs.map((t) => t.badgeCount ?? '').join(',')
  useEffect(() => {
    if (!registerInParent) return
    return registerInParent({
      paramKey,
      slugs,
      labels: tabs.map((t) => t.label),
      badges: tabs.map((t) => t.badgeCount),
      initialActiveTab,
    })
  }, [registerInParent, paramKey, slugs, labelsKey, badgesKey, initialActiveTab])

  // Sub-tabs del tab activo, mostrados anidados en el menú lateral
  // Puede haber más de un Tabs hijo (ej. un modal con tabs); se muestra el primero registrado
  const [subTabsList, setSubTabsList] = useState<
    Array<{ id: symbol; parent: number; info: SubTabsInfo }>
  >([])
  const [cachedSubTabs, setCachedSubTabs] = useState<Record<number, SubTabsInfo>>({})
  const [pendingSubSelection, setPendingSubSelection] = useState<{
    parent: number
    index: number
  } | null>(null)
  const subTabs = subTabsList.find((entry) => entry.parent === activeTab)?.info ?? null
  const registerSubTabs = useCallback(
    (info: SubTabsInfo) => {
      const id = Symbol('sub-tabs')
      setSubTabsList((list) => [...list, { id, parent: activeTab, info }])
      setCachedSubTabs((cache) => ({ ...cache, [activeTab]: { ...info, onSelect: undefined } }))
      return () => setSubTabsList((list) => list.filter((entry) => entry.id !== id))
    },
    [activeTab],
  )
  useEffect(() => {
    if (!pendingSubSelection || pendingSubSelection.parent !== activeTab || !subTabs) return
    if (subTabs.onSelect) subTabs.onSelect(pendingSubSelection.index)
    else if (subTabs.paramKey) setParam(subTabs.paramKey, subTabs.slugs[pendingSubSelection.index])
    setPendingSubSelection(null)
  }, [pendingSubSelection, activeTab, subTabs])
  const [activeSubTab, setActiveSubTab] = useState(0)
  useEffect(() => {
    const paramKey = subTabs?.paramKey
    if (!subTabs || !paramKey) return
    const sync = () =>
      setActiveSubTab(resolveIndexFromUrl(paramKey, subTabs.slugs, subTabs.initialActiveTab ?? 0))
    sync()
    window.addEventListener('popstate', sync)
    window.addEventListener(TABS_URL_CHANGE, sync)
    return () => {
      window.removeEventListener('popstate', sync)
      window.removeEventListener(TABS_URL_CHANGE, sync)
    }
  }, [subTabs, navigationQuery])

  const scrollToSection = useCallback((index: number) => {
    const section = sectionRefs.current[index]
    if (!section) return

    const scrollParent = getScrollableParent(section)
    const tabShell = tabListRef.current?.parentElement
    const stickyOffset = (tabShell?.getBoundingClientRect().height ?? 0) + 8
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const behavior = prefersReducedMotion ? 'auto' : 'smooth'

    if (scrollParent instanceof HTMLElement) {
      const parentRect = scrollParent.getBoundingClientRect()
      const top =
        scrollParent.scrollTop + section.getBoundingClientRect().top - parentRect.top - stickyOffset
      const previousScrollTop = scrollParent.scrollTop
      try {
        scrollParent.scrollTo({ top, behavior })
      } catch {
        scrollParent.scrollTop = top
      }
      requestAnimationFrame(() => {
        if (scrollParent.scrollTop === previousScrollTop) scrollParent.scrollTop = top
      })
      return
    }

    const top = window.scrollY + section.getBoundingClientRect().top - stickyOffset
    const previousScrollY = window.scrollY
    try {
      window.scrollTo({ top, behavior })
    } catch {
      window.scrollTo(0, top)
    }
    requestAnimationFrame(() => {
      if (window.scrollY === previousScrollY) window.scrollTo(0, top)
    })
  }, [])

  const changeActiveTab = useCallback(
    (newIndex: number, shouldScroll = false) => {
      setActiveTab(newIndex)
      if (persistState) {
        setParam(paramKey, slugs[newIndex])
      }
      if (shouldScroll) {
        scrollToSection(newIndex)
      }
    },
    [paramKey, persistState, scrollToSection, slugs],
  )

  const updateActiveFromScroll = useCallback(() => {
    if (!scrollSpy) return

    const tabListBottom = tabListRef.current?.getBoundingClientRect().bottom ?? 0
    let nextActiveTab = 0

    sectionRefs.current.forEach((section, index) => {
      if (section && section.getBoundingClientRect().top <= tabListBottom + scrollSpyOffset) {
        nextActiveTab = index
      }
    })

    setActiveTab((current) => (current === nextActiveTab ? current : nextActiveTab))
  }, [scrollSpy, scrollSpyOffset])

  useEffect(() => {
    if (!scrollSpy) return

    const firstSection = sectionRefs.current.find(Boolean)
    if (!firstSection) return

    const scrollParent = getScrollableParent(firstSection)

    let frame = 0
    const handleScroll = () => {
      if (frame) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        updateActiveFromScroll()
      })
    }

    scrollParent.addEventListener('scroll', handleScroll, { passive: true })
    window.addEventListener('resize', handleScroll)
    handleScroll()

    return () => {
      if (frame) cancelAnimationFrame(frame)
      scrollParent.removeEventListener('scroll', handleScroll)
      window.removeEventListener('resize', handleScroll)
    }
  }, [scrollSpy, slugs, updateActiveFromScroll])

  useEffect(() => {
    if (!scrollSpy || activeTab === 0) return

    const tab = tabListRef.current?.querySelector<HTMLElement>(`#tab-${slugs[activeTab]}`)
    tab?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [activeTab, scrollSpy, slugs])

  useEffect(() => {
    if (!scrollSpy || initialSectionScrollRef.current) return

    initialSectionScrollRef.current = true
    if (activeTab === 0) return

    const frame = requestAnimationFrame(() => {
      scrollToSection(activeTab)
    })

    return () => cancelAnimationFrame(frame)
  }, [activeTab, scrollSpy, scrollToSection])

  const handleKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      if (!sidebarOnDesktop && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) return
      e.preventDefault()
      const navigable = tabs.flatMap((tab, index) => (tab.hideInNavigation ? [] : [index]))
      if (!navigable.length) return
      const current = navigable.indexOf(activeTab)
      let next = activeTab
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown')
        next = navigable[(current + 1) % navigable.length]
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
        next = navigable[(current - 1 + navigable.length) % navigable.length]
      if (e.key === 'Home') next = navigable[0]
      if (e.key === 'End') next = navigable[navigable.length - 1]
      changeActiveTab(next)
    }
  }

  return (
    <div
      data-bottom-navigation={bottomOnMobile || undefined}
      style={
        bottomOnMobile
          ? ({
              '--mobile-tab-count': tabs.filter((tab) => !tab.hideOnMobile && !tab.hideInNavigation)
                .length,
            } as React.CSSProperties)
          : undefined
      }
      className={`w-full min-w-0 max-w-full overflow-x-clip ${sb('@[1100px]/dashboard:flex @[1100px]/dashboard:items-start @[1100px]/dashboard:gap-2 @[1280px]/dashboard:gap-3 @[1100px]/dashboard:overflow-x-visible')}`}
    >
      <style>{`
        /* Pantallas muy angostas: barra inferior solo con iconos (texto queda para lectores) */
        @media (max-width: 359px) {
          [data-bottom-navigation] .bottom-tab-label > span {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
          }
        }
        ${
          bottomOnMobile
            ? `@media (width < 1100px) { ${bottomNavigationStyles} }
        @container dashboard (width < 1100px) { ${bottomNavigationStyles} }`
            : ''
        }
        .tabs-scrollbar-native-hidden {
          scrollbar-width: none !important;
        }

        .tabs-scrollbar-native-hidden::-webkit-scrollbar {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
      `}</style>
      {bottomOnMobile && trailingAction && (
        <div className="mb-2 flex justify-end @[1100px]/dashboard:hidden">{trailingAction}</div>
      )}
      {mobileGridLabel && (
        <MobileTabGrid
          label={mobileGridLabel}
          items={tabs}
          activeIndex={activeTab}
          onSelect={changeActiveTab}
        />
      )}
      <div
        ref={sidebarShellRef}
        className={`tabs-scrollbar-shell max-w-full overflow-x-hidden ${mobileGridLabel ? 'hidden sm:block' : ''} ${
          scrollSpy ? 'sticky top-0 z-20 bg-white/95 backdrop-blur' : ''
        } ${sb('@[1100px]/dashboard:sticky @[1100px]/dashboard:top-4 @[1100px]/dashboard:w-48 @[1280px]/dashboard:w-56 @[1100px]/dashboard:shrink-0 @[1100px]/dashboard:min-h-0 @[1100px]/dashboard:max-h-[var(--sidebar-available-height,calc(100dvh-2rem))] @[1100px]/dashboard:overflow-x-hidden @[1100px]/dashboard:flex @[1100px]/dashboard:flex-col @[1100px]/dashboard:overflow-y-hidden @[1100px]/dashboard:rounded-2xl @[1100px]/dashboard:border @[1100px]/dashboard:border-gray-200 @[1100px]/dashboard:bg-white @[1100px]/dashboard:p-1 @[1100px]/dashboard:shadow-sm')}`}
      >
        {sidebarHeader && (
          <div className="mb-2 hidden shrink-0 @[1100px]/dashboard:block">{sidebarHeader}</div>
        )}
        <div
          className={
            sidebarOnDesktop
              ? 'tabs-list-container contents @[1100px]/dashboard:block @[1100px]/dashboard:flex-1 @[1100px]/dashboard:min-h-0 @[1100px]/dashboard:overflow-y-auto @[1100px]/dashboard:overscroll-y-contain @[1100px]/dashboard:[scrollbar-width:thin]'
              : 'tabs-list-container contents'
          }
        >
          {sidebarScrollHeader && (
            <div className="mb-2 hidden @[1100px]/dashboard:block">{sidebarScrollHeader}</div>
          )}
          <div
            ref={tabListRef}
            role="tablist"
            aria-label="Secciones"
            className={
              compact
                ? 'flex rounded-xl bg-slate-100 p-1'
                : `flex gap-2 overflow-x-auto pb-1 pt-1 ${sidebarOnDesktop ? '@[1100px]/dashboard:flex-col @[1100px]/dashboard:gap-0.5 @[1100px]/dashboard:overflow-visible @[1100px]/dashboard:p-0' : '@[1100px]/dashboard:gap-1.5 @[1100px]/dashboard:py-0.5'} ${
                    hideScrollbar
                      ? '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
                      : 'tabs-scrollbar'
                  } tabs-scrollbar-native-hidden`
            }
            onKeyDown={handleKey}
          >
            {tabs.map((tab, index) => {
              if (tab.hideInNavigation) return null
              const isActive = index === activeTab
              const menu =
                (isActive ? subTabs : null) ??
                cachedSubTabs[index] ??
                (tab.sidebarItems ? ({ ...tab.sidebarItems, badges: [] } as SubTabsInfo) : null)
              const hasSubTabs = sidebarOnDesktop && menu && menu.slugs.length > 1
              const showSubTabs = hasSubTabs && !collapsedMenus.has(slugs[index])
              return (
                <React.Fragment key={slugs[index]}>
                  <button
                    role="tab"
                    data-hide-on-mobile={(bottomOnMobile && tab.hideOnMobile) || undefined}
                    data-compact-on-mobile={(bottomOnMobile && tab.compactOnMobile) || undefined}
                    style={
                      bottomOnMobile
                        ? ({
                            '--mobile-order': tab.mobileOrder ?? index * 10,
                          } as React.CSSProperties)
                        : undefined
                    }
                    aria-selected={isActive}
                    aria-controls={`tab-panel-${slugs[index]}`}
                    id={`tab-${slugs[index]}`}
                    aria-expanded={hasSubTabs ? showSubTabs : undefined}
                    onClick={() => {
                      if (hasSubTabs) {
                        setCollapsedMenus((previous) => {
                          const next = new Set(previous)
                          if (isActive && !next.has(slugs[index])) next.add(slugs[index])
                          else next.delete(slugs[index])
                          return next
                        })
                      }
                      changeActiveTab(index, scrollSpy)
                    }}
                    className={
                      compact
                        ? `flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-lg text-xs font-semibold focus-visible:outline-green-700 sm:text-sm ${isActive ? 'bg-white text-green-800 shadow-sm' : 'text-slate-600 hover:text-green-800'}`
                        : `group relative flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium outline-none transition-all cursor-pointer ${
                            isActive
                              ? 'bg-green-600 text-white border-green-600 shadow-sm'
                              : `bg-white/70 text-gray-600 border-gray-200 hover:bg-gray-100 hover:border-gray-300 hover:shadow-sm ${sb('@[1100px]/dashboard:border-transparent @[1100px]/dashboard:bg-transparent @[1100px]/dashboard:hover:shadow-none')}`
                          } ${sidebarOnDesktop ? '@[1100px]/dashboard:w-full @[1100px]/dashboard:rounded-xl @[1100px]/dashboard:justify-between @[1100px]/dashboard:px-3 @[1100px]/dashboard:py-0' : '@[1100px]/dashboard:min-h-8 @[1100px]/dashboard:gap-1.5 @[1100px]/dashboard:px-3 @[1100px]/dashboard:py-1 @[1100px]/dashboard:text-xs'} focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-1`
                    }
                  >
                    {bottomOnMobile && tab.mobileLabel ? (
                      <>
                        <span className="contents @[1100px]/dashboard:hidden">
                          <IconLabel
                            label={tab.mobileLabel}
                            className="bottom-tab-label whitespace-nowrap select-none leading-none"
                          />
                        </span>
                        <span className="hidden @[1100px]/dashboard:contents">
                          <IconLabel
                            label={tab.label}
                            className="whitespace-nowrap select-none leading-none"
                            iconClassName="h-[18px] w-[18px]"
                          />
                        </span>
                      </>
                    ) : (
                      <IconLabel
                        label={tab.label}
                        className={`whitespace-nowrap select-none leading-none ${bottomOnMobile ? 'bottom-tab-label' : ''}`}
                        iconClassName={sidebarOnDesktop ? 'h-[18px] w-[18px]' : 'h-4 w-4'}
                      />
                    )}
                    {typeof tab.badgeCount === 'number' && tab.badgeCount > 0 && (
                      <span
                        className={`${bottomOnMobile ? 'bottom-tab-badge' : ''} inline-flex items-center justify-center rounded-full px-2 h-5 min-w-5 text-[10px] font-semibold tracking-wide leading-none transition-colors ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-gray-200 text-gray-700 group-hover:bg-gray-300'
                        }`}
                      >
                        {tab.badgeCount}
                      </span>
                    )}
                    {isActive && !compact && (
                      <span
                        className={`${bottomOnMobile ? 'bottom-tab-ring' : ''} absolute inset-0 rounded-full ring-2 ring-green-500/40 pointer-events-none ${sb('@[1100px]/dashboard:hidden')}`}
                      />
                    )}
                  </button>
                  {showSubTabs && (
                    <div className="hidden @[1100px]/dashboard:flex flex-col gap-0 border-l-2 border-green-100 ml-3 pl-1 my-0.5">
                      {menu.labels.map((label, subIndex) => {
                        const isSubActive =
                          isActive && subIndex === (menu.activeIndex ?? activeSubTab)
                        const badge = menu.badges[subIndex]
                        return (
                          <button
                            key={menu.slugs[subIndex]}
                            type="button"
                            aria-current={isSubActive ? 'page' : undefined}
                            onClick={() => {
                              if (isActive && menu.onSelect) menu.onSelect(subIndex)
                              else {
                                if (menu.paramKey) setParam(menu.paramKey, menu.slugs[subIndex])
                                else setPendingSubSelection({ parent: index, index: subIndex })
                                changeActiveTab(index)
                              }
                            }}
                            className={`flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2 py-0 text-left text-sm transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-green-500 ${
                              isSubActive
                                ? 'bg-green-100 font-semibold text-green-950 ring-1 ring-inset ring-green-500'
                                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                            }`}
                          >
                            <IconLabel label={label} className="truncate" />
                            {typeof badge === 'number' && badge > 0 && (
                              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-gray-200 px-1.5 text-[10px] font-semibold text-gray-700">
                                {badge}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </React.Fragment>
              )
            })}
            {trailingAction && (
              <div
                className={`${bottomOnMobile ? 'hidden @[1100px]/dashboard:flex' : 'flex'} items-center ml-1 ${sb('@[1100px]/dashboard:ml-0 @[1100px]/dashboard:mt-1 @[1100px]/dashboard:border-t @[1100px]/dashboard:border-gray-100 @[1100px]/dashboard:px-2 @[1100px]/dashboard:pt-2')}`}
              >
                {trailingAction}
              </div>
            )}
          </div>
          {!hideScrollbar && scrollbar.visible && (
            <div
              className={`tabs-scrollbar-track ${sb('@[1100px]/dashboard:hidden')}`}
              aria-hidden="true"
              style={{
                width: '100%',
                height: '4px',
                marginTop: '2px',
                backgroundColor: 'rgb(226 232 240)',
                borderRadius: '9999px',
                overflow: 'hidden',
              }}
            >
              <div
                className="tabs-scrollbar-thumb"
                style={{
                  height: '100%',
                  width: `${scrollbar.thumbWidth}px`,
                  backgroundColor: 'rgb(100 116 139)',
                  borderRadius: '9999px',
                  transform: `translateX(${scrollbar.thumbOffset}px)`,
                }}
              />
            </div>
          )}
        </div>
      </div>
      <MobileSubmenuContext.Provider value={inMobileMenu || Boolean(mobileGridLabel)}>
        <SubTabsContext.Provider value={sidebarOnDesktop ? registerSubTabs : null}>
          <div className={`min-w-0 ${sb('@[1100px]/dashboard:flex-1')}`}>
            {tabs[activeTab]?.description && (
              <p className="mt-1 px-2 text-xs leading-4 text-gray-500">
                {tabs[activeTab].description}
              </p>
            )}
            {scrollSpy ? (
              <div className="space-y-8">
                {tabs.map((tab, index) => (
                  <section
                    key={slugs[index]}
                    ref={(element) => {
                      sectionRefs.current[index] = element
                    }}
                    id={`tab-panel-${slugs[index]}`}
                    role="tabpanel"
                    aria-labelledby={`tab-${slugs[index]}`}
                    className="scroll-mt-20"
                  >
                    {tab.content}
                  </section>
                ))}
              </div>
            ) : (
              <div
                id={`tab-panel-${slugs[activeTab]}`}
                role="tabpanel"
                aria-labelledby={`tab-${slugs[activeTab]}`}
              >
                {tabs[activeTab]?.content}
              </div>
            )}
          </div>
        </SubTabsContext.Provider>
      </MobileSubmenuContext.Provider>
    </div>
  )
}

/**
 * Expone sub-items (ej. filtros) en el menú lateral del Tabs padre con sidebarOnDesktop.
 * Sin Tabs padre con menú lateral no hace nada.
 */
export const useSidebarSubItems = ({
  labels,
  badges = [],
  activeIndex,
  onSelect,
}: {
  labels: string[]
  badges?: Array<number | undefined>
  activeIndex: number
  onSelect: (index: number) => void
}) => {
  const register = useContext(SubTabsContext)
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const labelsKey = labels.join(',')
  const badgesKey = badges.join(',')
  useEffect(() => {
    if (!register) return
    return register({
      slugs: labels,
      labels,
      badges,
      activeIndex,
      onSelect: (index) => onSelectRef.current(index),
    })
  }, [register, labelsKey, badgesKey, activeIndex])
}

export default Tabs
