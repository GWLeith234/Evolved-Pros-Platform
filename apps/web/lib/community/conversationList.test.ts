/**
 * GET /api/conversations used to filter on the Supabase auth uid. Threads are
 * stored under public.users.id, and conversations/messages RLS compares
 * auth.uid() to those columns, so a drifted account saw an empty list.
 * The session client below mimics that policy. The service role does not.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const AUTH_ID = '11111111-1111-4111-8111-111111111111'
const PUBLIC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const OTHER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const STRANGER_A = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const STRANGER_B = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const CONV_MINE = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
const CONV_OTHER = 'ffffffff-ffff-4fff-8fff-ffffffffffff'

type Profile = { id: string; tier: string; tier_status: string | null }
type Call = {
  client: 'session' | 'admin'
  table: string
  orFilters: string[]
  ins: Array<{ column: string; value: unknown }>
  neq: Array<{ column: string; value: unknown }>
  isNull: string[]
  ordered: boolean
}

const state = vi.hoisted(() => ({
  profile: null as Profile | null,
  authUser: null as { id: string } | null,
  calls: [] as Call[],
  users: [] as Array<Record<string, unknown>>,
  conversations: [] as Array<Record<string, unknown>>,
  messages: [] as Array<Record<string, unknown>>,
  readError: null as { table: string; message: string } | null,
}))

function rowsFor(call: Call): unknown[] {
  if (call.table === 'conversations') {
    const filter = call.orFilters[0] ?? ''
    let rows = state.conversations.filter(row =>
      filter.includes(`eq.${row.participant_one_id}`) || filter.includes(`eq.${row.participant_two_id}`),
    )
    if (call.client === 'session') {
      rows = rows.filter(row =>
        row.participant_one_id === state.authUser?.id || row.participant_two_id === state.authUser?.id,
      )
    }
    return rows
  }
  if (call.table === 'users') {
    const ids = call.ins.find(entry => entry.column === 'id')?.value
    const wanted = Array.isArray(ids) ? ids : []
    return call.client === 'admin' ? state.users.filter(user => wanted.includes(user.id)) : []
  }
  if (call.table === 'messages') {
    const ids = call.ins.find(entry => entry.column === 'conversation_id')?.value
    const wanted = Array.isArray(ids) ? ids : []
    let rows = state.messages.filter(row => wanted.includes(row.conversation_id))
    if (call.client === 'session') rows = []
    const sender = call.neq.find(entry => entry.column === 'sender_id')?.value
    if (sender !== undefined) rows = rows.filter(row => row.sender_id !== sender)
    if (call.isNull.includes('read_at')) rows = rows.filter(row => row.read_at == null)
    return call.ordered
      ? [...rows].sort((a, b) => String(a.created_at) < String(b.created_at) ? 1 : -1)
      : rows
  }
  return []
}

function chain(client: 'session' | 'admin', table: string) {
  const call: Call = { client, table, orFilters: [], ins: [], neq: [], isNull: [], ordered: false }
  state.calls.push(call)
  const node: Record<string, unknown> = {
    then(onFulfilled: (value: { data: unknown; error: { message: string } | null }) => unknown) {
      if (state.readError?.table === table) {
        return Promise.resolve({ data: null, error: { message: state.readError.message } }).then(onFulfilled)
      }
      return Promise.resolve({ data: rowsFor(call), error: null }).then(onFulfilled)
    },
  }
  const self = () => node
  node.select = self
  node.or = (filter: string) => { call.orFilters.push(filter); return node }
  node.in = (column: string, value: unknown) => { call.ins.push({ column, value }); return node }
  node.neq = (column: string, value: unknown) => { call.neq.push({ column, value }); return node }
  node.is = (column: string, value: unknown) => { if (value === null) call.isNull.push(column); return node }
  node.order = () => { call.ordered = true; return node }
  return node
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: state.authUser } }) },
    from: (table: string) => chain('session', table),
  }),
}))
vi.mock('@/lib/supabase/admin', () => ({
  adminClient: { from: (table: string) => chain('admin', table) },
}))
vi.mock('@/lib/auth/resolveCurrentUser', () => ({
  resolveCurrentUser: async () => state.profile,
}))

import { GET } from '@/app/api/conversations/route'

describe('GET /api/conversations uses the public profile id', () => {
  beforeEach(() => {
    state.profile = { id: PUBLIC_ID, tier: 'pro', tier_status: 'active' }
    state.authUser = { id: AUTH_ID }
    state.calls = []
    state.users = [
      { id: OTHER_ID, display_name: 'Other Member', full_name: null, avatar_url: null },
      { id: STRANGER_A, display_name: 'Stranger', full_name: null, avatar_url: null },
    ]
    state.conversations = [
      {
        id: CONV_MINE,
        participant_one_id: OTHER_ID,
        participant_two_id: PUBLIC_ID,
        last_message_at: '2026-12-02T00:00:00.000Z',
        created_at: '2026-12-01T00:00:00.000Z',
      },
      {
        id: CONV_OTHER,
        participant_one_id: STRANGER_A,
        participant_two_id: STRANGER_B,
        last_message_at: '2026-12-03T00:00:00.000Z',
        created_at: '2026-12-03T00:00:00.000Z',
      },
    ]
    state.messages = [
      { conversation_id: CONV_MINE, sender_id: PUBLIC_ID, body: 'mine unread', read_at: null, created_at: '2026-12-02T00:00:00.000Z' },
      { conversation_id: CONV_MINE, sender_id: OTHER_ID, body: 'See you there', read_at: null, created_at: '2026-12-01T00:00:00.000Z' },
      { conversation_id: CONV_OTHER, sender_id: STRANGER_A, body: 'secret thread', read_at: null, created_at: '2026-12-03T00:00:00.000Z' },
    ]
    state.readError = null
  })

  it('lists the thread stored under the public id when auth uid differs', async () => {
    const res = await GET()
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.conversations).toEqual([{
      id: CONV_MINE,
      lastMessageAt: '2026-12-02T00:00:00.000Z',
      createdAt: '2026-12-01T00:00:00.000Z',
      otherParticipant: { id: OTHER_ID, displayName: 'Other Member', avatarUrl: null },
      lastMessageBody: 'mine unread',
      lastMessageAt2: '2026-12-02T00:00:00.000Z',
      unreadCount: 1,
    }])
    expect(JSON.stringify(body)).not.toContain(CONV_OTHER)
    expect(JSON.stringify(body)).not.toContain(AUTH_ID)
    expect(JSON.stringify(body)).not.toContain('secret thread')

    const reads = state.calls.filter(call => call.table === 'conversations')
    expect(reads.map(call => call.client)).toEqual(['admin'])
    expect(reads[0]?.orFilters).toEqual([
      `participant_one_id.eq.${PUBLIC_ID},participant_two_id.eq.${PUBLIC_ID}`,
    ])
    expect(state.calls.find(call => call.neq.length > 0)?.neq).toEqual([
      { column: 'sender_id', value: PUBLIC_ID },
    ])
  })

  it('refuses a community member before reading any thread', async () => {
    state.profile = { id: PUBLIC_ID, tier: 'community', tier_status: 'active' }
    const res = await GET()
    expect(res.status).toBe(403)
    expect(state.calls).toEqual([])
  })

  it('does not interpolate a non-uuid profile id into the service-role filter', async () => {
    state.profile = { id: `not-a-uuid),id.eq.${CONV_OTHER}`, tier: 'pro', tier_status: 'active' }
    const res = await GET()
    expect(res.status).toBe(500)
    expect(state.calls.filter(call => call.table === 'conversations')).toEqual([])
  })

  it('returns 401 when the caller cannot be resolved', async () => {
    state.profile = null
    const res = await GET()
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('returns an empty list when the member has no threads', async () => {
    state.conversations = []
    state.messages = []
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ conversations: [] })
    expect(state.calls.map(call => call.table)).toEqual(['conversations'])
  })

  it('returns 500 when the conversation read fails', async () => {
    state.readError = { table: 'conversations', message: 'relation "public.conversations" does not exist' }
    const res = await GET()
    const body = await res.json()
    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Failed to fetch conversations' })
    expect(JSON.stringify(body)).not.toContain('public.conversations')
  })
})
