export const MAX_RECORD_PHOTOS = 12
export function validatePhotoUrls(value: unknown): string | null {
  if (value === undefined) return null
  if (!Array.isArray(value) || value.length > MAX_RECORD_PHOTOS)
    return 'Puedes guardar hasta 12 fotos.'
  for (const raw of value) {
    if (typeof raw !== 'string' || raw.length > 4096) return 'Una foto no tiene un enlace válido.'
    try {
      const url = new URL(raw)
      if (
        url.protocol !== 'https:' &&
        !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
      )
        return 'Una foto no tiene un enlace válido.'
    } catch {
      return 'Una foto no tiene un enlace válido.'
    }
  }
  return null
}
