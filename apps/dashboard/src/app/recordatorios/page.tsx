import { redirect } from 'next/navigation'

/** Compatibilidad con enlaces antiguos: Recordatorios vive dentro del dashboard. */
export default async function RecordatoriosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (key === 'dashboard-main' || value === undefined) continue
    if (Array.isArray(value))
      value.forEach((item) => {
        query.append(key, item)
      })
    else query.set(key, value)
  }
  query.set('dashboard-main', 'recordatorios')
  redirect(`/?${query}`)
}
