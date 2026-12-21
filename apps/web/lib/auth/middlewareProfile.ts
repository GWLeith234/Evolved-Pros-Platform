/**
 * Profile columns the middleware admin, beta, and onboarding gates read.
 * Kept off resolveCurrentUser: that helper is server-only and reads cookies().
 */
export const MIDDLEWARE_PROFILE_COLUMNS =
  'role, onboarding_completed, access_status, comp_promo_code_id'

export type MiddlewareProfile = {
  role: string | null
  onboarding_completed: boolean | null
  access_status: string | null
  comp_promo_code_id: string | null
}

export type MiddlewareProfileLookup = {
  data: MiddlewareProfile | null
  error: unknown
}

export type MiddlewareUsers = {
  findById(id: string): Promise<MiddlewareProfileLookup>
  findByEmail(email: string): Promise<MiddlewareProfileLookup>
}

/**
 * Same identity rule as resolveCurrentUser and the onboarding writes:
 * the auth id wins, then the session email. An email-only read misses a
 * profile whose public id is the auth id but whose stored email has drifted,
 * and it can also load a different row that happens to share the email.
 *
 * A lookup error returns null and does not fall through to the other key.
 */
export async function loadMiddlewareProfile(
  db: MiddlewareUsers,
  auth: { id: string; email?: string | null },
): Promise<MiddlewareProfile | null> {
  if (!auth.id) return null

  const byId = await db.findById(auth.id)
  if (byId.error) return null
  if (byId.data) return byId.data

  if (!auth.email) return null

  const byEmail = await db.findByEmail(auth.email)
  if (byEmail.error) return null
  return byEmail.data
}
