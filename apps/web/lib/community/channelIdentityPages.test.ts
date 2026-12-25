/**
 * /community/[channelSlug] used to load the channel feed as the auth uid.
 * posts, reactions, bookmarks, and the leaderboard key on public.users.id.
 * The page now resolves the viewer with resolveCurrentUser: auth id first,
 * then session email.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CommunityLayout } from '@/components/community/CommunityLayout'
import { CommunityPermalinkClient } from '@/components/community/CommunityPermalinkClient'

const AUTH_ID = '11111111-1111-4111-8111-111111111111'
const PUBLIC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const POST_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

type Row = {
  id: string
  email: string | null
  display_name: string | null
  full_name: string | null
  avatar_url: string | null
  role: string | null
  tier: string | null
  tier_status: string | null
  tier_expires_at: string | null
  comp_promo_code_id: string | null
}

const state = vi.hoisted(() => ({
  user: null as null | { id: string; email: string | null },
  rows: [] as Row[],
  lookups: [] as { column: string; value: string }[],
  lookupError: null as { message: string } | null,
  postsUserId: null as string | null,
  leaderboardUserId: null as string | null,
  permalinkUserId: null as string | null,
}))

vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>()
  return { ...actual, cache: <T,>(fn: T) => fn }
})

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user } }),
    },
  }),
}))

vi.mock('@/lib/supabase/admin', () => ({
  adminClient: {
    from: (table: string) => {
      const filters: { column: string; value: string }[] = []
      const builder: Record<string, unknown> = {}
      const back = () => builder
      builder.select = back
      builder.eq = (column: string, value: string) => {
        filters.push({ column, value })
        if (table === 'users') state.lookups.push({ column, value })
        return builder
      }
      builder.maybeSingle = async () => {
        if (state.lookupError) return { data: null, error: state.lookupError }
        const match = state.rows.find(row =>
          filters.every(filter =>
            filter.column === 'id' ? row.id === filter.value : row.email === filter.value,
          ),
        )
        return { data: match ?? null, error: null }
      }
      return builder
    },
  },
}))

vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`)
  },
  notFound: () => {
    throw new Error('notFound')
  },
}))

vi.mock('@/lib/community/fetchers', () => ({
  fetchChannels: async () => [{ id: 'ch-1', slug: 'general', name: 'General', pillarNumber: null, unreadCount: 0 }],
  fetchPosts: async (_supabase: unknown, args: { userId: string }) => {
    state.postsUserId = args.userId
    return { posts: [], nextCursor: null, hasMore: false }
  },
  fetchPinnedPost: async () => null,
  fetchLeaderboard: async (_supabase: unknown, userId: string) => {
    state.leaderboardUserId = userId
    return []
  },
  fetchActiveMembers: async () => [],
}))

vi.mock('@/lib/community/permalinkPost.server', () => ({
  POST_ID_RE: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  fetchPermalinkPost: async (_id: string, userId: string) => {
    state.permalinkUserId = userId
    return { id: POST_ID }
  },
  fetchPermalinkRow: async () => null,
}))

import ChannelPage from '@/app/(member)/community/[channelSlug]/page'

function row(overrides: Partial<Row> = {}): Row {
  return {
    id: AUTH_ID,
    email: 'member@example.com',
    display_name: 'Member',
    full_name: 'Member Name',
    avatar_url: null,
    role: 'member',
    tier: 'community',
    tier_status: 'active',
    tier_expires_at: null,
    comp_promo_code_id: null,
    ...overrides,
  }
}

function findElement(
  node: unknown,
  type: unknown,
): { props: Record<string, unknown> } | null {
  if (!node || typeof node !== 'object') return null
  const element = node as { type?: unknown; props?: { children?: unknown } }
  if (element.type === type) return element as { props: Record<string, unknown> }
  const children = element.props?.children
  if (Array.isArray(children)) {
    for (const child of children) {
      const found = findElement(child, type)
      if (found) return found
    }
    return null
  }
  return children ? findElement(children, type) : null
}

async function renderChannel() {
  return ChannelPage({ params: Promise.resolve({ channelSlug: 'general' }) })
}

beforeEach(() => {
  state.user = { id: AUTH_ID, email: 'member@example.com' }
  state.rows = [row()]
  state.lookups = []
  state.lookupError = null
  state.postsUserId = null
  state.leaderboardUserId = null
  state.permalinkUserId = null
})

describe('/community/[channelSlug] viewer identity', () => {
  it('sends a logged-out visitor to login', async () => {
    state.user = null
    await expect(renderChannel()).rejects.toThrow('redirect:/login')
    expect(state.lookups).toEqual([])
    expect(state.postsUserId).toBeNull()
  })

  it('keys the feed on the auth-id profile when the stored email drifted', async () => {
    state.user = { id: AUTH_ID, email: 'new-session@example.com' }
    state.rows = [row({ email: 'old-member@example.com' })]

    const page = await renderChannel()
    const layout = findElement(page, CommunityLayout)
    expect(layout?.props.currentUser).toMatchObject({ id: AUTH_ID, displayName: 'Member' })
    expect(state.postsUserId).toBe(AUTH_ID)
    expect(state.leaderboardUserId).toBe(AUTH_ID)
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })

  it('falls back to email when the auth id misses', async () => {
    state.rows = [row({ id: PUBLIC_ID })]

    const page = await renderChannel()
    const layout = findElement(page, CommunityLayout)
    expect(layout?.props.currentUser).toMatchObject({ id: PUBLIC_ID })
    expect(state.postsUserId).toBe(PUBLIC_ID)
    expect(state.leaderboardUserId).toBe(PUBLIC_ID)
    expect(state.lookups).toEqual([
      { column: 'id', value: AUTH_ID },
      { column: 'email', value: 'member@example.com' },
    ])
  })

  it('keeps the auth-id row when another profile shares the session email', async () => {
    state.rows = [
      row({ id: AUTH_ID, email: 'other@example.com', display_name: 'Auth Member' }),
      row({ id: PUBLIC_ID, email: 'member@example.com', display_name: 'Shared' }),
    ]

    const page = await renderChannel()
    const layout = findElement(page, CommunityLayout)
    expect(layout?.props.currentUser).toMatchObject({ id: AUTH_ID, displayName: 'Auth Member' })
    expect(state.postsUserId).toBe(AUTH_ID)
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })

  it('sends a signed-in caller with no profile to login', async () => {
    state.rows = []
    await expect(renderChannel()).rejects.toThrow('redirect:/login')
    expect(state.postsUserId).toBeNull()
  })

  it('sends a signed-in caller to login when the profile lookup errors', async () => {
    state.lookupError = { message: 'users lookup failed' }
    await expect(renderChannel()).rejects.toThrow('redirect:/login')
    expect(state.postsUserId).toBeNull()
  })

  it('keys a permalink on the resolved public id after email fallback', async () => {
    state.rows = [row({ id: PUBLIC_ID })]

    const page = await ChannelPage({ params: Promise.resolve({ channelSlug: POST_ID }) })
    const permalink = findElement(page, CommunityPermalinkClient)
    expect(permalink?.props.currentUser).toMatchObject({ id: PUBLIC_ID })
    expect(state.permalinkUserId).toBe(PUBLIC_ID)
  })
})
