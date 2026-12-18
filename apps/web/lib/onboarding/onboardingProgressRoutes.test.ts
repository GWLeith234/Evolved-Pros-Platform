/**
 * PATCH /api/onboarding/step and /complete used to upsert public.users with
 * id = auth uid and onConflict: email. That rewrites a seeded profile's
 * primary key, and it inserts a second row when the auth id already has a
 * different email. These routes now resolve id-then-email and update that
 * public id, inserting only when neither row exists.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const AUTH_ID = '11111111-1111-4111-8111-111111111111'
const PUBLIC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const OTHER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const EMAIL = 'member@example.com'

type Row = {
  id: string
  email: string
  onboarding_step?: number
  onboarding_completed?: boolean
  tier?: string
  full_name?: string | null
  first_name?: string | null
  last_name?: string | null
  display_name?: string | null
  company?: string | null
}

const state = vi.hoisted(() => ({
  user: null as { id: string; email: string | null } | null,
  rows: [] as Row[],
  joins: [] as { email: string; user_id: string | null }[],
  lookupError: null as { code: string; message: string } | null,
}))

type Call = {
  action: 'select' | 'update' | 'insert'
  payload?: Record<string, unknown>
  filters: { column: string; value: string }[]
  limit?: number
}

function matches(row: Row, filters: Call['filters']): boolean {
  return filters.every(filter => (row as Record<string, unknown>)[filter.column] === filter.value)
}

function execute(table: string, call: Call): { data: unknown; error: unknown } {
  if (table !== 'users') return { data: null, error: null }
  if (call.action === 'select' && state.lookupError) {
    return { data: null, error: state.lookupError }
  }
  if (call.action === 'select') {
    let found = state.rows.filter(row => matches(row, call.filters))
    if (call.limit) found = found.slice(0, call.limit)
    return { data: found.map(row => ({ ...row })), error: null }
  }
  if (call.action === 'update') {
    const found = state.rows.filter(row => matches(row, call.filters))
    for (const row of found) Object.assign(row, call.payload)
    return { data: found.map(row => ({ id: row.id })), error: null }
  }
  const payload = call.payload as Row
  if (state.rows.some(row => row.id === payload.id || row.email === payload.email)) {
    return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "users_email_key"' } }
  }
  state.rows.push({ ...payload })
  return { data: [{ id: payload.id }], error: null }
}

function chain(table: string) {
  const call: Call = { action: 'select', filters: [] }
  const node: Record<string, unknown> = {}
  node.select = () => node
  node.eq = (column: string, value: string) => {
    call.filters.push({ column, value })
    return node
  }
  node.limit = (count: number) => {
    call.limit = count
    return node
  }
  node.update = (payload: Record<string, unknown>) => {
    call.action = 'update'
    call.payload = payload
    return node
  }
  node.insert = (payload: Record<string, unknown>) => {
    call.action = 'insert'
    call.payload = payload
    return node
  }
  node.upsert = () => {
    throw new Error('upsert is not used for onboarding progress')
  }
  node.then = (
    onFulfilled: (value: { data: unknown; error: unknown }) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise.resolve(execute(table, call)).then(onFulfilled, onRejected)
  return node
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
  }),
}))

vi.mock('@/lib/supabase/admin', () => ({
  adminClient: { from: (table: string) => chain(table) },
}))

vi.mock('@/lib/crm/join', () => ({
  displayNameFromEmail: () => 'New member',
  upsertJoinProspect: async (_db: unknown, write: { email: string; user_id: string | null }) => {
    state.joins.push(write)
    return { kind: 'exists', addedTags: [] }
  },
  notifyJoinIfNew: async () => ({ notified: 0 }),
}))

import { PATCH as patchStep } from '@/app/api/onboarding/step/route'
import { PATCH as completeOnboarding } from '@/app/api/onboarding/complete/route'
import { readOnboardingProfile } from '@/lib/onboarding/saveOnboardingProgress'

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/onboarding/step', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('onboarding progress routes', () => {
  beforeEach(() => {
    state.user = { id: AUTH_ID, email: EMAIL }
    state.rows = []
    state.joins = []
    state.lookupError = null
  })

  it('returns 401 and does not write when the session has no email', async () => {
    state.user = { id: AUTH_ID, email: null }
    const res = await patchStep(jsonRequest({ step: 2 }))
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.rows).toEqual([])
  })

  it('rejects a step that is not an integer from 1 to 5', async () => {
    const res = await patchStep(jsonRequest({ step: 1.5 }))
    expect(res.status).toBe(422)
    expect(state.rows).toEqual([])
  })

  it('inserts one row for a new member and does not copy billing fields', async () => {
    const res = await patchStep(jsonRequest({ step: 2 }))
    expect(res.status).toBe(200)
    expect(state.rows).toEqual([{ id: AUTH_ID, email: EMAIL, onboarding_step: 2 }])
  })

  it('updates the email-matched profile and leaves its id in place', async () => {
    state.rows = [{ id: PUBLIC_ID, email: EMAIL, tier: 'pro', full_name: 'Ada Member' }]
    const res = await completeOnboarding()
    expect(res.status).toBe(200)
    expect(state.rows).toEqual([
      {
        id: PUBLIC_ID,
        email: EMAIL,
        tier: 'pro',
        full_name: 'Ada Member',
        onboarding_step: 5,
        onboarding_completed: true,
      },
    ])
    expect(state.joins).toEqual([{ email: EMAIL, user_id: PUBLIC_ID, full_name: 'Ada Member' }])
    expect(JSON.stringify(state.rows)).not.toContain('"id":"' + AUTH_ID + '"')
  })

  it('updates the auth-id row and does not touch a different email-matched profile', async () => {
    state.rows = [
      { id: AUTH_ID, email: 'old@example.com', tier: 'community' },
      { id: PUBLIC_ID, email: EMAIL, tier: 'pro' },
    ]
    const res = await patchStep(jsonRequest({ step: 3 }))
    expect(res.status).toBe(200)
    expect(state.rows[0]).toMatchObject({ id: AUTH_ID, email: 'old@example.com', onboarding_step: 3 })
    expect(state.rows[1]).toEqual({ id: PUBLIC_ID, email: EMAIL, tier: 'pro' })
  })

  it('does not write when two profiles share the session email', async () => {
    state.rows = [
      { id: PUBLIC_ID, email: EMAIL },
      { id: OTHER_ID, email: EMAIL },
    ]
    const res = await patchStep(jsonRequest({ step: 2 }))
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Could not save your progress.' })
    expect(state.rows).toEqual([
      { id: PUBLIC_ID, email: EMAIL },
      { id: OTHER_ID, email: EMAIL },
    ])
  })

  it('reads the same public profile the write will update', async () => {
    state.rows = [
      { id: AUTH_ID, email: 'old@example.com', onboarding_step: 1, onboarding_completed: false },
      {
        id: PUBLIC_ID,
        email: EMAIL,
        onboarding_step: 4,
        onboarding_completed: true,
        full_name: 'Other member',
      },
    ]
    const profile = await readOnboardingProfile({ id: AUTH_ID, email: EMAIL })
    expect(profile).toMatchObject({ onboarding_step: 1, onboarding_completed: false })
  })

  it('reads the email-matched profile when the auth id has no row', async () => {
    state.rows = [
      {
        id: PUBLIC_ID,
        email: EMAIL,
        onboarding_step: 2,
        onboarding_completed: false,
        display_name: 'Ada',
      },
    ]
    const profile = await readOnboardingProfile({ id: AUTH_ID, email: EMAIL })
    expect(profile).toMatchObject({
      onboarding_step: 2,
      onboarding_completed: false,
      display_name: 'Ada',
    })
  })

  it('does not insert when the profile lookup fails', async () => {
    state.lookupError = { code: 'XX000', message: 'db down' }
    const res = await patchStep(jsonRequest({ step: 2 }))
    expect(res.status).toBe(500)
    expect(state.rows).toEqual([])
  })
})
