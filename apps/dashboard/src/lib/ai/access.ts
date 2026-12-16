// This subtree is server-only in both Firestore rulesets.
export const accessPath = (uid: string) => `aiChatHistory/${uid}/settings/access`

export function validEndDate(value: unknown, today: string): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < today) return false
  const day = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value
}

export function hasUnlimitedAccess(
  access: { enabled?: unknown; until?: unknown } | undefined,
  today: string,
) {
  return access?.enabled === true && (access.until === null || validEndDate(access.until, today))
}
