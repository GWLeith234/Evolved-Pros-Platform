/**
 * Lesson notes, post like/react, and event RSVP/register used to look up
 * public.users by email in the handler, then fall back to the auth uid when
 * that row was missing. public.users.id is the id stored on those tables.
 * These handlers now take it from resolveCurrentUser and 401 when that misses.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const AUTH_ID = '11111111-1111-4111-8111-111111111111'
const PUBLIC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const LESSON_ID = 'lesson-1'
const POST_ID = 'post-1'
const EVENT_ID = 'event-1'
const NOTES_AT = '2026-12-01T00:00:00.000Z'

type Filter = { column: string; value: unknown }
type Call = {
  table: string
  action: string
  filters: Filter[]
  payload: unknown
  terminal: 'then' | 'single' | 'maybe'
}
type Profile = {
  id: string
  email: string | null
  display_name: string | null
  full_name: string | null
  tier: string | null
  points: number
}

const state = vi.hoisted(() => ({
  authUser: null as { id: string; email: string | null } | null,
  profile: null as Profile | null,
  calls: [] as Call[],
  reactionRows: [] as Array<{ reaction_type: string }>,
}))

function resultFor(call: Call): { data: unknown; error: null } {
  if (call.table === 'users') return { data: null, error: null }
  if (call.table === 'lesson_progress') {
    return { data: { notes: 'ship it', updated_at: NOTES_AT }, error: null }
  }
  if (call.table === 'posts') {
    if (call.action === 'select') {
      return { data: { like_count: 3, author_id: 'author-1' }, error: null }
    }
    return { data: null, error: null }
  }
  if (call.table === 'post_likes') {
    if (call.terminal === 'maybe') {
      return { data: { post_id: POST_ID, reaction_type: 'heart' }, error: null }
    }
    if (call.action === 'select') return { data: [{ reaction_type: 'clap' }], error: null }
    return { data: null, error: null }
  }
  if (call.table === 'post_reactions') {
    if (call.action === 'select') return { data: state.reactionRows, error: null }
    return { data: null, error: null }
  }
  if (call.table === 'events') {
    return {
      data: {
        id: EVENT_ID,
        title: 'Live room',
        description: 'A room',
        event_type: 'virtual',
        starts_at: '2099-01-01T00:00:00.000Z',
        ends_at: '2099-01-01T01:00:00.000Z',
        zoom_url: null,
        required_tier: null,
        registration_count: 4,
        is_published: true,
        attending_count: 4,
      },
      error: null,
    }
  }
  if (call.table === 'event_rsvps') {
    if (call.action === 'insert' || call.action === 'delete') {
      return { data: [{ event_id: EVENT_ID }], error: null }
    }
    return { data: null, error: null }
  }
  if (call.table === 'notifications') return { data: null, error: null }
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
  node.upsert = (payload: unknown) => {
    call.action = 'upsert'
    call.payload = payload
    return node
  }
  node.delete = () => {
    call.action = 'delete'
    return node
  }
  node.single = () => {
    call.terminal = 'single'
    return Promise.resolve(resultFor(call))
  }
  node.maybeSingle = () => {
    call.terminal = 'maybe'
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
    rpc: async (fn: string, args: unknown) => {
      state.calls.push({ table: 'rpc', action: fn, filters: [], payload: args, terminal: 'then' })
      return { data: 5, error: null }
    },
  },
}))

vi.mock('@/lib/auth/resolveCurrentUser', () => ({
  resolveCurrentUser: async () => state.profile,
}))

vi.mock('@/lib/notifications/create', () => ({
  notifyLike: async () => undefined,
}))

vi.mock('@/lib/resend/emails/event-confirmation', () => ({
  sendEventConfirmationEmail: vi.fn(() => Promise.resolve()),
}))

import { GET as getNotes, PATCH as patchNotes } from '@/app/api/lessons/[lessonId]/notes/route'
import { POST as postLike } from '@/app/api/posts/[postId]/like/route'
import { POST as postReact, DELETE as deleteReact } from '@/app/api/posts/[postId]/react/route'
import { POST as postRsvp, DELETE as deleteRsvp } from '@/app/api/events/[eventId]/rsvp/route'
import { POST as postRegister, DELETE as deleteRegister } from '@/app/api/events/[eventId]/register/route'

function signedIn() {
  state.authUser = { id: AUTH_ID, email: 'member@example.com' }
  state.profile = {
    id: PUBLIC_ID,
    email: 'member@example.com',
    display_name: 'Member',
    full_name: 'Member Name',
    tier: 'community',
    points: 10,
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

describe('lesson notes use the public profile id', () => {
  beforeEach(() => {
    signedIn()
    state.calls = []
    state.reactionRows = []
  })

  it('returns 401 when there is no signed-in profile', async () => {
    state.authUser = null
    state.profile = null
    const loaded = await getNotes(new Request('http://localhost/api/lessons/lesson-1/notes'), { params: Promise.resolve({ lessonId: LESSON_ID }) })
    const saved = await patchNotes(
      jsonRequest('http://localhost/api/lessons/lesson-1/notes', 'PATCH', { notes: 'nope' }),
      { params: Promise.resolve({ lessonId: LESSON_ID }) },
    )
    expect(loaded.status).toBe(401)
    expect(await loaded.json()).toEqual({ error: 'Unauthorized' })
    expect(saved.status).toBe(401)
    expect(await saved.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('reads and saves notes under the public profile id', async () => {
    const loaded = await getNotes(new Request('http://localhost/api/lessons/lesson-1/notes'), { params: Promise.resolve({ lessonId: LESSON_ID }) })
    expect(loaded.status).toBe(200)
    expect(await loaded.json()).toEqual({ notes: 'ship it', updatedAt: NOTES_AT })
    expect(state.calls[0]?.filters).toEqual([
      { column: 'user_id', value: PUBLIC_ID },
      { column: 'lesson_id', value: LESSON_ID },
    ])

    state.calls = []
    const saved = await patchNotes(
      jsonRequest('http://localhost/api/lessons/lesson-1/notes', 'PATCH', { notes: 'ship it' }),
      { params: Promise.resolve({ lessonId: LESSON_ID }) },
    )
    expect(saved.status).toBe(200)
    expect(await saved.json()).toEqual({ notes: 'ship it', updatedAt: NOTES_AT })
    const upsert = state.calls.find(call => call.action === 'upsert')
    expect(upsert?.payload).toMatchObject({
      user_id: PUBLIC_ID,
      lesson_id: LESSON_ID,
      notes: 'ship it',
    })
    assertNoAuthId()
  })

  it('returns 401 when the profile lookup misses and does not write the auth id', async () => {
    state.authUser = { id: AUTH_ID, email: 'member@example.com' }
    state.profile = null
    const loaded = await getNotes(new Request('http://localhost/api/lessons/lesson-1/notes'), { params: Promise.resolve({ lessonId: LESSON_ID }) })
    const saved = await patchNotes(
      jsonRequest('http://localhost/api/lessons/lesson-1/notes', 'PATCH', { notes: 'drift' }),
      { params: Promise.resolve({ lessonId: LESSON_ID }) },
    )
    expect(loaded.status).toBe(401)
    expect(saved.status).toBe(401)
    expect(state.calls).toEqual([])
    assertNoAuthId()
  })
})

describe('post like uses the public profile id', () => {
  beforeEach(() => {
    signedIn()
    state.calls = []
    state.reactionRows = []
  })

  it('returns 401 when there is no signed-in profile', async () => {
    state.authUser = null
    state.profile = null
    const res = await postLike(
      jsonRequest(`http://localhost/api/posts/${POST_ID}/like`, 'POST', { reaction_type: 'heart' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('toggles a like under the public profile id', async () => {
    const res = await postLike(
      jsonRequest(`http://localhost/api/posts/${POST_ID}/like`, 'POST', { reaction_type: 'heart' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      liked: false,
      likeCount: 2,
      myReaction: null,
      reactions: [{ type: 'clap', count: 1 }],
    })
    const removed = state.calls.find(call => call.table === 'post_likes' && call.action === 'delete')
    expect(removed?.filters).toEqual([
      { column: 'post_id', value: POST_ID },
      { column: 'user_id', value: PUBLIC_ID },
    ])
    assertNoAuthId()
  })

  it('returns 401 when the profile lookup misses and does not write the auth id', async () => {
    state.authUser = { id: AUTH_ID, email: 'member@example.com' }
    state.profile = null
    const res = await postLike(
      jsonRequest(`http://localhost/api/posts/${POST_ID}/like`, 'POST', { reaction_type: 'heart' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(401)
    expect(state.calls).toEqual([])
    assertNoAuthId()
  })
})

describe('post react uses the public profile id', () => {
  beforeEach(() => {
    signedIn()
    state.calls = []
    state.reactionRows = [{ reaction_type: 'fire' }]
  })

  it('returns 401 when there is no signed-in profile', async () => {
    state.authUser = null
    state.profile = null
    const saved = await postReact(
      jsonRequest(`http://localhost/api/posts/${POST_ID}/react`, 'POST', { emoji: 'fire' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    const removed = await deleteReact(
      new Request(`http://localhost/api/posts/${POST_ID}/react`, { method: 'DELETE' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(saved.status).toBe(401)
    expect(removed.status).toBe(401)
    expect(await saved.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('saves and removes a reaction under the public profile id', async () => {
    const saved = await postReact(
      jsonRequest(`http://localhost/api/posts/${POST_ID}/react`, 'POST', { emoji: 'fire' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(saved.status).toBe(200)
    expect(await saved.json()).toEqual({
      ok: true,
      counts: { fire: 1, hundred: 0, hands: 0, heart: 0, mindblown: 0 },
    })
    const upsert = state.calls.find(call => call.action === 'upsert')
    expect(upsert?.payload).toMatchObject({
      user_id: PUBLIC_ID,
      post_id: POST_ID,
      reaction_type: 'fire',
    })

    state.calls = []
    state.reactionRows = []
    const removed = await deleteReact(
      new Request(`http://localhost/api/posts/${POST_ID}/react`, { method: 'DELETE' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(removed.status).toBe(200)
    expect(await removed.json()).toEqual({
      ok: true,
      counts: { fire: 0, hundred: 0, hands: 0, heart: 0, mindblown: 0 },
    })
    const deleted = state.calls.find(call => call.action === 'delete')
    expect(deleted?.filters).toEqual([
      { column: 'user_id', value: PUBLIC_ID },
      { column: 'post_id', value: POST_ID },
    ])
    assertNoAuthId()
  })

  it('returns 401 when the profile lookup misses and does not write the auth id', async () => {
    state.authUser = { id: AUTH_ID, email: 'member@example.com' }
    state.profile = null
    const saved = await postReact(
      jsonRequest(`http://localhost/api/posts/${POST_ID}/react`, 'POST', { emoji: 'fire' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    const removed = await deleteReact(
      new Request(`http://localhost/api/posts/${POST_ID}/react`, { method: 'DELETE' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(saved.status).toBe(401)
    expect(removed.status).toBe(401)
    expect(await saved.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
    assertNoAuthId()
  })
})

describe('event RSVP uses the public profile id', () => {
  beforeEach(() => {
    signedIn()
    state.calls = []
    state.reactionRows = []
  })

  it('returns 401 when there is no signed-in profile', async () => {
    state.authUser = null
    state.profile = null
    const saved = await postRsvp(
      new Request(`http://localhost/api/events/${EVENT_ID}/rsvp`, { method: 'POST' }),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    )
    const removed = await deleteRsvp(
      new Request(`http://localhost/api/events/${EVENT_ID}/rsvp`, { method: 'DELETE' }),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    )
    expect(saved.status).toBe(401)
    expect(removed.status).toBe(401)
    expect(await saved.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('saves and removes an RSVP under the public profile id', async () => {
    const saved = await postRsvp(
      new Request(`http://localhost/api/events/${EVENT_ID}/rsvp`, { method: 'POST' }),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    )
    expect(saved.status).toBe(200)
    expect(await saved.json()).toEqual({ ok: true, attending_count: 4 })
    const upsert = state.calls.find(call => call.action === 'upsert')
    expect(upsert?.payload).toEqual({ user_id: PUBLIC_ID, event_id: EVENT_ID })

    state.calls = []
    const removed = await deleteRsvp(
      new Request(`http://localhost/api/events/${EVENT_ID}/rsvp`, { method: 'DELETE' }),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    )
    expect(removed.status).toBe(200)
    expect(await removed.json()).toEqual({ ok: true, attending_count: 4 })
    const deleted = state.calls.find(call => call.action === 'delete')
    expect(deleted?.filters).toEqual([
      { column: 'user_id', value: PUBLIC_ID },
      { column: 'event_id', value: EVENT_ID },
    ])
    assertNoAuthId()
  })

  it('returns 401 when the profile lookup misses and does not write the auth id', async () => {
    state.authUser = { id: AUTH_ID, email: 'member@example.com' }
    state.profile = null
    const saved = await postRsvp(
      new Request(`http://localhost/api/events/${EVENT_ID}/rsvp`, { method: 'POST' }),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    )
    expect(saved.status).toBe(401)
    expect(state.calls).toEqual([])
    assertNoAuthId()
  })
})

describe('event registration uses the public profile id', () => {
  beforeEach(() => {
    signedIn()
    state.calls = []
    state.reactionRows = []
  })

  it('returns 401 when there is no signed-in profile', async () => {
    state.authUser = null
    state.profile = null
    const saved = await postRegister(
      new Request(`http://localhost/api/events/${EVENT_ID}/register`, { method: 'POST' }),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    )
    const removed = await deleteRegister(
      new Request(`http://localhost/api/events/${EVENT_ID}/register`, { method: 'DELETE' }),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    )
    expect(saved.status).toBe(401)
    expect(removed.status).toBe(401)
    expect(await saved.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('registers and unregisters under the public profile id', async () => {
    const saved = await postRegister(
      new Request(`http://localhost/api/events/${EVENT_ID}/register`, { method: 'POST' }),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    )
    expect(saved.status).toBe(200)
    expect(await saved.json()).toEqual({ registered: true, registrationCount: 5 })
    const inserted = state.calls.find(call => call.table === 'event_rsvps' && call.action === 'insert')
    expect(inserted?.payload).toEqual({ event_id: EVENT_ID, user_id: PUBLIC_ID })
    const points = state.calls.find(call => call.table === 'users' && call.action === 'update')
    expect(points?.payload).toEqual({ points: 35 })
    expect(points?.filters).toEqual([{ column: 'id', value: PUBLIC_ID }])

    state.calls = []
    const removed = await deleteRegister(
      new Request(`http://localhost/api/events/${EVENT_ID}/register`, { method: 'DELETE' }),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    )
    expect(removed.status).toBe(200)
    expect(await removed.json()).toEqual({ registered: false, registrationCount: 5 })
    const deleted = state.calls.find(call => call.table === 'event_rsvps' && call.action === 'delete')
    expect(deleted?.filters).toEqual([
      { column: 'event_id', value: EVENT_ID },
      { column: 'user_id', value: PUBLIC_ID },
    ])
    assertNoAuthId()
  })

  it('returns 401 when the profile lookup misses and does not write the auth id', async () => {
    state.authUser = { id: AUTH_ID, email: 'member@example.com' }
    state.profile = null
    const saved = await postRegister(
      new Request(`http://localhost/api/events/${EVENT_ID}/register`, { method: 'POST' }),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    )
    const removed = await deleteRegister(
      new Request(`http://localhost/api/events/${EVENT_ID}/register`, { method: 'DELETE' }),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    )
    expect(saved.status).toBe(401)
    expect(removed.status).toBe(401)
    expect(state.calls).toEqual([])
    assertNoAuthId()
  })
})
