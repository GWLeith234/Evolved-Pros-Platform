import 'server-only'
import { adminClient } from '@/lib/supabase/admin'

/** Columns the admin API, page, and layout gates read from public.users. */
export const ADMIN_PROFILE_COLUMNS = 'id, role, display_name, full_name, theme'

export type AdminProfile = {
  id: string
  role: string | null
  display_name: string | null
  full_name: string | null
  theme: string | null
}

/**
 * Same identity rule as resolveCurrentUser: the auth id wins, then the
 * session email. An email-only read misses an admin whose public id is the
 * auth id but whose stored email has drifted, and it can also load a
 * different row that happens to share the email.
 *
 * A lookup error returns null and does not fall through to the other key.
 */
export async function resolveAdminProfile(auth: {
  id: string
  email?: string | null
}): Promise<AdminProfile | null> {
  if (!auth.id) return null

  const byId = await adminClient
    .from('users')
    .select(ADMIN_PROFILE_COLUMNS)
    .eq('id', auth.id)
    .maybeSingle()
  if (byId.error) return null
  if (byId.data) return byId.data

  if (!auth.email) return null

  const byEmail = await adminClient
    .from('users')
    .select(ADMIN_PROFILE_COLUMNS)
    .eq('email', auth.email)
    .maybeSingle()
  if (byEmail.error) return null
  return byEmail.data
}
