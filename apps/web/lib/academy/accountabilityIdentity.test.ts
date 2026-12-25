/**
 * Accountability invite / accept / cancel used to key the caller on the
 * auth uid. Status and partner check-ins already resolve public.users.id
 * through resolveCurrentUser (auth id, then email). These calls prove a
 * drifted account writes and authorizes on the public profile id, and
 * that an auth-uid match alone is not enough.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const AUTH_ID = 'auth-uid-1'
const PROFILE_ID = 'public-user-1'
const PARTNER_ID = 'public-user-2'
const OTHER_ID = 'public-user-3'
const PAIR_ID = 'pair-1'

type Eq = { column: string; value: unknown }
type Row = Record<string, unknown>

const state = vi.hoisted(() => ({
  profile: null as {
    id: string
    email: string | null
    display_name: string | null
    full_name: string | null
  } | null,
  partner: null as {
    id: string
    display_name: string | null
    full_name: string | null
    email: string
  } | null,
  pair: null as {
    id: string
    user_id: string
    partner_id: string
    status: string
    course_id?: string
    paired_at?: string
    created_at?: string
  } | null,
  existing: null as { id: string; status: string } | null,
  ors: [] as string[],
  inserts: [] as Row[],
  updates: [] as Row[],
  eqs: [] as Eq[],
}))

function chain(table: string) {
  const eqs: Eq[] = []
  let inserted: Row | null = null
  let updated: Row | null = null
  const node: Record<string, unknown> = {}
  const self = () => node

  node.select = self
  node.ilike = self
  node.in = self
  node.eq = (column: string, value: unknown) => {
    eqs.push({ column, value })
    state.eqs.push({ column, value })
    return node
  }
  node.or = (filter: string) => {
    state.ors.push(filter)
    return node
  }
  node.insert = (row: Row) => {
    state.inserts.push(row)
    inserted = {
      id: PAIR_ID,
      user_id: row.user_id,
      partner_id: row.partner_id,
      course_id: row.course_id,
      status: row.status,
      paired_at: '2026-12-25T00:00:00.000Z',
      created_at: '2026-12-25T00:00:00.000Z',
    }
    return node
  }
  node.update = (row: Row) => {
    state.updates.push(row)
    updated = row
    return node
  }
  node.maybeSingle = async () => {
    if (table === 'users') return { data: state.partner, error: null }
    if (table === 'accountability_pairs') return { data: state.existing, error: null }
    return { data: null, error: null }
  }
  node.single = async () => {
    if (inserted) return { data: inserted, error: null }
    if (updated && state.pair) {
      return {
        data: { ...state.pair, ...updated },
        error: null,
      }
    }
    if (table === 'accountability_pairs') {
      return { data: state.pair, error: state.pair ? null : { code: 'PGRST116', message: 'missing' } }
    }
    return { data: null, error: { message: 'not found' } }
  }
  return node
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: AUTH_ID, email: 'session@example.com' } } }),
    },
  }),
}))

vi.mock('@/lib/supabase/admin', () => ({
  adminClient: {
    from: (table: string) => chain(table),
  },
}))

vi.mock('@/lib/auth/resolveCurrentUser', () => ({
  resolveCurrentUser: async () => state.profile,
}))

vi.mock('@/lib/notifications/create', () => ({
  createNotification: async () => undefined,
}))

import { POST as postInvite } from '@/app/api/accountability/invite/route'
import { PATCH as patchPair } from '@/app/api/accountability/[pairId]/route'
import { PATCH as acceptPair } from '@/app/api/accountability/[pairId]/accept/route'

function invite(body: unknown) {
  return postInvite(new Request('http://localhost/api/accountability/invite', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }))
}

function cancel() {
  return patchPair(
    new Request(`http://localhost/api/accountability/${PAIR_ID}`, { method: 'PATCH' }),
    { params: Promise.resolve({ pairId: PAIR_ID }) },
  )
}

function accept() {
  return acceptPair(
    new Request(`http://localhost/api/accountability/${PAIR_ID}/accept`, { method: 'PATCH' }),
    { params: Promise.resolve({ pairId: PAIR_ID }) },
  )
}

describe('accountability invite/accept/cancel key on public.users.id', () => {
  beforeEach(() => {
    state.profile = {
      id: PROFILE_ID,
      email: 'member@example.com',
      display_name: 'Member',
      full_name: 'Member Example',
    }
    state.partner = {
      id: PARTNER_ID,
      display_name: 'Pat',
      full_name: 'Pat Example',
      email: 'pat@example.com',
    }
    state.pair = {
      id: PAIR_ID,
      user_id: OTHER_ID,
      partner_id: PROFILE_ID,
      status: 'pending',
      course_id: 'course-1',
      paired_at: '2026-12-25T00:00:00.000Z',
      created_at: '2026-12-25T00:00:00.000Z',
    }
    state.existing = null
    state.ors = []
    state.inserts = []
    state.updates = []
    state.eqs = []
  })

  it('invite writes the public profile id, not the auth uid', async () => {
    const res = await invite({ partner_email: 'pat@example.com', course_id: 'course-1' })
    const body = await res.json() as { pair?: { user_id: string; partner_id: string } }

    expect(res.status).toBe(201)
    expect(state.inserts).toEqual([{
      user_id: PROFILE_ID,
      partner_id: PARTNER_ID,
      course_id: 'course-1',
      status: 'pending',
    }])
    expect(body.pair?.user_id).toBe(PROFILE_ID)
    expect(state.ors[0]).toContain(`user_id.eq.${PROFILE_ID}`)
    expect(state.ors[0]).toContain(`partner_id.eq.${PROFILE_ID}`)
    expect(state.ors[0]).not.toContain(AUTH_ID)
    expect(JSON.stringify(state.inserts)).not.toContain(AUTH_ID)
  })

  it('invite stays 401 when the profile cannot be resolved', async () => {
    state.profile = null
    const res = await invite({ partner_email: 'pat@example.com', course_id: 'course-1' })
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.inserts).toEqual([])
  })

  it('invite rejects the caller public email even when the session email drifted', async () => {
    const res = await invite({ partner_email: 'member@example.com', course_id: 'course-1' })
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: 'You cannot invite yourself' })
    expect(state.inserts).toEqual([])
  })

  it('invite rejects a partner row that is the caller public id', async () => {
    state.partner = {
      id: PROFILE_ID,
      display_name: 'Member',
      full_name: 'Member Example',
      email: 'other-alias@example.com',
    }
    const res = await invite({ partner_email: 'other-alias@example.com', course_id: 'course-1' })
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: 'You cannot invite yourself' })
    expect(state.inserts).toEqual([])
  })

  it('accept succeeds when partner_id is the public profile id', async () => {
    const res = await accept()
    expect(res.status).toBe(200)
    expect(state.updates).toEqual([{ status: 'active', paired_at: expect.any(String) }])
  })

  it('accept forbids a pair keyed only on the auth uid', async () => {
    state.pair = {
      id: PAIR_ID,
      user_id: OTHER_ID,
      partner_id: AUTH_ID,
      status: 'pending',
    }
    const res = await accept()
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Only the invited member can accept' })
    expect(state.updates).toEqual([])
  })

  it('cancel succeeds when the caller public id is on the pair', async () => {
    state.pair = {
      id: PAIR_ID,
      user_id: PROFILE_ID,
      partner_id: PARTNER_ID,
      status: 'pending',
    }
    const res = await cancel()
    expect(res.status).toBe(200)
    expect(state.updates).toEqual([{ status: 'inactive' }])
  })

  it('cancel forbids a pair keyed only on the auth uid', async () => {
    state.pair = {
      id: PAIR_ID,
      user_id: AUTH_ID,
      partner_id: PARTNER_ID,
      status: 'pending',
    }
    const res = await cancel()
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
    expect(state.updates).toEqual([])
  })

  it('route sources resolve the caller with resolveCurrentUser', () => {
    const files = [
      'app/api/accountability/invite/route.ts',
      'app/api/accountability/[pairId]/route.ts',
      'app/api/accountability/[pairId]/accept/route.ts',
    ]
    for (const file of files) {
      const source = readFileSync(resolve(__dirname, '../..', file), 'utf8')
      expect(source, file).toContain('resolveCurrentUser')
      expect(source, file).not.toContain('auth.getUser')
      expect(source, file).not.toMatch(/user\.id/)
    }
  })
})
