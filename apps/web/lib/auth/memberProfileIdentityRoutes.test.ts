/**
 * Media comments, onboarding profile, and user/me used to look up
 * public.users by the session email. public.users.id is the id those
 * writes and reads should use. These handlers now take it from
 * resolveCurrentUser and 401 when that misses.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const AUTH_ID = '11111111-1111-4111-8111-111111111111'
const PUBLIC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const STORY_ID = 'story-1'
const CREATED_AT = '2026-12-15T00:00:00.000Z'

type Filter = { column: string; value: unknown }
type Call = {
  table: string
  action: string
  filters: Filter[]
  payload: unknown
  terminal: 'then' | 'single'
}
type Profile = {
  id: string
  email: string | null
  display_name: string | null
  full_name: string | null
  avatar_url: string | null
}

const STORED_ROW = {
  id: PUBLIC_ID,
  email: 'member@example.com',
  display_name: 'Member',
  full_name: 'Member Name',
  avatar_url: null,
  tier: 'pro',
}

const state = vi.hoisted(() => ({
  authUser: null as { id: string; email: string | null } | null,
  profile: null as Profile | null,
  calls: [] as Call[],
}))

function resultFor(call: Call): { data: unknown; error: null } {
  if (call.table === 'story_comments' && call.action === 'insert') {
    const payload = call.payload as { story_id?: string; body?: string }
    return {
      data: {
        id: 'comment-1',
        story_id: payload.story_id,
        body: payload.body,
        created_at: CREATED_AT,
      },
      error: null,
    }
  }
  if (call.table === 'users') return { data: STORED_ROW, error: null }
  throw new Error(`unexpected ${call.table} ${call.action}`)
}

function chain(table: string) {
  const call: Call = { table, action: 'select', filters: [], payload: undefined, terminal: 'then' }
  state.calls.push(call)
  const node: Record<string, unknown> = {}
  const back = () => node
  node.select = back
  node.eq = (column: string, value: unknown) => {
    call.filters.push({ column, value })
    return node
  }
  node.insert = (payload: unknown) => {
    call.action = 'insert'
    call.payload = payload
    return node
  }
  node.update = (payload: unknown) => {
    call.action = 'update'
    call.payload = payload
    return node
  }
  node.single = () => {
    call.terminal = 'single'
    return Promise.resolve(resultFor(call))
  }
  node.then = (
    onFulfilled: (value: { data: unknown; error: null }) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise.resolve(resultFor(call)).then(onFulfilled, onRejected)
  return node
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: state.authUser } }) },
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

import { POST as postComment } from '@/app/api/media/comments/route'
import { PATCH as patchOnboarding } from '@/app/api/onboarding/profile/route'
import { GET as getMe, PATCH as patchMe } from '@/app/api/user/me/route'

function signedIn() {
  state.authUser = { id: AUTH_ID, email: 'member@example.com' }
  state.profile = {
    id: PUBLIC_ID,
    email: 'member@example.com',
    display_name: 'Member',
    full_name: 'Member Name',
    avatar_url: null,
  }
}

function jsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

function assertNoAuthId() {
  expect(JSON.stringify(state.calls)).not.toContain(AUTH_ID)
}

describe('media comments use the public profile id', () => {
  beforeEach(() => {
    signedIn()
    state.calls = []
  })

  it('returns 401 when there is no signed-in profile', async () => {
    state.authUser = null
    state.profile = null
    const res = await postComment(
      jsonRequest('http://localhost/api/media/comments', 'POST', { story_id: STORY_ID, body: 'hello' }),
    )
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('posts a comment under the public profile id', async () => {
    const res = await postComment(
      jsonRequest('http://localhost/api/media/comments', 'POST', { story_id: STORY_ID, body: 'hello' }),
    )
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({
      comment: {
        id: 'comment-1',
        storyId: STORY_ID,
        body: 'hello',
        createdAt: CREATED_AT,
        author: { display_name: 'Member Name', avatar_url: null },
      },
    })
    const inserted = state.calls.find(call => call.table === 'story_comments' && call.action === 'insert')
    expect(inserted?.payload).toEqual({ story_id: STORY_ID, user_id: PUBLIC_ID, body: 'hello' })
    expect(state.calls.some(call => call.table === 'users')).toBe(false)
    assertNoAuthId()
  })

  it('returns 401 when the profile lookup misses and does not write the auth id', async () => {
    state.authUser = { id: AUTH_ID, email: 'member@example.com' }
    state.profile = null
    const res = await postComment(
      jsonRequest('http://localhost/api/media/comments', 'POST', { story_id: STORY_ID, body: 'drift' }),
    )
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
    assertNoAuthId()
  })
})

describe('onboarding profile uses the public profile id', () => {
  beforeEach(() => {
    signedIn()
    state.calls = []
  })

  it('returns 401 when there is no signed-in profile', async () => {
    state.authUser = null
    state.profile = null
    const res = await patchOnboarding(
      jsonRequest('http://localhost/api/onboarding/profile', 'PATCH', { display_name: 'Ada' }),
    )
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('updates the public profile id and ignores a body email or id', async () => {
    state.profile = { ...state.profile!, email: null }
    const res = await patchOnboarding(
      jsonRequest('http://localhost/api/onboarding/profile', 'PATCH', {
        id: AUTH_ID,
        email: 'other@example.com',
        display_name: 'Ada',
      }),
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    const updated = state.calls.find(call => call.table === 'users' && call.action === 'update')
    expect(updated?.payload).toEqual({ display_name: 'Ada' })
    expect(updated?.filters).toEqual([{ column: 'id', value: PUBLIC_ID }])
    assertNoAuthId()
  })

  it('returns 401 when the profile lookup misses and does not write the auth id', async () => {
    state.authUser = { id: AUTH_ID, email: 'member@example.com' }
    state.profile = null
    const res = await patchOnboarding(
      jsonRequest('http://localhost/api/onboarding/profile', 'PATCH', {
        email: 'other@example.com',
        display_name: 'Ada',
      }),
    )
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
    assertNoAuthId()
  })
})

describe('user/me uses the public profile id', () => {
  beforeEach(() => {
    signedIn()
    state.calls = []
  })

  it('returns 401 when there is no signed-in profile', async () => {
    state.authUser = null
    state.profile = null
    const res = await getMe()
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('reads the stored row by the public profile id', async () => {
    state.profile = { ...state.profile!, email: null }
    const res = await getMe()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual(STORED_ROW)
    const read = state.calls.find(call => call.table === 'users' && call.action === 'select')
    expect(read?.filters).toEqual([{ column: 'id', value: PUBLIC_ID }])
    assertNoAuthId()
  })

  it('updates the public profile id and ignores a body email or id', async () => {
    const res = await patchMe(
      jsonRequest('http://localhost/api/user/me', 'PATCH', {
        id: AUTH_ID,
        email: 'other@example.com',
        display_name: 'Ada',
      }),
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual(STORED_ROW)
    const updated = state.calls.find(call => call.table === 'users' && call.action === 'update')
    expect(updated?.payload).toEqual({ display_name: 'Ada' })
    expect(updated?.filters).toEqual([{ column: 'id', value: PUBLIC_ID }])
    assertNoAuthId()
  })

  it('returns 401 when the profile lookup misses and does not write the auth id', async () => {
    state.authUser = { id: AUTH_ID, email: 'member@example.com' }
    state.profile = null
    const got = await getMe()
    expect(got.status).toBe(401)
    const patched = await patchMe(
      jsonRequest('http://localhost/api/user/me', 'PATCH', {
        email: 'other@example.com',
        display_name: 'Ada',
      }),
    )
    expect(patched.status).toBe(401)
    expect(await patched.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
    assertNoAuthId()
  })
})
