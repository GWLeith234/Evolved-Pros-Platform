/**
 * Onboarding progress write for public.users.
 *
 * Same identity rule as resolveCurrentUser: the auth id wins, then the
 * session email. An existing row is updated by that public id. The write
 * never sets id or email, so a seeded profile whose id is not the auth id
 * keeps its primary key and no second row is inserted.
 *
 * No row at all: insert one with id = auth id and the session email.
 * Billing columns are not in the insert.
 */

export type OnboardingPatch = {
  onboarding_step: number
  onboarding_completed?: boolean
}

export type OnboardingIdentity = {
  id: string
  email: string
}

export type IdLookup = {
  ids: string[]
  error: unknown
}

export type OnboardingUsers = {
  findById(id: string): Promise<IdLookup>
  findByEmail(email: string): Promise<IdLookup>
  updateById(id: string, patch: OnboardingPatch): Promise<IdLookup>
  insertNew(row: { id: string; email: string } & OnboardingPatch): Promise<IdLookup>
}

export type ProgressWriteResult =
  | { ok: true; profileId: string }
  | { ok: false; reason: 'error'; error: unknown }
  | { ok: false; reason: 'empty' }

const AMBIGUOUS = { code: 'PGRST116', message: 'multiple public.users rows' }

function columns(patch: OnboardingPatch): OnboardingPatch {
  const next: OnboardingPatch = { onboarding_step: patch.onboarding_step }
  if (patch.onboarding_completed !== undefined) {
    next.onboarding_completed = patch.onboarding_completed
  }
  return next
}

function uniqueViolation(error: unknown): boolean {
  return !!error && typeof error === 'object' && (error as { code?: unknown }).code === '23505'
}

export async function resolveOnboardingProfileId(
  db: OnboardingUsers,
  auth: OnboardingIdentity,
): Promise<{ id: string | null } | { error: unknown }> {
  const byId = await db.findById(auth.id)
  if (byId.error) return { error: byId.error }
  if (byId.ids.length > 1) return { error: AMBIGUOUS }
  if (byId.ids.length === 1) return { id: byId.ids[0] }

  const byEmail = await db.findByEmail(auth.email)
  if (byEmail.error) return { error: byEmail.error }
  if (byEmail.ids.length > 1) return { error: AMBIGUOUS }
  if (byEmail.ids.length === 1) return { id: byEmail.ids[0] }
  return { id: null }
}

export async function writeOnboardingProgress(
  db: OnboardingUsers,
  auth: OnboardingIdentity,
  patch: OnboardingPatch,
  attempt: 'first' | 'retry' = 'first',
): Promise<ProgressWriteResult> {
  if (!auth.id || !auth.email) {
    return { ok: false, reason: 'error', error: { message: 'missing identity' } }
  }

  const resolved = await resolveOnboardingProfileId(db, auth)
  if ('error' in resolved) return { ok: false, reason: 'error', error: resolved.error }

  const progress = columns(patch)
  if (resolved.id) {
    const updated = await db.updateById(resolved.id, progress)
    if (updated.error) return { ok: false, reason: 'error', error: updated.error }
    if (updated.ids.length === 0) return { ok: false, reason: 'empty' }
    return { ok: true, profileId: resolved.id }
  }

  const inserted = await db.insertNew({ id: auth.id, email: auth.email, ...progress })
  if (inserted.error) {
    if (attempt === 'first' && uniqueViolation(inserted.error)) {
      return writeOnboardingProgress(db, auth, patch, 'retry')
    }
    return { ok: false, reason: 'error', error: inserted.error }
  }
  if (inserted.ids.length === 0) return { ok: false, reason: 'empty' }
  return { ok: true, profileId: auth.id }
}
