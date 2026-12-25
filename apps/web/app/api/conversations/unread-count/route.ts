import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { canAccessNetwork } from '@/lib/entitlements'
import { clientSafeError } from '@/lib/http/clientError'

export const dynamic = 'force-dynamic'

/** public.users.id. Filter syntax (commas, parentheses) is not an id. */
const MEMBER_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  // public.users.id is not the auth uid. No session email means we cannot
  // resolve the drifted row, so this is unauthorized rather than a zero.
  if (!user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!canAccessNetwork(profile.tier, profile.tier_status)) {
    return NextResponse.json({ count: 0 })
  }

  // Participant columns FK public.users.id. Legacy accounts have
  // auth.uid() ≠ that id, and conversations_select / messages_select
  // compare auth.uid(), so the session client returns an empty count.
  // Read through the service role, scoped to resolveCurrentUser().id.
  if (!MEMBER_ID.test(profile.id)) {
    console.error('[GET /api/conversations/unread-count] profile id is not a uuid')
    return NextResponse.json({ error: 'Failed to fetch unread count' }, { status: 500 })
  }
  const memberId = profile.id

  const { data: conversations, error: convError } = await adminClient
    .from('conversations')
    .select('id')
    .or(`participant_one_id.eq.${memberId},participant_two_id.eq.${memberId}`)

  if (convError) {
    return NextResponse.json(
      { error: clientSafeError('[GET /api/conversations/unread-count] conversations', convError, 'Failed to fetch unread count') },
      { status: 500 },
    )
  }

  const convIds = (conversations ?? []).map(c => c.id)
  if (convIds.length === 0) {
    return NextResponse.json({ count: 0 })
  }

  const { count, error } = await adminClient
    .from('messages')
    .select('id', { count: 'exact', head: true })
    .in('conversation_id', convIds)
    .neq('sender_id', memberId)
    .is('read_at', null)

  if (error) {
    return NextResponse.json(
      { error: clientSafeError('[GET /api/conversations/unread-count] messages', error, 'Failed to fetch unread count') },
      { status: 500 },
    )
  }

  return NextResponse.json({ count: count ?? 0 })
}
