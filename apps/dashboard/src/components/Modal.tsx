'use client'

import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { useFixedViewport } from '@/hooks/useFixedViewport'
import ButtonClose from './buttons/ButtonClose'
import { Icon, IconName } from './Icon/icon'

export interface ModalProps {
  /** Si el modal está abierto o cerrado */
  isOpen: boolean
  /** Función para cerrar el modal */
  onClose: () => void
  /** Título del modal */
  title?: React.ReactNode
  /** Contenido del modal */
  children: React.ReactNode
  /** Acciones persistentes fuera del contenido scrolleable */
  footer?: React.ReactNode
  mobileSheet?: boolean
  /** Tamaño del modal */
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full'
  /** Si se puede cerrar haciendo click fuera */
  closeOnOverlayClick?: boolean
  /** Si se puede cerrar con la tecla Escape */
  closeOnEscape?: boolean
  /** Si mostrar el botón X para cerrar */
  showCloseButton?: boolean
  /** Clase CSS adicional para el contenido */
  className?: string
  /** Icono opcional junto al título */
  icon?: IconName
  /** Clase CSS adicional para el icono */
  iconClassName?: string
  /** Clase CSS adicional para el contenido scrolleable */
  contentClassName?: string
}

const sizeClasses = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-xl lg:max-w-4xl xl:max-w-5xl',
  full: 'sm:max-w-[95vw] lg:max-w-4xl xl:max-w-5xl',
}

const FooterTarget = React.createContext<HTMLDivElement | null>(null)

/** Mantiene el estado de los botones en el formulario también cuando se usa fuera del modal. */
export function ModalActions({ children }: { children: React.ReactNode }) {
  const target = React.useContext(FooterTarget)
  return target ? createPortal(children, target) : children
}

const openModalStack: string[] = []
let bodyOverflowBeforeModal = ''

function animateSheet(panel: HTMLElement, closing = false) {
  if (
    !panel.animate ||
    !window.matchMedia('(width < 40rem) and (prefers-reduced-motion: no-preference)').matches
  )
    return
  return panel.animate(
    closing
      ? [{ transform: getComputedStyle(panel).transform }, { transform: 'translateY(100%)' }]
      : [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }],
    {
      duration: closing ? 150 : 300,
      fill: closing ? 'forwards' : 'none',
      easing: closing ? 'ease-in' : 'cubic-bezier(0.16,1,0.3,1)',
    },
  )
}

function revealField(body: HTMLElement | null) {
  const field = document.activeElement
  if (
    !body ||
    !field?.matches('input, textarea, [contenteditable="true"]') ||
    !body.contains(field)
  )
    return
  const bounds = body.getBoundingClientRect()
  const rect = field.getBoundingClientRect()
  if (rect.bottom > bounds.bottom - 16) body.scrollTop += rect.bottom - bounds.bottom + 16
  else if (rect.top < bounds.top + 16) body.scrollTop += rect.top - bounds.top - 16
}

/**
 * Componente Modal reutilizable
 * Proporciona una ventana modal con backdrop, animaciones y accesibilidad
 */
