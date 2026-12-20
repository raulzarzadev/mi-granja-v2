/**
 * Test para BreedingForm component
 *
 * BreedingForm usa react-hook-form + zod + custom form components +
 * useAnimalCRUD/useBreedingCRUD hooks. Tests verify rendering and basic UI.
 */

import { fireEvent, screen, waitFor } from '@testing-library/react'
import BreedingForm from '@/components/BreedingForm'
import { Animal } from '@/types/animals'
import { renderWithProviders } from '../test-utils'

const mockAnimals: Animal[] = [
  {
    id: 'male-1',
    farmerId: 'farmer-1',
    animalNumber: 'M001',
    type: 'oveja',
    stage: 'reproductor',
    gender: 'macho',
    computedStage: 'reproductor',
    createdAt: new Date('2023-01-01'),
    updatedAt: new Date('2023-01-01'),
  },
  {
    id: 'female-1',
    farmerId: 'farmer-1',
    animalNumber: 'H001',
    type: 'oveja',
    stage: 'reproductor',
    gender: 'hembra',
    createdAt: new Date('2023-01-01'),
    updatedAt: new Date('2023-01-01'),
  },
]

const defaultProps = {
  animals: mockAnimals,
  onSubmit: jest.fn(),
  onCancel: jest.fn(),
  isLoading: false,
}

describe('BreedingForm Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should render the form without crashing', () => {
    const { container } = renderWithProviders(<BreedingForm {...defaultProps} />)
    expect(container.querySelector('form')).toBeTruthy()
  })

  it('should render the male select field', () => {
    renderWithProviders(<BreedingForm {...defaultProps} />)
    // The SelectField renders a label "Macho"
    expect(screen.getByText('Macho')).toBeTruthy()
  })

  it('permite elegir las hembras primero y conservarlas al cambiar el macho', async () => {
    const animals = [
      ...mockAnimals,
      { ...mockAnimals[0], id: 'm2', animalNumber: 'M002', type: 'cabra' as const },
    ]
    renderWithProviders(<BreedingForm {...defaultProps} animals={animals} />)
    fireEvent.focus(screen.getByPlaceholderText(/Buscar hembra/))
    fireEvent.mouseDown(screen.getByText('H001'))
    expect(screen.getByText('Hembras seleccionadas (1)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Selecciona un macho' })).toBeDisabled()
    const male = screen.getByPlaceholderText(/Buscar macho/)
    fireEvent.focus(male)
    expect(screen.queryByText('M002')).not.toBeInTheDocument()
    fireEvent.mouseDown(screen.getByText('M001'))
    fireEvent.click(screen.getAllByTitle('Quitar')[0])
    expect(screen.getByText('Hembras seleccionadas (1)')).toBeInTheDocument()
    fireEvent.focus(screen.getByPlaceholderText(/Buscar macho/))
    fireEvent.mouseDown(screen.getByText('M001'))
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Empadre' }))
    await waitFor(() =>
      expect(defaultProps.onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          maleId: 'male-1',
          femaleBreedingInfo: [expect.objectContaining({ femaleId: 'female-1' })],
        }),
      ),
    )
  })

  it('should render cancel button', () => {
    renderWithProviders(<BreedingForm {...defaultProps} />)
    const cancelButton = screen.getByRole('button', { name: /cancelar/i })
    expect(cancelButton).toBeTruthy()
  })

  it('should render ID de Empadre field', () => {
    renderWithProviders(<BreedingForm {...defaultProps} />)
    expect(screen.getByText('ID de Empadre')).toBeTruthy()
  })

  it('should render Fecha de Empadre field', () => {
    renderWithProviders(<BreedingForm {...defaultProps} />)
    expect(screen.getByText('Fecha de Empadre')).toBeTruthy()
  })

  it('should render male section label', () => {
    renderWithProviders(<BreedingForm {...defaultProps} />)
    expect(screen.getByText('Macho')).toBeTruthy()
  })
})
