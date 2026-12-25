import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { resolveAdminProfile } from '@/lib/admin/resolveAdminProfile'

// Re-export utils so existing server-side imports don't break.
// (EngagementLevel consumers import from './utils' directly.)
export {
  getEngagementLevel,
  getEngagementScore,
  getTierMrr,
} from './utils'

function unauthorized(): Response {
  return new Response(JSON.stringify({ error: 'Unauthorized' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  })
}

function forbidden(): Response {
  return new Response(JSON.stringify({ error: 'Forbidden' }), {
    status: 403,
    headers: { 'Content-Type': 'application/json' },
  })
}

// Server-side admin check — call at the top of API routes.
// Resolve public.users by auth id, then session email. The returned userId
// is the resolved public.users.id (used by admin_audit_log.admin_id FK),
// not auth.uid().
export async function requireAdminApi(): Promise<{ userId: string } | Response> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return unauthorized()

  const profile = await resolveAdminProfile({ id: user.id, email: user.email })
  if (!profile || profile.role !== 'admin') return forbidden()
  return { userId: profile.id }
}

// Server-side admin check for page routes — redirects.
// Same identity rule as requireAdminApi.
export async function requireAdminPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const profile = await resolveAdminProfile({ id: user.id, email: user.email })
  if (!profile || profile.role !== 'admin') redirect('/home')
  return profile
}
