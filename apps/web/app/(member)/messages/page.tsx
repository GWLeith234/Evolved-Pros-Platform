import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import { MessagesClient } from './MessagesClient'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { canAccessNetwork } from '@/lib/entitlements'
import { MessagesUpgradeState } from './MessagesUpgradeState'

export const dynamic = 'force-dynamic'

export default async function MessagesPage() {
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) redirect('/login')

  // SPRINT Q1 - direct messages are The Evolved Pros 99's entitlement.
  // An upgrade state, never a 404: somebody who cannot use the inbox should
  // be told what it costs, not told the page does not exist. Nobody loses
  // anything today - zero conversations and zero messages exist.
  if (!canAccessNetwork(profile.tier, (profile as unknown as { tier_status?: string | null }).tier_status)) {
    return <MessagesUpgradeState />
  }

  // Fetch initial conversation list
  const { data: convRows } = await supabase
    .from('conversations')
    .select('id, participant_one_id, participant_two_id, last_message_at, created_at')
    .or(`participant_one_id.eq.${profile.id},participant_two_id.eq.${profile.id}`)
    .order('last_message_at', { ascending: false, nullsFirst: false })

  const rows = convRows ?? []

  // Get other participant IDs
  const otherIds = rows.map(c =>
    c.participant_one_id === profile.id ? c.participant_two_id : c.participant_one_id
  )
  const uniqueIds = [...new Set(otherIds)]

  const profileMap: Record<string, { id: string; display_name: string | null; full_name: string | null; avatar_url: string | null }> = {}
  if (uniqueIds.length > 0) {
    const { data: profiles } = await adminClient
      .from('users')
      .select('id, display_name, full_name, avatar_url')
      .in('id', uniqueIds)
    for (const p of profiles ?? []) {
      profileMap[p.id] = p
    }
  }

  // Get last messages
  const convIds = rows.map(c => c.id)
  const lastMsgMap: Record<string, { body: string; created_at: string }> = {}
  if (convIds.length > 0) {
    const { data: lastMsgs } = await supabase
      .from('messages')
      .select('conversation_id, body, created_at')
      .in('conversation_id', convIds)
      .order('created_at', { ascending: false })
    const seen = new Set<string>()
    for (const m of lastMsgs ?? []) {
      if (!seen.has(m.conversation_id)) {
        seen.add(m.conversation_id)
        lastMsgMap[m.conversation_id] = { body: m.body, created_at: m.created_at }
      }
    }
  }

  // Get unread counts
  const unreadMap: Record<string, number> = {}
  if (convIds.length > 0) {
    const { data: unreadRows } = await supabase
      .from('messages')
      .select('conversation_id')
      .in('conversation_id', convIds)
      .neq('sender_id', profile.id)
      .is('read_at', null)
    for (const r of unreadRows ?? []) {
      unreadMap[r.conversation_id] = (unreadMap[r.conversation_id] ?? 0) + 1
    }
  }

  const conversations = rows.map(c => {
    const otherId = c.participant_one_id === profile.id ? c.participant_two_id : c.participant_one_id
    const other = profileMap[otherId]
    const lastMsg = lastMsgMap[c.id]
    return {
      id: c.id,
      lastMessageAt: c.last_message_at,
      createdAt: c.created_at,
      otherParticipant: {
        id: otherId,
        displayName: other?.display_name ?? other?.full_name ?? 'Member',
        avatarUrl: other?.avatar_url ?? null,
      },
      lastMessageBody: lastMsg?.body ?? null,
      lastMessageAt2: lastMsg?.created_at ?? null,
      unreadCount: unreadMap[c.id] ?? 0,
    }
  })

  const currentUser = {
    id: profile.id,
    displayName: profile.display_name ?? profile.full_name ?? 'Me',
    avatarUrl: profile.avatar_url ?? null,
  }

  return <MessagesClient initialConversations={conversations} currentUser={currentUser} />
}
