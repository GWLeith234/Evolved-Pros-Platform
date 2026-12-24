/**
 * GET /api/conversations/unread-count used to read through the session
 * client, whose RLS compares auth.uid() to public.users.id. A drifted
 * account then saw a zero. The service role does not apply that policy.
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
  head: boolean
  countExact: boolean
}

const state = vi.hoisted(() => ({
  profile: null as Profile | null,
  authUser: null as { id: string; email?: string } | null,
  calls: [] as Call[],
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
  if (call.table === 'messages') {
    const ids = call.ins.find(entry => entry.column === 'conversation_id')?.value
    const wanted = Array.isArray(ids) ? ids : []
    let rows = state.messages.filter(row => wanted.includes(row.conversation_id))
    if (call.client === 'session') rows = []
    const sender = call.neq.find(entry => entry.column === 'sender_id')?.value
    if (sender !== undefined) rows = rows.filter(row => row.sender_id !== sender)
    if (call.isNull.includes('read_at')) rows = rows.filter(row => row.read_at == null)
    return rows
  }
  return []
}

function chain(client: 'session' | 'admin', table: string) {
  const call: Call = {
    client, table, orFilters: [], ins: [], neq: [], isNull: [], head: false, countExact: false,
  }
  state.calls.push(call)
  const node: Record<string, unknown> = {
    then(onFulfilled: (value: { data: unknown; error: { message: string } | null; count: number | null }) => unknown) {
      if (state.readError?.table === table) {
        return Promise.resolve({ data: null, error: { message: state.readError.message }, count: null }).then(onFulfilled)
      }
      const rows = rowsFor(call)
      return Promise.resolve({
        data: call.head ? null : rows,
        error: null,
        count: call.countExact ? rows.length : null,
      }).then(onFulfilled)
    },
  }
  const self = () => node
  node.select = (_columns?: unknown, options?: { count?: string; head?: boolean }) => {
    call.head = Boolean(options?.head)
    call.countExact = options?.count === 'exact'
    return node
  }
  node.or = (filter: string) => { call.orFilters.push(filter); return node }
  node.in = (column: string, value: unknown) => { call.ins.push({ column, value }); return node }
  node.neq = (column: string, value: unknown) => { call.neq.push({ column, value }); return node }
  node.is = (column: string, value: unknown) => { if (value === null) call.isNull.push(column); return node }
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

import { GET } from '@/app/api/conversations/unread-count/route'

describe('GET /api/conversations/unread-count uses the public profile id', () => {
  beforeEach(() => {
    state.profile = { id: PUBLIC_ID, tier: 'pro', tier_status: 'active' }
    state.authUser = { id: AUTH_ID, email: 'member@example.com' }
    state.calls = []
    state.readError = null
    state.conversations = [
      { id: CONV_MINE, participant_one_id: OTHER_ID, participant_two_id: PUBLIC_ID },
      { id: CONV_OTHER, participant_one_id: STRANGER_A, participant_two_id: STRANGER_B },
    ]
    state.messages = [
      { conversation_id: CONV_MINE, sender_id: PUBLIC_ID, read_at: null },
      { conversation_id: CONV_MINE, sender_id: OTHER_ID, read_at: null },
      { conversation_id: CONV_MINE, sender_id: OTHER_ID, read_at: '2026-12-02T00:00:00.000Z' },
      { conversation_id: CONV_OTHER, sender_id: STRANGER_A, read_at: null },
    ]
  })

  it('counts unread messages stored under the public id when auth uid differs', async () => {
    const res = await GET()
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body).toEqual({ count: 1 })
    expect(state.calls.every(call => call.client === 'admin')).toBe(true)
    expect(state.calls.find(call => call.table === 'conversations')?.orFilters).toEqual([
      `participant_one_id.eq.${PUBLIC_ID},participant_two_id.eq.${PUBLIC_ID}`,
    ])
    expect(state.calls.find(call => call.table === 'messages')?.ins).toEqual([
      { column: 'conversation_id', value: [CONV_MINE] },
    ])
    expect(state.calls.find(call => call.table === 'messages')?.neq).toEqual([
      { column: 'sender_id', value: PUBLIC_ID },
    ])
    expect(JSON.stringify(body)).not.toContain(AUTH_ID)
    expect(JSON.stringify(body)).not.toContain(CONV_OTHER)
  })

  it('returns 401 when the session has no email', async () => {
    state.authUser = { id: AUTH_ID }
    const res = await GET()
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('returns 401 when the caller cannot be resolved', async () => {
    state.profile = null
    const res = await GET()
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('returns zero without reading threads for a community member', async () => {
    state.profile = { id: PUBLIC_ID, tier: 'community', tier_status: 'active' }
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ count: 0 })
    expect(state.calls).toEqual([])
  })

  it('returns zero when the member has no threads', async () => {
    state.conversations = []
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ count: 0 })
    expect(state.calls.map(call => call.table)).toEqual(['conversations'])
  })

  it('returns 500 when the conversation read fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    state.readError = { table: 'conversations', message: 'permission denied for table conversations secret@example.com' }
    const res = await GET()
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Failed to fetch unread count' })
    expect(JSON.stringify(body)).not.toContain('secret@example.com')
    expect(state.calls.map(call => call.table)).toEqual(['conversations'])
    expect(errorSpy).toHaveBeenCalled()
    const logged = errorSpy.mock.calls.flat().map(part => JSON.stringify(part)).join(' ')
    expect(logged).not.toContain('secret@example.com')
    errorSpy.mockRestore()
  })

  it('returns 500 when the unread count fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    state.readError = { table: 'messages', message: 'invalid input syntax for type uuid: "not-a-uuid"' }
    const res = await GET()
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Failed to fetch unread count' })
    expect(JSON.stringify(body)).not.toContain('not-a-uuid')
    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it('does not interpolate a non-uuid profile id into the service-role filter', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    state.profile = { id: `not-a-uuid),id.eq.${CONV_OTHER}`, tier: 'pro', tier_status: 'active' }
    const res = await GET()
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Failed to fetch unread count' })
    expect(state.calls).toEqual([])
    expect(errorSpy).toHaveBeenCalledWith('[GET /api/conversations/unread-count] profile id is not a uuid')
    errorSpy.mockRestore()
  })
})
