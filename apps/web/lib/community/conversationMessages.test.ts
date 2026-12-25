/**
 * A non-uuid conversation id used to reach PostgREST and surface as an
 * unlogged failure. The handler rejects it before the service-role query.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const PUBLIC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const OTHER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const CONV_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'

type Profile = {
  id: string
  tier: string
  tier_status: string | null
  display_name: string | null
  full_name: string | null
}
type Eq = { column: string; value: unknown }

const state = vi.hoisted(() => ({
  profile: null as Profile | null,
  calls: [] as string[],
  eqs: [] as Array<Eq & { table: string }>,
  ors: [] as string[],
  conversations: [] as Array<Record<string, unknown>>,
  messages: [] as Array<Record<string, unknown>>,
  messagesError: null as { message: string } | null,
  conversationError: null as { message: string } | null,
}))

function chain(table: string) {
  const eqs: Eq[] = []
  const ors: string[] = []
  state.calls.push(table)
  const node: Record<string, unknown> = {
    then(onFulfilled: (value: { data: unknown; error: { message: string } | null }) => unknown) {
      if (table === 'messages' && state.messagesError) {
        return Promise.resolve({ data: null, error: state.messagesError }).then(onFulfilled)
      }
      if (table === 'conversations' && state.conversationError) {
        return Promise.resolve({ data: null, error: state.conversationError }).then(onFulfilled)
      }
      return Promise.resolve({ data: rows(table, eqs, ors), error: null }).then(onFulfilled)
    },
  }
  const self = () => node
  node.select = self
  node.order = self
  node.update = self
  node.insert = self
  node.eq = (column: string, value: unknown) => {
    const eq = { table, column, value }
    eqs.push({ column, value })
    state.eqs.push(eq)
    return node
  }
  node.or = (filter: string) => {
    ors.push(filter)
    state.ors.push(filter)
    return node
  }
  node.in = self
  node.maybeSingle = async () => {
    if (table === 'conversations' && state.conversationError) {
      return { data: null, error: state.conversationError }
    }
    const id = eqs.find(eq => eq.column === 'id')?.value
    const or = ors[0] ?? ''
    const row = state.conversations.find(conversation =>
      conversation.id === id
      && (or.includes(`eq.${conversation.participant_one_id}`) || or.includes(`eq.${conversation.participant_two_id}`)),
    ) ?? null
    return { data: row, error: null }
  }
  node.single = async () => ({ data: null, error: { message: 'not used' } })
  return node
}

function rows(table: string, eqs: Eq[], _ors: string[]): unknown[] {
  if (table !== 'messages') return []
  const id = eqs.find(eq => eq.column === 'conversation_id')?.value
  return state.messages.filter(message => message.conversation_id === id)
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'auth', email: 'member@example.com' } } }) },
    from: () => chain('unused'),
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  adminClient: { from: (table: string) => chain(table) },
}))
vi.mock('@/lib/auth/resolveCurrentUser', () => ({
  resolveCurrentUser: async () => state.profile,
}))
vi.mock('@/lib/notifications/create', () => ({
  notifyNewDm: vi.fn(async () => {}),
}))

import { GET, POST } from '@/app/api/conversations/[id]/messages/route'

function get(id: string) {
  return GET(new Request(`http://localhost/api/conversations/${id}/messages`), { params: Promise.resolve({ id }) })
}

function post(id: string, body: unknown) {
  return POST(new Request(`http://localhost/api/conversations/${id}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }), { params: Promise.resolve({ id }) })
}

describe('conversation message handlers', () => {
  beforeEach(() => {
    state.profile = {
      id: PUBLIC_ID,
      tier: 'pro',
      tier_status: 'active',
      display_name: 'Member',
      full_name: null,
    }
    state.calls = []
    state.eqs = []
    state.ors = []
    state.messagesError = null
    state.conversationError = null
    state.conversations = [{
      id: CONV_ID,
      participant_one_id: OTHER_ID,
      participant_two_id: PUBLIC_ID,
      last_message_at: null,
    }]
    state.messages = []
  })

  it('returns 400 and logs a non-uuid conversation id before querying', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await get('not-a-uuid')
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid conversation id' })
    expect(state.calls).toEqual([])
    expect(errorSpy).toHaveBeenCalledWith('[GET /api/conversations/[id]/messages] conversation id is not a uuid')
    errorSpy.mockRestore()
  })

  it('returns 400 and logs a non-uuid conversation id on send', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await post('not-a-uuid),id.eq.x', { body: 'hello' })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid conversation id' })
    expect(state.calls).toEqual([])
    expect(state.ors).toEqual([])
    expect(errorSpy).toHaveBeenCalledWith('[POST /api/conversations/[id]/messages] conversation id is not a uuid')
    errorSpy.mockRestore()
  })

  it('returns 401 when the caller cannot be resolved', async () => {
    state.profile = null
    const res = await get(CONV_ID)
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('returns an empty message list for a thread with no messages', async () => {
    const res = await get(CONV_ID)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ messages: [] })
  })

  it('returns 404 when the uuid is not this member\'s thread', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const missing = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
    const res = await get(missing)
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Conversation not found' })
    expect(errorSpy).not.toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it('returns 500 when the message read fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    state.messagesError = { message: 'invalid input syntax for type uuid: "secret@example.com"' }
    const res = await get(CONV_ID)
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Failed to fetch messages' })
    expect(JSON.stringify(body)).not.toContain('secret@example.com')
    expect(errorSpy).toHaveBeenCalled()
    const logged = errorSpy.mock.calls.flat().map(part => JSON.stringify(part)).join(' ')
    expect(logged).not.toContain('secret@example.com')
    errorSpy.mockRestore()
  })

  it('returns 500 when the conversation read fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    state.conversationError = { message: 'connection refused to db.internal secret@example.com' }
    const res = await post(CONV_ID, { body: 'hello' })
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Failed to send message' })
    expect(JSON.stringify(body)).not.toContain('secret@example.com')
    expect(errorSpy).toHaveBeenCalled()
    const logged = errorSpy.mock.calls.flat().map(part => JSON.stringify(part)).join(' ')
    expect(logged).not.toContain('secret@example.com')
    errorSpy.mockRestore()
  })
})
