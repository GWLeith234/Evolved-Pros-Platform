/**
 * `.single()` reports PGRST116 for both zero rows and more than one row.
 * Only zero rows is a genuine not-found.
 */
export function isMissingSingleRow(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const record = error as { code?: unknown; details?: unknown }
  if (record.code !== 'PGRST116') return false
  if (typeof record.details !== 'string') return true
  return !/\bcontains\s+[1-9]\d*\s+rows\b/i.test(record.details)
}
