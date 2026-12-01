'use client'

import Link from 'next/link'
import React, { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import BrandLogo from '@/components/BrandLogo'
import HelpMenu from '@/components/HelpMenu'
import { EmojiIcon } from '@/components/Icon/emoji-icons'
import { RootState } from '@/features/store'
import { useAuth } from '@/hooks/useAuth'
import { isUserAdmin } from '@/lib/userUtils'
import { PlanMenuSection } from './billing/PlanMenuSection'
import FarmSwitcherBar from './FarmSwitcherBar'
import { Modal } from './Modal'
import NotificationsBell from './NotificationsBell'
import ModalOnboarding from './onboarding/ModalOnboarding'
import UserImpersonationSelector from './UserImpersonationSelector'

/**
 * Componente de navegación principal
 * Muestra el logo, nombre de la granja y opciones de usuario
 * Diseñado con enfoque mobile-first
 */
const Navbar: React.FC = () => {
  const { user, isLoading, impersonatingUser, originalUser } = useSelector(
    (state: RootState) => state.auth,
  )
  const { logout, stopImpersonation } = useAuth()
  const [showUserSelector, setShowUserSelector] = useState(false)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  // Cerrar menú al hacer click fuera
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogout = async () => {
    try {
      await logout()
    } catch (error) {
      console.error('Error al cerrar sesión:', error)
    }
  }
  // Skeleton mientras user === undefined (estado inicial de carga)
  if (user === undefined || isLoading) {
    return (
      <nav className="bg-green-600 text-white shadow-lg animate-pulse">
        <div className="max-w-7xl mx-auto px-4 @[640px]/navbar:px-6 @[1100px]/navbar:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <div className="flex-shrink-0">
                <div className="h-10 w-10 rounded-full bg-green-500" />
              </div>
              <div className="h-4 w-24 bg-green-500 rounded" />
              <div className="h-4 w-14 bg-green-500 rounded" />
            </div>
            <div className="flex items-center space-x-4">
              <div className="h-6 w-20 bg-green-500 rounded" />
              <div className="h-9 w-9 rounded-full bg-green-500" />
            </div>
          </div>
        </div>
      </nav>
    )
  }

  return (
    <nav className="bg-gradient-to-r from-green-700 via-green-600 to-green-700 text-white shadow-lg relative z-50 @container/navbar">
      <div className="mx-auto w-full min-w-0 max-w-7xl px-2 @[360px]/navbar:px-4 @[640px]/navbar:px-6 @[1100px]/navbar:px-8">
        <div className="grid min-h-16 min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-1 py-2 @[1100px]/navbar:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          {/* Logo */}
          <div className="col-start-1 row-start-1 flex min-w-0 items-center justify-self-start @[1100px]/navbar:col-start-2 @[1100px]/navbar:justify-self-center">
            <div className="flex-shrink-0">
              <Link href="/" aria-label="Inicio">
                <BrandLogo variant="blanco" height={70} width={70} />
              </Link>
            </div>
          </div>

          {/* Lado derecho */}
          <div
            className="col-start-2 row-start-1 flex min-w-0 flex-wrap items-center justify-end gap-1 @[360px]/navbar:gap-2 @[640px]/navbar:gap-3 @[1100px]/navbar:col-start-3 @[1100px]/navbar:justify-end"
            ref={menuRef}
          >
            {/* Impersonación (mobile) */}
            {impersonatingUser && originalUser && (
              <div className="flex items-center gap-1 bg-yellow-500 text-black px-2 py-1 rounded text-[10px] font-medium">
                <span>
                  <EmojiIcon emoji="🎭" /> {impersonatingUser.farmName || impersonatingUser.email}
                </span>
                <button
                  onClick={stopImpersonation}
                  className="ml-1 text-[10px] font-bold hover:text-red-700"
                  aria-label="Volver a mi cuenta"
                >
                  <EmojiIcon emoji="✕" />
                </button>
              </div>
            )}

            {/* Si no hay usuario (null) mostrar botón de login */}
            {user === null && (
              <Link
                href="/auth"
                className="bg-white/10 hover:bg-white/20 backdrop-blur px-4 py-2 rounded-md text-sm font-medium transition-colors border border-white/20"
              >
                Iniciar sesión
              </Link>
            )}

            {/* Botón abrir modal impersonación (solo admins, fuera del menú para rápido acceso) */}
            {user && isUserAdmin(user) && !impersonatingUser && (
              <button
                onClick={() => setShowUserSelector(true)}
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-md border border-white/20 bg-white/10 px-2 py-1.5 text-xs font-medium transition-colors hover:bg-white/20 @[360px]/navbar:px-3"
                aria-label="Suplantar usuario"
              >
                <span aria-hidden="true">
                  <EmojiIcon emoji="🎭" />
                </span>
                <span className="hidden @[360px]/navbar:inline">Suplantar</span>
              </button>
            )}

            {/* Si hay usuario mostrar avatar y menú */}
            {user && (
              <div
                className="flex min-w-0 items-center gap-1 @[360px]/navbar:gap-2 @[640px]/navbar:gap-3"
                ref={menuRef}
              >
                <HelpMenu onShowGuide={() => setShowOnboarding(true)} />
                <NotificationsBell />

                <div className="relative">
                  <button
                    onClick={() => setMenuOpen((p) => !p)}
                    className="flex items-center gap-2 bg-white/10 hover:bg-white/20 px-2 py-1 rounded-full transition-colors border border-white/20"
                    aria-haspopup="true"
                    aria-expanded={menuOpen}
                  >
                    {/* Avatar */}
                    <div className="h-9 w-9 rounded-full bg-gradient-to-br from-green-300 to-green-500 flex items-center justify-center text-green-900 font-semibold shadow-inner">
                      {user.farmName?.charAt(0)?.toUpperCase() ||
                        user.email?.charAt(0)?.toUpperCase() ||
                        'U'}
                    </div>
                    <div className="hidden @[640px]/navbar:flex flex-col items-start leading-tight text-left">
                      <span className="text-xs opacity-70">
                        {isUserAdmin(user) ? 'Admin' : 'Usuario'}
                      </span>
                      <span className="text-[11px] font-medium truncate max-w-[110px]">
                        {user.email}
                      </span>
                    </div>
                    <svg
                      className={`h-4 w-4 transition-transform ${menuOpen ? 'rotate-180' : ''}`}
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        fillRule="evenodd"
                        d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.25a.75.75 0 01-1.06 0L5.25 8.29a.75.75 0 01-.02-1.08z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </button>
                  {menuOpen && (
                    <div
                      className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-1rem)] origin-top-right divide-y divide-gray-100 rounded-xl bg-white shadow-lg ring-1 ring-black/5 focus:outline-none"
                      role="menu"
                    >
                      <div className="px-4 py-4 text-sm">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p
                              className="truncate text-base font-semibold text-gray-900"
                              title={user.name || 'Mi cuenta'}
                            >
                              {user.name || user.email?.split('@')[0] || 'Mi cuenta'}
                            </p>
                            <p className="mt-0.5 break-all text-sm text-gray-600">{user.email}</p>
                          </div>
                          <Link
                            href="/?dashboard-main=perfil"
                            role="menuitem"
                            onClick={() => setMenuOpen(false)}
                            className="-my-2 flex min-h-11 shrink-0 items-center rounded px-1 text-sm font-semibold text-green-800 underline underline-offset-4 hover:text-green-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700"
                          >
                            Ver perfil
                          </Link>
                        </div>
                        {impersonatingUser && originalUser && (
                          <p className="mt-1 text-xs font-medium text-yellow-700 bg-yellow-100 rounded px-1 py-0.5">
                            <EmojiIcon emoji="🎭" /> Impersonando
                          </p>
                        )}
                      </div>
                      <PlanMenuSection onNavigate={() => setMenuOpen(false)} />
                      <div className="py-1" role="none">
                        <Link
                          href="/"
                          className="block px-4 py-2 text-sm text-gray-700 hover:bg-green-50 hover:text-green-700"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                        >
                          <EmojiIcon emoji="🏠" /> Dashboard
                        </Link>
                        {isUserAdmin(user) && (
                          <>
                            <Link
                              href="/admin"
                              className="block px-4 py-2 text-sm text-gray-700 hover:bg-green-50 hover:text-green-700"
                              role="menuitem"
                              onClick={() => setMenuOpen(false)}
                            >
                              <EmojiIcon emoji="👑" /> Admin Panel
                            </Link>
                            <Link
                              href="/ui-showcase"
                              className="block px-4 py-2 text-sm text-gray-700 hover:bg-green-50 hover:text-green-700"
                              role="menuitem"
                              onClick={() => setMenuOpen(false)}
                            >
                              <EmojiIcon emoji="🎨" /> UI Showcase
                            </Link>
                          </>
                        )}
                        {impersonatingUser && originalUser && (
                          <button
                            onClick={() => {
                              stopImpersonation()
                              setMenuOpen(false)
                            }}
                            className="w-full text-left px-4 py-2 text-sm text-yellow-800 hover:bg-yellow-50"
                            role="menuitem"
                          >
                            <EmojiIcon emoji="✕" /> Salir de impersonación
                          </button>
                        )}
                      </div>
                      <div className="py-1" role="none">
                        <button
                          onClick={() => {
                            handleLogout()
                            setMenuOpen(false)
                          }}
                          className="w-full text-left px-4 py-2 text-sm text-red-700 hover:bg-red-50"
                          role="menuitem"
                        >
                          <EmojiIcon emoji="🚪" /> Cerrar sesión
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          {user && (
            <div className="col-span-2 row-start-2 w-full min-w-0 max-w-sm justify-self-start @[1100px]/navbar:col-span-1 @[1100px]/navbar:col-start-1 @[1100px]/navbar:row-start-1">
              <FarmSwitcherBar inNavbar />
            </div>
          )}
        </div>

        {/* Modal Impersonación */}
        <Modal
          isOpen={showUserSelector}
          onClose={() => setShowUserSelector(false)}
          title="Seleccionar usuario para suplantar"
          size="md"
        >
          <UserImpersonationSelector onClose={() => setShowUserSelector(false)} />
        </Modal>

        <ModalOnboarding
          isOpen={showOnboarding}
          onClose={() => setShowOnboarding(false)}
          source="navbar"
        />
      </div>
    </nav>
  )
}

export default Navbar
