import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import AnimalFormActions from '@/components/AnimalFormActions'
import { Modal } from '@/components/Modal'

describe('Modal', () => {
  it('mantiene la hoja fuera de pantalla al terminar los 150 ms del cierre', () => {
    const media = window.matchMedia
    const animate = HTMLElement.prototype.animate
    const exit = { cancel: jest.fn(), onfinish: null as null | (() => void) }
    const animations = jest.fn().mockReturnValueOnce({ cancel: jest.fn() }).mockReturnValue(exit)
    window.matchMedia = jest.fn().mockReturnValue({ matches: true })
    HTMLElement.prototype.animate = animations
    try {
      function Sheet() {
        const [open, setOpen] = useState(true)
        return (
          <Modal isOpen={open} onClose={() => setOpen(false)} title="Hoja">
            Contenido
          </Modal>
        )
      }
      render(<Sheet />)
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(animations).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({ duration: 150, fill: 'forwards' }),
      )
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      act(() => exit.onfinish?.())
      expect(screen.queryByRole('dialog')).toBeNull()
    } finally {
      window.matchMedia = media
      HTMLElement.prototype.animate = animate
    }
  })

  it('uses a body portal so nested dialogs are not clipped by their parent', () => {
    render(
      <div data-testid="transformed-parent" style={{ transform: 'scale(.95)', overflow: 'hidden' }}>
        <Modal isOpen onClose={jest.fn()} title="Modal secundario">
          Contenido completo
        </Modal>
      </div>,
    )

    const dialog = screen.getByRole('dialog', { name: 'Modal secundario' })
    expect(screen.getByTestId('transformed-parent')).not.toContainElement(dialog)
    expect(dialog.parentElement).toBe(document.body)
  })

  it('only closes the topmost dialog with Escape', () => {
    const closeParent = jest.fn()
    const closeChild = jest.fn()

    render(
      <>
        <Modal isOpen onClose={closeParent} title="Padre">
          Contenido padre
        </Modal>
        <Modal isOpen onClose={closeChild} title="Hijo">
          Contenido hijo
        </Modal>
      </>,
    )

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(closeChild).toHaveBeenCalledTimes(1)
    expect(closeParent).not.toHaveBeenCalled()
  })

  it('mantiene el padre al cerrar un diálogo que aparece antes en el DOM', () => {
    function Stack() {
      const [confirming, setConfirming] = useState(false)
      return (
        <>
          <Modal
            isOpen={confirming}
            title="Confirmar gestación"
            onClose={() => setConfirming(false)}
          >
            Confirmación
          </Modal>
          <Modal isOpen title="Empadre" onClose={jest.fn()}>
            <button onClick={() => setConfirming(true)}>Confirmar</button>
          </Modal>
        </>
      )
    }
    render(<Stack />)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))
    const child = screen.getByRole('dialog', { name: 'Confirmar gestación' })
    const parent = screen.getByRole('dialog', { name: 'Empadre' })
    expect(Number(child.style.zIndex)).toBeGreaterThan(Number(parent.style.zIndex))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Confirmar gestación' })).not.toBeInTheDocument()
    expect(parent).toBeInTheDocument()
  })

  it('keeps body scrolling locked while a parent dialog remains open', () => {
    const { rerender, unmount } = render(
      <>
        <Modal key="parent" isOpen onClose={jest.fn()} title="Padre">
          Contenido padre
        </Modal>
        <Modal key="child" isOpen onClose={jest.fn()} title="Hijo">
          Contenido hijo
        </Modal>
      </>,
    )

    expect(document.body.style.overflow).toBe('hidden')

    rerender(
      <Modal key="parent" isOpen onClose={jest.fn()} title="Padre">
        Contenido padre
      </Modal>,
    )

    expect(document.body.style.overflow).toBe('hidden')
    unmount()
    expect(document.body.style.overflow).toBe('')
  })

  it('abre como hoja, mantiene las acciones fuera del scroll y devuelve el foco al cerrar', () => {
    function Example() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>Abrir</button>
          <Modal
            isOpen={open}
            onClose={() => setOpen(false)}
            title="Alta"
            footer={<button>Guardar</button>}
          >
            <input aria-label="Número" />
          </Modal>
        </>
      )
    }
    render(<Example />)
    const trigger = screen.getByText('Abrir')
    trigger.focus()
    fireEvent.click(trigger)
    const field = screen.getByLabelText('Número')
    expect(field.parentElement).toHaveClass('overflow-y-auto')
    expect(field.parentElement).not.toContainElement(screen.getByText('Guardar'))
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement)
    fireEvent.click(screen.getByLabelText('Cerrar modal'))
    expect(trigger).toHaveFocus()
  })

  it('solo permite cerrar desde el fondo cuando está habilitado', () => {
    const close = jest.fn()
    const { rerender } = render(
      <Modal isOpen onClose={close} closeOnOverlayClick={false}>
        Contenido
      </Modal>,
    )
    fireEvent.click(screen.getByRole('dialog'))
    expect(close).not.toHaveBeenCalled()
    rerender(
      <Modal isOpen onClose={close}>
        Contenido
      </Modal>,
    )
    fireEvent.click(screen.getByText('Contenido'))
    expect(close).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('dialog'))
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('envía el formulario desde el pie y no duplica las acciones al cambiar de pestaña', () => {
    const submit = jest.fn()
    function Example({ birth }: { birth: boolean }) {
      return (
        <Modal
          isOpen
          onClose={jest.fn()}
          footer={
            birth ? (
              <AnimalFormActions formId="birth" label="Registrar crías" onCancel={jest.fn()} />
            ) : null
          }
        >
          <form
            hidden={birth}
            id="animal"
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <AnimalFormActions formId="animal" label="Registrar animal" onCancel={jest.fn()} />
          </form>
        </Modal>
      )
    }
    const { rerender } = render(<Example birth={false} />)
    const save = screen.getByText('Registrar animal')
    expect(save.closest('form')).toBeNull()
    fireEvent.click(save)
    expect(submit).toHaveBeenCalledTimes(1)
    rerender(<Example birth />)
    expect(screen.getByText('Registrar animal')).not.toBeVisible()
    expect(screen.getByText('Registrar crías')).toBeVisible()
  })
})
