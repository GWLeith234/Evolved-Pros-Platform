/**
 * Post bookmark, reply, and delete used to look up public.users by email
 * in the handler. Bookmark then fell back to the auth uid when that row
 * was missing. public.users.id is the id stored on those tables.
 * These handlers now take it from resolveCurrentUser and 401 when that misses.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const AUTH_ID = '11111111-1111-4111-8111-111111111111'
const PUBLIC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const OTHER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const POST_ID = 'post-1'
const CREATED_AT = '2026-12-15T00:00:00.000Z'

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
  role: string
  points: number
}
type NotifyArgs = {
  postAuthorId: string
  replyAuthorId: string
  replyAuthorName: string
  channelSlug: string
  postId: string
  replySnippet: string
}

const state = vi.hoisted(() => ({
  authUser: null as { id: string; email: string | null } | null,
  profile: null as Profile | null,
  calls: [] as Call[],
  notifies: [] as NotifyArgs[],
  bookmarked: false,
  postAuthorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  replyCount: 2,
}))

function resultFor(call: Call): { data: unknown; error: null } {
  if (call.table === 'post_bookmarks') {
    if (call.action === 'select') {
      return { data: state.bookmarked ? { post_id: POST_ID } : null, error: null }
    }
    return { data: null, error: null }
  }
  if (call.table === 'posts') {
    if (call.action === 'select') {
      return {
        data: {
          author_id: state.postAuthorId,
          reply_count: state.replyCount,
          channels: { slug: 'wins' },
        },
        error: null,
      }
    }
    return { data: null, error: null }
  }
  if (call.table === 'replies' && call.action === 'insert') {
    const body = (call.payload as { body?: string } | undefined)?.body ?? ''
    return {
      data: {
        id: 'reply-1',
        post_id: POST_ID,
        body,
        created_at: CREATED_AT,
        media_url: null,
        media_kind: null,
        media_width: null,
        media_height: null,
        users: {
          id: PUBLIC_ID,
          display_name: 'Member',
          full_name: 'Member Name',
          avatar_url: null,
        },
      },
      error: null,
    }
  }
  if (call.table === 'users') return { data: null, error: null }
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
  node.delete = () => {
    call.action = 'delete'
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

vi.mock('@/lib/notifications/create', () => ({
  notifyReply: async (params: NotifyArgs) => {
    state.notifies.push(params)
  },
}))

import { POST as postBookmark } from '@/app/api/posts/[postId]/bookmark/route'
import { POST as postReply } from '@/app/api/posts/[postId]/replies/route'
import { DELETE as deletePost } from '@/app/api/posts/[postId]/route'

function signedIn(role = 'member') {
  state.authUser = { id: AUTH_ID, email: 'member@example.com' }
  state.profile = {
    id: PUBLIC_ID,
    email: 'member@example.com',
    display_name: 'Member',
    full_name: 'Member Name',
    role,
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
  expect(JSON.stringify({ calls: state.calls, notifies: state.notifies })).not.toContain(AUTH_ID)
}

describe('post bookmark uses the public profile id', () => {
  beforeEach(() => {
    signedIn()
    state.calls = []
    state.notifies = []
    state.bookmarked = false
    state.postAuthorId = PUBLIC_ID
    state.replyCount = 2
  })

  it('returns 401 when there is no signed-in profile', async () => {
    state.authUser = null
    state.profile = null
    const res = await postBookmark(
      new Request(`http://localhost/api/posts/${POST_ID}/bookmark`, { method: 'POST' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('saves and removes a bookmark under the public profile id', async () => {
    const saved = await postBookmark(
      new Request(`http://localhost/api/posts/${POST_ID}/bookmark`, { method: 'POST' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(saved.status).toBe(200)
    expect(await saved.json()).toEqual({ bookmarked: true })
    const lookup = state.calls.find(call => call.table === 'post_bookmarks' && call.action === 'select')
    expect(lookup?.filters).toEqual([
      { column: 'post_id', value: POST_ID },
      { column: 'user_id', value: PUBLIC_ID },
    ])
    const inserted = state.calls.find(call => call.table === 'post_bookmarks' && call.action === 'insert')
    expect(inserted?.payload).toEqual({ post_id: POST_ID, user_id: PUBLIC_ID })

    state.calls = []
    state.bookmarked = true
    const removed = await postBookmark(
      new Request(`http://localhost/api/posts/${POST_ID}/bookmark`, { method: 'POST' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(removed.status).toBe(200)
    expect(await removed.json()).toEqual({ bookmarked: false })
    const deleted = state.calls.find(call => call.table === 'post_bookmarks' && call.action === 'delete')
    expect(deleted?.filters).toEqual([
      { column: 'post_id', value: POST_ID },
      { column: 'user_id', value: PUBLIC_ID },
    ])
    assertNoAuthId()
  })

  it('returns 401 when the profile lookup misses and does not write the auth id', async () => {
    state.authUser = { id: AUTH_ID, email: 'member@example.com' }
    state.profile = null
    const res = await postBookmark(
      new Request(`http://localhost/api/posts/${POST_ID}/bookmark`, { method: 'POST' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
    assertNoAuthId()
  })
})

describe('post reply uses the public profile id', () => {
  beforeEach(() => {
    signedIn()
    state.calls = []
    state.notifies = []
    state.bookmarked = false
    state.postAuthorId = OTHER_ID
    state.replyCount = 2
  })

  it('returns 401 when there is no signed-in profile', async () => {
    state.authUser = null
    state.profile = null
    const res = await postReply(
      jsonRequest(`http://localhost/api/posts/${POST_ID}/replies`, 'POST', { body: 'nice work' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('creates a reply under the public profile id', async () => {
    const res = await postReply(
      jsonRequest(`http://localhost/api/posts/${POST_ID}/replies`, 'POST', { body: 'nice work' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({
      id: 'reply-1',
      postId: POST_ID,
      body: 'nice work',
      createdAt: CREATED_AT,
      media: null,
      author: {
        id: PUBLIC_ID,
        displayName: 'Member Name',
        avatarUrl: null,
      },
    })
    const inserted = state.calls.find(call => call.table === 'replies' && call.action === 'insert')
    expect(inserted?.payload).toEqual({
      post_id: POST_ID,
      author_id: PUBLIC_ID,
      body: 'nice work',
    })
    const points = state.calls.find(call => call.table === 'users' && call.action === 'update')
    expect(points?.payload).toEqual({ points: 15 })
    expect(points?.filters).toEqual([{ column: 'id', value: PUBLIC_ID }])
    const counted = state.calls.find(call => call.table === 'posts' && call.action === 'update')
    expect(counted?.payload).toEqual({ reply_count: 3 })
    expect(state.notifies).toEqual([
      {
        postAuthorId: OTHER_ID,
        replyAuthorId: PUBLIC_ID,
        replyAuthorName: 'Member',
        channelSlug: 'wins',
        postId: POST_ID,
        replySnippet: 'nice work',
      },
    ])
    assertNoAuthId()
  })

  it('returns 401 when the profile lookup misses and does not write the auth id', async () => {
    state.authUser = { id: AUTH_ID, email: 'member@example.com' }
    state.profile = null
    const res = await postReply(
      jsonRequest(`http://localhost/api/posts/${POST_ID}/replies`, 'POST', { body: 'drift' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
    expect(state.notifies).toEqual([])
    assertNoAuthId()
  })
})

describe('post delete uses the public profile id', () => {
  beforeEach(() => {
    signedIn()
    state.calls = []
    state.notifies = []
    state.bookmarked = false
    state.postAuthorId = PUBLIC_ID
    state.replyCount = 2
  })

  it('returns 401 when there is no signed-in profile', async () => {
    state.authUser = null
    state.profile = null
    const res = await deletePost(
      new Request(`http://localhost/api/posts/${POST_ID}`, { method: 'DELETE' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
  })

  it('deletes the caller\'s post under the public profile id', async () => {
    const res = await deletePost(
      new Request(`http://localhost/api/posts/${POST_ID}`, { method: 'DELETE' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(204)
    const deleted = state.calls.find(call => call.table === 'posts' && call.action === 'delete')
    expect(deleted?.filters).toEqual([{ column: 'id', value: POST_ID }])
    assertNoAuthId()
  })

  it('refuses a member whose public id is not the author, including when the author id is the auth uid', async () => {
    state.postAuthorId = AUTH_ID
    const res = await deletePost(
      new Request(`http://localhost/api/posts/${POST_ID}`, { method: 'DELETE' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'Forbidden' })
    expect(state.calls.some(call => call.action === 'delete')).toBe(false)
  })

  it('lets an admin delete a post they did not author', async () => {
    signedIn('admin')
    state.postAuthorId = OTHER_ID
    const res = await deletePost(
      new Request(`http://localhost/api/posts/${POST_ID}`, { method: 'DELETE' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(204)
    expect(state.calls.some(call => call.table === 'posts' && call.action === 'delete')).toBe(true)
    assertNoAuthId()
  })

  it('returns 401 when the profile lookup misses and does not write the auth id', async () => {
    state.authUser = { id: AUTH_ID, email: 'member@example.com' }
    state.profile = null
    const res = await deletePost(
      new Request(`http://localhost/api/posts/${POST_ID}`, { method: 'DELETE' }),
      { params: Promise.resolve({ postId: POST_ID }) },
    )
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'Unauthorized' })
    expect(state.calls).toEqual([])
    assertNoAuthId()
  })
})
