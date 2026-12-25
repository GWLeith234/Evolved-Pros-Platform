import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProfileEditForm } from '@/components/profile/ProfileEditForm'
import { ProfileView } from '@/components/profile/ProfileView'

const AUTH_ID = '11111111-1111-4111-8111-111111111111'
const PUBLIC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const OTHER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

type Row = {
  id: string
  email: string | null
  display_name: string | null
  full_name: string | null
  avatar_url: string | null
  bio: string | null
  role_title: string | null
  location: string | null
  banner_url: string | null
  points: number
  tier: string | null
  tier_status: string | null
  created_at: string | null
  company: string | null
  linkedin_url: string | null
  website_url: string | null
  twitter_handle: string | null
  phone: string | null
  phone_visible: boolean
  current_pillar: string | null
  goal_90day: string | null
  goal_visible: boolean
  role: string | null
  tier_expires_at: string | null
  comp_promo_code_id: string | null
}

const state = vi.hoisted(() => ({
  user: null as null | { id: string; email: string | null },
  rows: [] as Row[],
  lookups: [] as { column: string; value: string }[],
  lookupError: null as { message: string } | null,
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
      builder.not = back
      builder.maybeSingle = async () => {
        if (state.lookupError) return { data: null, error: state.lookupError }
        const match = state.rows.find(row =>
          filters.every(filter =>
            filter.column === 'id' ? row.id === filter.value : row.email === filter.value,
          ),
        )
        return { data: match ?? null, error: null }
      }
      builder.then = (
        onFulfilled: (value: { data: unknown; error: null; count: number }) => unknown,
        onRejected?: (reason: unknown) => unknown,
      ) => Promise.resolve({ data: [], error: null, count: 0 }).then(onFulfilled, onRejected)
      return builder
    },
  },
}))

vi.mock('@/lib/community/postCount', () => ({
  countUserPosts: async () => 0,
}))

vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`)
  },
  notFound: () => {
    throw new Error('notFound')
  },
}))

import MyProfileRedirectPage from '@/app/(member)/profile/me/page'
import MemberProfilePage from '@/app/(member)/profile/[userId]/page'

function row(overrides: Partial<Row> = {}): Row {
  return {
    id: AUTH_ID,
    email: 'member@example.com',
    display_name: 'Member',
    full_name: 'Member Name',
    avatar_url: null,
    bio: null,
    role_title: null,
    location: null,
    banner_url: null,
    points: 0,
    tier: 'community',
    tier_status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    company: null,
    linkedin_url: null,
    website_url: null,
    twitter_handle: null,
    phone: null,
    phone_visible: false,
    current_pillar: null,
    goal_90day: null,
    goal_visible: true,
    role: 'member',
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

beforeEach(() => {
  state.user = { id: AUTH_ID, email: 'member@example.com' }
  state.rows = [row()]
  state.lookups = []
  state.lookupError = null
})

describe('/profile/me identity', () => {
  it('sends a logged-out visitor to login', async () => {
    state.user = null
    await expect(MyProfileRedirectPage({})).rejects.toThrow('redirect:/login')
    expect(state.lookups).toEqual([])
  })

  it('redirects to the auth-id profile when the stored email drifted', async () => {
    state.user = { id: AUTH_ID, email: 'new-session@example.com' }
    state.rows = [row({ email: 'old-member@example.com' })]

    await expect(MyProfileRedirectPage({})).rejects.toThrow(`redirect:/profile/${AUTH_ID}`)
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })

  it('falls back to email when the auth id misses', async () => {
    state.rows = [row({ id: PUBLIC_ID })]

    await expect(MyProfileRedirectPage({})).rejects.toThrow(`redirect:/profile/${PUBLIC_ID}`)
    expect(state.lookups).toEqual([
      { column: 'id', value: AUTH_ID },
      { column: 'email', value: 'member@example.com' },
    ])
  })

  it('keeps the auth-id row when another profile shares the session email', async () => {
    state.rows = [
      row({ id: AUTH_ID, email: 'other@example.com' }),
      row({ id: PUBLIC_ID, email: 'member@example.com' }),
    ]

    await expect(MyProfileRedirectPage({})).rejects.toThrow(`redirect:/profile/${AUTH_ID}`)
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })

  it('sends a signed-in caller with no profile to login', async () => {
    state.rows = []
    await expect(MyProfileRedirectPage({})).rejects.toThrow('redirect:/login')
  })

  it('sends a signed-in caller to login when the profile lookup errors', async () => {
    state.lookupError = { message: 'users lookup failed' }
    await expect(MyProfileRedirectPage({})).rejects.toThrow('redirect:/login')
  })

  it('preserves search params on the canonical profile url', async () => {
    await expect(
      MyProfileRedirectPage({ searchParams: Promise.resolve({ edit: '1', tab: ['a', 'b'] }) }),
    ).rejects.toThrow(`redirect:/profile/${AUTH_ID}?edit=1&tab=a&tab=b`)
  })
})

describe('/profile/[userId] self check', () => {
  it('treats the auth-id profile as self when the stored email drifted', async () => {
    state.user = { id: AUTH_ID, email: 'new-session@example.com' }
    state.rows = [row({ email: 'old-member@example.com' })]

    const page = await MemberProfilePage({ params: Promise.resolve({ userId: AUTH_ID }) })
    const view = findElement(page, ProfileView)
    expect(view?.props.isSelf).toBe(true)
    expect(state.lookups.some(lookup => lookup.column === 'email')).toBe(false)
  })

  it('treats the email-fallback profile as self', async () => {
    state.rows = [row({ id: PUBLIC_ID })]

    const page = await MemberProfilePage({ params: Promise.resolve({ userId: PUBLIC_ID }) })
    const view = findElement(page, ProfileView)
    expect(view?.props.isSelf).toBe(true)
    expect(state.lookups).toContainEqual({ column: 'id', value: AUTH_ID })
    expect(state.lookups).toContainEqual({ column: 'email', value: 'member@example.com' })
  })

  it('does not treat a shared-email profile as self when the auth id matched', async () => {
    state.rows = [
      row({ id: AUTH_ID, email: 'other@example.com' }),
      row({ id: PUBLIC_ID, email: 'member@example.com', display_name: 'Shared' }),
    ]

    const page = await MemberProfilePage({ params: Promise.resolve({ userId: PUBLIC_ID }) })
    const view = findElement(page, ProfileView)
    expect(view?.props.isSelf).toBe(false)
  })

  it('opens edit for the resolved self profile after an email drift', async () => {
    state.user = { id: AUTH_ID, email: 'new-session@example.com' }
    state.rows = [row({ email: null })]

    const page = await MemberProfilePage({
      params: Promise.resolve({ userId: AUTH_ID }),
      searchParams: Promise.resolve({ edit: '1' }),
    })
    const form = findElement(page, ProfileEditForm)
    expect(form?.props.userEmail).toBe('')
    expect(findElement(page, ProfileView)).toBeNull()
  })

  it('returns notFound when the viewed profile is missing', async () => {
    state.rows = [row()]
    await expect(
      MemberProfilePage({ params: Promise.resolve({ userId: OTHER_ID }) }),
    ).rejects.toThrow('notFound')
  })

  it('returns notFound when the profile lookup errors', async () => {
    state.lookupError = { message: 'users lookup failed' }
    await expect(
      MemberProfilePage({ params: Promise.resolve({ userId: AUTH_ID }) }),
    ).rejects.toThrow('notFound')
  })
})
