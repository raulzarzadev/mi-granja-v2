'use client'

import { type CSSProperties, useEffect, useState } from 'react'

// Mobile browsers can keep a layout viewport larger than the visible area.
// Anchor navigation and floating actions to the visible viewport instead.
export function useViewportBounds(enabled = true) {
  const [bounds, setBounds] = useState<{
    top: number
    left: number
    height: number
    width: number
  } | null>(null)
  useEffect(() => {
    if (!enabled) return
    const viewport = window.visualViewport
    const update = () => {
      setBounds({
        top: viewport?.offsetTop ?? 0,
        left: viewport?.offsetLeft ?? 0,
        height: viewport?.height ?? window.innerHeight,
        width: viewport?.width ?? window.innerWidth,
      })
    }
    update()
    window.addEventListener('resize', update)
    viewport?.addEventListener('resize', update)
    viewport?.addEventListener('scroll', update)
    return () => {
      window.removeEventListener('resize', update)
      viewport?.removeEventListener('resize', update)
      viewport?.removeEventListener('scroll', update)
    }
  }, [enabled])
  return bounds
}

export function useFixedViewport(enabled = true): CSSProperties {
  const bounds = useViewportBounds(enabled)
  if (!bounds) return {}
  return {
    '--fixed-top-inset': `${bounds.top}px`,
    '--fixed-visible-height': `${bounds.height}px`,
    '--fixed-bottom-edge': `${bounds.top + bounds.height}px`,
    '--fixed-left-inset': `${bounds.left}px`,
    '--fixed-visible-width': `${bounds.width}px`,
  } as CSSProperties
}
