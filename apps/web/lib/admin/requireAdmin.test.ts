/**
 * requireAdminApi and requireAdminPage used to resolve the admin role by
 * session email only. These cases keep both gates on the auth-id row, with
 * email as the fallback for drifted public ids.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const AUTH_ID = '11111111-1111-4111-8111-111111111111'
const PUBLIC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

type Row = {
  id: string
  role: string | null
  display_name: string | null
  full_name: string | null
  theme: string | null
  email: string | null
}

const state = vi.hoisted(() => ({
  user: null as null | { id: string; email: string | null },
  rows: [] as Row[],
  lookups: [] as { column: string; value: string }[],
}))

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
      if (table !== 'users') throw new Error(`unexpected table ${table}`)
      let column = ''
      let value = ''
      const builder = {
        select: () => builder,
        eq: (nextColumn: string, nextValue: string) => {
          column = nextColumn
          value = nextValue
          state.lookups.push({ column, value })
          return builder
        },
        maybeSingle: async () => {
          const matches = state.rows.filter(row =>
            column === 'id' ? row.id === value : row.email === value,
          )
          const row = matches[0]
          if (!row) return { data: null, error: null }
          return {
            data: {
              id: row.id,
              role: row.role,
              display_name: row.display_name,
              full_name: row.full_name,
              theme: row.theme,
            },
            error: null,
          }
        },
      }
      return builder
    },
  },
}))

vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`)
  },
}))

import { requireAdminApi, requireAdminPage } from './helpers'

function adminRow(overrides: Partial<Row> = {}): Row {
  return {
    id: AUTH_ID,
    role: 'admin',
    display_name: 'Ada',
    full_name: 'Ada Lovelace',
    theme: 'dark',
    email: 'admin@example.com',
    ...overrides,
  }
}

beforeEach(() => {
  state.user = { id: AUTH_ID, email: 'admin@example.com' }
  state.rows = [adminRow()]
  state.lookups = []
})

describe('requireAdminApi', () => {
  it('returns 401 when there is no session', async () => {
    state.user = null
    const result = await requireAdminApi()
    expect(result).toBeInstanceOf(Response)
    expect((result as Response).status).toBe(401)
    expect(state.lookups).toEqual([])
  })

  it('lets an admin through when the auth id matches and the stored email drifted', async () => {
    state.user = { id: AUTH_ID, email: 'new-session@example.com' }
    state.rows = [adminRow({ email: 'old-admin@example.com' })]

    const result = await requireAdminApi()
    expect(result).toEqual({ userId: AUTH_ID })
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })

  it('returns the public id when the auth id misses and the email matches', async () => {
    state.rows = [adminRow({ id: PUBLIC_ID, email: 'admin@example.com' })]

    const result = await requireAdminApi()
    expect(result).toEqual({ userId: PUBLIC_ID })
    expect(state.lookups).toEqual([
      { column: 'id', value: AUTH_ID },
      { column: 'email', value: 'admin@example.com' },
    ])
  })

  it('uses the auth-id row when another profile shares the session email', async () => {
    state.rows = [
      adminRow({ id: AUTH_ID, email: 'other@example.com', role: 'admin' }),
      adminRow({ id: PUBLIC_ID, email: 'admin@example.com', role: 'member' }),
    ]

    const result = await requireAdminApi()
    expect(result).toEqual({ userId: AUTH_ID })
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })

  it('forbids a signed-in member', async () => {
    state.rows = [adminRow({ role: 'member' })]
    const result = await requireAdminApi()
    expect(result).toBeInstanceOf(Response)
    expect((result as Response).status).toBe(403)
  })
})

describe('requireAdminPage', () => {
  it('sends a logged-out caller to login', async () => {
    state.user = null
    await expect(requireAdminPage()).rejects.toThrow('redirect:/login')
  })

  it('lets an admin through when the auth id matches and the stored email drifted', async () => {
    state.user = { id: AUTH_ID, email: 'new-session@example.com' }
    state.rows = [adminRow({ email: 'old-admin@example.com' })]

    const profile = await requireAdminPage()
    expect(profile.id).toBe(AUTH_ID)
    expect(profile.role).toBe('admin')
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })

  it('sends a non-admin to home', async () => {
    state.rows = [adminRow({ role: 'member' })]
    await expect(requireAdminPage()).rejects.toThrow('redirect:/home')
  })
})
