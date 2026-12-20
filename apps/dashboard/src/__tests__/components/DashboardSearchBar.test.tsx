import { act, fireEvent, render, screen } from '@testing-library/react'
import DashboardSearchBar from '@/components/Dashboard/DashboardSearchBar'

it.each([
  false,
  true,
])('ajusta la búsqueda y recupera la navegación sin perder el foco (ventana reducida: %s)', (resizeWindow) => {
  const original = window.visualViewport
  const height = window.innerHeight
  const viewport = Object.assign(new EventTarget(), {
    height,
    offsetTop: 0,
    offsetLeft: 0,
    width: window.innerWidth,
  })
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport })
  try {
    render(
      <DashboardSearchBar label="Buscar" placeholder="Buscar" value="G" onChange={jest.fn()}>
        <button type="button">Filtros</button>
      </DashboardSearchBar>,
    )
    const input = screen.getByRole('searchbox')
    expect(input).toHaveAttribute('autocomplete', 'off')
    expect(input).toHaveAttribute('inputmode', 'search')
    expect(input).toHaveAttribute('autocorrect', 'off')
    expect(input).toHaveAttribute('autocapitalize', 'none')
    expect(input).toHaveAttribute('spellcheck', 'false')
    const bar = input.closest<HTMLElement>('[data-dashboard-search]')!
    act(() => input.focus())
    expect(bar).not.toHaveAttribute('data-keyboard-open')
    act(() => {
      viewport.height = 380
      viewport.offsetTop = resizeWindow ? 0 : 40
      if (resizeWindow) window.innerHeight = 380
      viewport.dispatchEvent(new Event('resize'))
    })
    expect(bar).toHaveAttribute('data-keyboard-open', 'true')
    expect(bar.style.getPropertyValue('--fixed-bottom-edge')).toBe(resizeWindow ? '380px' : '420px')
    act(() => {
      window.innerHeight = height
      viewport.height = height
      viewport.offsetTop = 0
      viewport.dispatchEvent(new Event('resize'))
    })
    expect(input).toHaveFocus()
    expect(bar).not.toHaveAttribute('data-keyboard-open')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(input).toHaveValue('G')
  } finally {
    window.innerHeight = height
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: original })
  }
})