export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  mobileSheet = true,
  size = 'md',
  closeOnOverlayClick = true,
  closeOnEscape = true,
  showCloseButton = true,
  className = '',
  icon,
  iconClassName,
  contentClassName,
}) => {
  const viewportStyle = useFixedViewport(isOpen)
  const [footerTarget, setFooterTarget] = useState<HTMLDivElement | null>(null)
  const [layer, setLayer] = useState(50)
  const modalId = useId()
  const titleId = `${modalId}-title`

  const panel = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const dragStart = useRef<number | null>(null)
  const dragged = useRef(false)
  const closing = useRef<Animation | null>(null)
  const close = useRef(onClose)
  useLayoutEffect(() => {
    close.current = onClose
  }, [onClose])

  useLayoutEffect(() => {
    const element = panel.current
    if (!isOpen || !element) return
    const previous = document.activeElement
    if (!openModalStack.length) {
      bodyOverflowBeforeModal = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    }
    openModalStack.push(modalId)
    setLayer(50 + openModalStack.length * 2)
    if (!element.contains(previous)) element.focus({ preventScroll: true })
    const opening = mobileSheet && animateSheet(element)
    return () => {
      if (opening) opening.cancel()
      closing.current?.cancel()
      closing.current = null
      dragStart.current = null
      const index = openModalStack.lastIndexOf(modalId)
      if (index >= 0) openModalStack.splice(index, 1)
      if (!openModalStack.length) document.body.style.overflow = bodyOverflowBeforeModal
      if (
        index === openModalStack.length &&
        previous instanceof HTMLElement &&
        previous.isConnected
      ) {
        previous.focus({ preventScroll: true })
      }
    }
  }, [isOpen, modalId, mobileSheet])

  useLayoutEffect(() => {
    if (isOpen) revealField(body.current)
  }, [isOpen, viewportStyle])

  const requestClose = () => {
    if (closing.current || openModalStack.at(-1) !== modalId) return
    const animation = mobileSheet && panel.current && animateSheet(panel.current, true)
    if (!animation) return close.current()
    closing.current = animation
    animation.onfinish = () => {
      if (closing.current !== animation) return
      // Conservar el último cuadro hasta el desmontaje, incluso con listas pesadas.
      flushSync(() => close.current())
      // Si el formulario impide el cierre, volver a mostrarlo.
      if (closing.current === animation) {
        closing.current = null
        panel.current?.style.removeProperty('transform')
        animation.cancel()
      }
    }
  }

  useEffect(() => {
    if (!isOpen) return
    const handleKey = (event: KeyboardEvent) => {
      const element = panel.current
      if (!element || event.defaultPrevented || openModalStack.at(-1) !== modalId) return
      if (event.key === 'Escape' && closeOnEscape) requestClose()
      if (event.key !== 'Tab') return
      const controls = Array.from(
        element.querySelectorAll<HTMLElement>(
          'button, input, textarea, select, a[href], [tabindex]',
        ),
      ).filter(
        (node) => node.tabIndex >= 0 && !node.matches(':disabled') && node.getClientRects().length,
      )
      const first = controls[0]
      const last = controls.at(-1)
      const active = document.activeElement
      if (
        !first ||
        active === element ||
        !element.contains(active) ||
        active === (event.shiftKey ? first : last)
      ) {
        event.preventDefault()
        ;((event.shiftKey ? last : first) ?? element).focus()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [isOpen, closeOnEscape, modalId, mobileSheet])

  if (!isOpen || typeof document === 'undefined') return null

  return createPortal(
    <div
      className={`fixed flex justify-center overflow-hidden bg-[rgba(10,37,64,0.35)] backdrop-blur-[2px] sm:items-center sm:p-4 ${mobileSheet ? 'items-end pt-[max(8px,env(safe-area-inset-top))]' : 'items-center'}`}
      onClick={(e) => {
        if (closeOnOverlayClick && e.target === e.currentTarget) requestClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title ? undefined : 'Modal'}
      aria-labelledby={title ? titleId : undefined}
      style={{
        ...viewportStyle,
        zIndex: layer,
        top: 'var(--fixed-top-inset, 0px)',
        left: 'var(--fixed-left-inset, 0px)',
        width: 'var(--fixed-visible-width, 100%)',
        height: 'var(--fixed-visible-height, 100dvh)',
      }}
    >
      <div
        ref={panel}
        tabIndex={-1}
        className={`flex min-h-0 max-h-full w-full min-w-0 flex-col overflow-hidden bg-white shadow-[0_-20px_60px_-30px_rgba(10,37,64,0.5)] outline-none sm:rounded-[26px] sm:pb-[calc(20px+env(safe-area-inset-bottom))] sm:pt-4 ${mobileSheet ? 'rounded-t-[26px] pb-[calc(12px+env(safe-area-inset-bottom))]' : 'h-full sm:h-auto'} ${sizeClasses[size]} ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`relative shrink-0 ${mobileSheet && showCloseButton ? 'max-sm:pt-11' : ''}`}
        >
          {mobileSheet && showCloseButton && (
            <button
              type="button"
              aria-label="Cerrar modal"
              className="absolute inset-0 flex h-full w-full touch-none cursor-pointer items-start justify-center pt-5 select-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-700 sm:hidden"
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return
                dragged.current = false
                dragStart.current = e.clientY
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={(e) => {
                if (dragStart.current === null || !panel.current || !e.isPrimary) return
                panel.current.style.transform = `translateY(${Math.max(0, e.clientY - dragStart.current)}px)`
              }}
              onPointerUp={(e) => {
                if (dragStart.current === null || !e.isPrimary) return
                const distance = e.clientY - dragStart.current
                dragged.current = Math.abs(distance) > 6
                if (distance > 90) requestClose()
              }}
              onLostPointerCapture={() => {
                dragStart.current = null
                if (!closing.current) panel.current?.style.removeProperty('transform')
              }}
              onClick={(e) => {
                if (!e.detail || !dragged.current) requestClose()
              }}
            >
              <span className="h-1 w-10 rounded-full bg-slate-300" />
            </button>
          )}
          {(title || showCloseButton) && (
            <div
              className={`flex shrink-0 items-center justify-between gap-2 px-4 sm:px-5 ${!showCloseButton ? 'pt-4 sm:pt-0' : ''}`}
            >
              {icon && <Icon icon={icon} className={iconClassName} />}
              {title && (
                <h2
                  id={titleId}
                  className="min-w-0 flex-1 text-xl font-bold leading-tight text-slate-900 [overflow-wrap:anywhere]"
                >
                  {title}
                </h2>
              )}
              {showCloseButton && (
                <ButtonClose
                  onClick={requestClose}
                  title="cerrar modal"
                  className={`h-11 w-11 shrink-0 justify-center rounded-full text-gray-800 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-green-700 ${mobileSheet ? 'max-sm:hidden!' : ''}`}
                />
              )}
            </div>
          )}
        </div>
        <div
          ref={body}
          onFocus={() => revealField(body.current)}
          className={`min-h-0 min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 ${contentClassName || ''}`}
        >
          <FooterTarget.Provider value={footer ? null : footerTarget}>
            {children}
          </FooterTarget.Provider>
        </div>
        <div
          ref={setFooterTarget}
          className="shrink-0 border-t border-gray-200 px-4 pt-3 empty:hidden sm:px-5"
        >
          <FooterTarget.Provider value={null}>{footer}</FooterTarget.Provider>
        </div>
      </div>
    </div>,
    document.body,
  )
}
