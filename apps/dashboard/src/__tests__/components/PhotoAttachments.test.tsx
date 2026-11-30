import { validatePhotoUrls } from '@mi-granja/shared/lib/photos'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import PhotoAttachments from '@/components/PhotoAttachments'
import { compressAnimalPhoto, uploadFarmPhoto } from '@/lib/animal-photo'

const busy = jest.fn()
const confirm = jest.fn().mockResolvedValue(true)
jest.mock('@/components/AppFeedbackProvider', () => ({
  useAppFeedback: () => ({ confirmAction: confirm }),
}))
jest.mock('@/lib/animal-photo', () => ({
  compressAnimalPhoto: jest.fn(),
  uploadFarmPhoto: jest.fn(),
}))
jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ unoptimized: _u, ...props }: any) => <img {...props} />,
}))
function Editor() {
  const [urls, setUrls] = useState(['https://photos/old.jpg'])
  return <PhotoAttachments value={urls} onChange={setUrls} onBusyChange={busy} />
}
beforeEach(() => jest.clearAllMocks())
it('comprime antes de subir, conserva las fotos anteriores y solo quita con confirmación', async () => {
  const source = new File(['original'], 'phone.heic')
  const compressed = new File(['small'], 'phone.webp', { type: 'image/webp' })
  jest.mocked(compressAnimalPhoto).mockResolvedValueOnce(compressed)
  jest.mocked(uploadFarmPhoto).mockResolvedValueOnce('https://photos/new.webp')
  render(<Editor />)
  fireEvent.change(screen.getByLabelText('Fotos (opcional)'), { target: { files: [source] } })
  await waitFor(() => expect(screen.getAllByAltText(/Foto \d/)).toHaveLength(2))
  expect(uploadFarmPhoto).toHaveBeenCalledWith(compressed)
  expect(busy).toHaveBeenCalledWith(true)
  expect(busy).toHaveBeenLastCalledWith(false)
  fireEvent.click(screen.getByRole('button', { name: 'Quitar foto 1' }))
  await waitFor(() => expect(screen.getAllByAltText(/Foto \d/)).toHaveLength(1))
  expect(confirm).toHaveBeenCalled()
  expect(screen.getByRole('link', { name: 'Abrir foto 1' })).toHaveAttribute(
    'href',
    'https://photos/new.webp',
  )
})
it('un fallo de subida conserva las fotos guardadas y muestra error recuperable', async () => {
  jest.mocked(compressAnimalPhoto).mockRejectedValueOnce(new Error('Invalid image'))
  render(<Editor />)
  fireEvent.change(screen.getByLabelText('Fotos (opcional)'), {
    target: { files: [new File(['bad'], 'bad.jpg')] },
  })
  expect(await screen.findByRole('alert')).toHaveTextContent('vuelve a seleccionarla')
  expect(screen.getAllByAltText(/Foto \d/)).toHaveLength(1)
  expect(busy).toHaveBeenLastCalledWith(false)
})
it('rechaza galerías excesivas y enlaces ejecutables o locales fuera del emulador', () => {
  expect(validatePhotoUrls(Array(13).fill('https://photos/photo.jpg'))).toMatch(/12/)
  expect(validatePhotoUrls(['javascript:alert(1)'])).toMatch(/enlace/)
  expect(validatePhotoUrls(['http://external/photo.jpg'])).toMatch(/enlace/)
  expect(validatePhotoUrls(['http://127.0.0.1:9399/photo.jpg'])).toBeNull()
})
