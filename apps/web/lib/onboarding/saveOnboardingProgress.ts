import 'server-only'
import { adminClient } from '@/lib/supabase/admin'
import {
  resolveOnboardingProfileId,
  writeOnboardingProgress,
  type IdLookup,
  type OnboardingIdentity,
  type OnboardingPatch,
  type OnboardingUsers,
  type ProgressWriteResult,
} from '@/lib/onboarding/onboardingProgress'

export type OnboardingProfileView = {
  onboarding_completed: boolean
  onboarding_step: number
  display_name: string | null
  full_name: string | null
  company: string | null
}

function idsFrom(data: unknown): string[] {
  const rows = Array.isArray(data) ? data : data == null ? [] : [data]
  const ids: string[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const id = (row as { id?: unknown }).id
    if (typeof id === 'string' && id.length > 0) ids.push(id)
  }
  return ids
}

async function lookup(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<IdLookup> {
  const { data, error } = await query
  return { ids: idsFrom(data), error }
}

function users(): OnboardingUsers {
  const table = () => adminClient.from('users')
  return {
    findById(id) {
      return lookup(table().select('id').eq('id', id).limit(2))
    },
    findByEmail(email) {
      return lookup(table().select('id').eq('email', email).limit(2))
    },
    updateById(id, patch) {
      return lookup(table().update(patch).eq('id', id).select('id'))
    },
    insertNew(row) {
      return lookup(table().insert(row).select('id'))
    },
  }
}

export function saveOnboardingProgress(
  auth: OnboardingIdentity,
  patch: OnboardingPatch,
): Promise<ProgressWriteResult> {
  return writeOnboardingProgress(users(), auth, patch)
}

function viewFrom(data: unknown): OnboardingProfileView | null {
  const row = Array.isArray(data) ? data[0] : data
  if (!row || typeof row !== 'object') return null
  const record = row as Partial<OnboardingProfileView>
  return {
    onboarding_completed: record.onboarding_completed === true,
    onboarding_step: typeof record.onboarding_step === 'number' ? record.onboarding_step : 1,
    display_name: typeof record.display_name === 'string' ? record.display_name : null,
    full_name: typeof record.full_name === 'string' ? record.full_name : null,
    company: typeof record.company === 'string' ? record.company : null,
  }
}

/**
 * The onboarding page and the step/complete writes must use one row.
 * An email-only read can show a different profile than the one the write updates.
 */
export async function readOnboardingProfile(auth: {
  id: string
  email: string | null
}): Promise<OnboardingProfileView | null> {
  if (!auth.id) return null
  const db = users()
  if (!auth.email) {
    const byId = await db.findById(auth.id)
    if (byId.error || byId.ids.length !== 1) return null
    const { data, error } = await adminClient
      .from('users')
      .select('onboarding_completed, onboarding_step, display_name, full_name, company')
      .eq('id', byId.ids[0])
      .limit(1)
    if (error) return null
    return viewFrom(data)
  }

  const resolved = await resolveOnboardingProfileId(db, { id: auth.id, email: auth.email })
  if ('error' in resolved || !resolved.id) return null
  const { data, error } = await adminClient
    .from('users')
    .select('onboarding_completed, onboarding_step, display_name, full_name, company')
    .eq('id', resolved.id)
    .limit(1)
  if (error) return null
  return viewFrom(data)
}
