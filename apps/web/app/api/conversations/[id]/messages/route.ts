import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { notifyNewDm } from '@/lib/notifications/create'
import { resolveCurrentUser, type CurrentUserProfile } from '@/lib/auth/resolveCurrentUser'
import { canAccessNetwork } from '@/lib/entitlements'
import { clientSafeError } from '@/lib/http/clientError'

export const dynamic = 'force-dynamic'

/** conversations.id and public.users.id. Filter syntax is not an id. */
const MEMBER_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function invalidConversationId(method: 'GET' | 'POST', conversationId: string) {
  if (MEMBER_ID.test(conversationId)) return null
  console.error(`[${method} /api/conversations/[id]/messages] conversation id is not a uuid`)
  return NextResponse.json({ error: 'Invalid conversation id' }, { status: 400 })
}

/**
 * Reading and sending live on this route, not on /api/conversations.
 * Gating only the create/list route leaves the thread open to anyone who
 * has, or can learn, a conversation id.
 */
async function requireNetworkMember(): Promise<
  { error: NextResponse } | { profile: CurrentUserProfile }
> {
  const profile = await resolveCurrentUser(await createClient())
  if (!profile) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  if (!canAccessNetwork(profile.tier, profile.tier_status)) {
    return {
      error: NextResponse.json(
        { error: 'Direct messages are part of The Evolved Pros 99.' },
        { status: 403 },
      ),
    }
  }
  return { profile }
}

export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const gate = await requireNetworkMember()
  if ('error' in gate) return gate.error
  const userId = gate.profile.id

  const rejected = invalidConversationId('GET', params.id)
  if (rejected) return rejected
  if (!MEMBER_ID.test(userId)) {
    console.error('[GET /api/conversations/[id]/messages] profile id is not a uuid')
    return NextResponse.json({ error: 'Failed to fetch messages' }, { status: 500 })
  }
  const conversationId = params.id

  // Verify user is a participant. A bad id is rejected above so this query
  // cannot turn "invalid input syntax for type uuid" into an unlogged 500.
  const { data: conversation, error: conversationError } = await adminClient
    .from('conversations')
    .select('id, participant_one_id, participant_two_id')
    .eq('id', conversationId)
    .or(`participant_one_id.eq.${userId},participant_two_id.eq.${userId}`)
    .maybeSingle()

  if (conversationError) {
    return NextResponse.json(
      { error: clientSafeError('[GET /api/conversations/[id]/messages] conversation', conversationError, 'Failed to fetch messages') },
      { status: 500 },
    )
  }
  if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })

  // Fetch messages
  const { data: messages, error } = await adminClient
    .from('messages')
    .select('id, conversation_id, sender_id, body, read_at, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })

  if (error) {
    return NextResponse.json(
      { error: clientSafeError('[GET /api/conversations/[id]/messages] messages', error, 'Failed to fetch messages') },
      { status: 500 },
    )
  }

  // Mark unread messages from other user as read (fire and forget, non-blocking)
  const unreadIds = (messages ?? [])
    .filter(m => m.sender_id !== userId && !m.read_at)
    .map(m => m.id)

  if (unreadIds.length > 0) {
    adminClient
      .from('messages')
      .update({ read_at: new Date().toISOString() })
      .in('id', unreadIds)
      .then(({ error: markError }) => {
        if (markError) console.warn('[messages] mark read failed:', markError.message)
      })
  }

  return NextResponse.json({ messages: messages ?? [] })
}

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const gate = await requireNetworkMember()
  if ('error' in gate) return gate.error
  const profile = gate.profile
  const senderId = profile.id

  const rejected = invalidConversationId('POST', params.id)
  if (rejected) return rejected
  if (!MEMBER_ID.test(senderId)) {
    console.error('[POST /api/conversations/[id]/messages] profile id is not a uuid')
    return NextResponse.json({ error: 'Failed to send message' }, { status: 500 })
  }
  const conversationId = params.id

  // Verify user is a participant. A bad id is rejected above so this query
  // cannot turn "invalid input syntax for type uuid" into an unlogged 500.
  const { data: conversation, error: conversationError } = await adminClient
    .from('conversations')
    .select('id, participant_one_id, participant_two_id, last_message_at')
    .eq('id', conversationId)
    .or(`participant_one_id.eq.${senderId},participant_two_id.eq.${senderId}`)
    .maybeSingle()

  if (conversationError) {
    return NextResponse.json(
      { error: clientSafeError('[POST /api/conversations/[id]/messages] conversation', conversationError, 'Failed to send message') },
      { status: 500 },
    )
  }
  if (!conversation) return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })

  let body: { body?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const messageBody = typeof body.body === 'string' ? body.body.trim() : ''
  if (!messageBody) return NextResponse.json({ error: 'body is required' }, { status: 422 })
  if (messageBody.length > 2000) return NextResponse.json({ error: 'Message too long' }, { status: 422 })

  // Insert message
  const { data: message, error } = await adminClient
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: senderId,
      body: messageBody,
    } as never)
    .select('id, conversation_id, sender_id, body, read_at, created_at')
    .single()

  if (error || !message) {
    return NextResponse.json(
      { error: clientSafeError('[POST /api/conversations/[id]/messages] send', error ?? 'insert returned no row', 'Failed to send message') },
      { status: 500 },
    )
  }

  // Update conversation last_message_at
  adminClient
    .from('conversations')
    .update({ last_message_at: new Date().toISOString() })
    .eq('id', conversationId)
    .then(({ error: updateErr }) => {
      if (updateErr) console.warn('[messages] update last_message_at failed:', updateErr.message)
    })

  // Notify recipient if first message OR if last message was > 1 hour ago
  const recipientId = conversation.participant_one_id === senderId
    ? conversation.participant_two_id
    : conversation.participant_one_id

  const lastAt = conversation.last_message_at
  const shouldNotify = !lastAt || (Date.now() - new Date(lastAt).getTime() > 3_600_000)

  if (shouldNotify) {
    const senderName = profile?.display_name ?? profile?.full_name ?? 'A member'
    notifyNewDm({ recipientId, senderName, conversationId }).catch(err => {
      console.warn('[messages] notifyNewDm failed:', err)
    })
  }

  return NextResponse.json(message, { status: 201 })
}
