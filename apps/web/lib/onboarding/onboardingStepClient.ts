/**
 * Client-side result of PATCH /api/onboarding/step and /complete.
 * A failed save stays on the current step. The profile step must not open
 * after a failed step write and then print that route's Unauthorized.
 */

export function stepIndexAfterSave(current: number, total: number, saveError: string | null): number {
  if (saveError) return current
  const next = current + 1
  if (next > total) return current
  return next
}

export async function readFailedApiMessage(res: Response, fallback: string): Promise<string | null> {
  if (res.ok) return null
  try {
    const data = (await res.json()) as { error?: unknown }
    if (typeof data.error === 'string' && data.error.trim()) return data.error.trim()
  } catch {
    // No JSON body.
  }
  return fallback
}
