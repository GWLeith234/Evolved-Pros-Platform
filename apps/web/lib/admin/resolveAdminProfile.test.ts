/**
 * Admin gates used to load public.users by session email only. The auth-id
 * row wins, then email, matching resolveCurrentUser.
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
  rows: [] as Row[],
  lookups: [] as { column: string; value: string }[],
  idError: null as unknown,
  emailError: null as unknown,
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
          if (column === 'id' && state.idError) return { data: null, error: state.idError }
          if (column === 'email' && state.emailError) return { data: null, error: state.emailError }
          const matches = state.rows.filter(row =>
            column === 'id' ? row.id === value : row.email === value,
          )
          if (matches.length > 1) {
            return { data: null, error: { code: 'PGRST116', message: 'multiple rows' } }
          }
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

import { resolveAdminProfile } from './resolveAdminProfile'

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
  state.rows = [adminRow()]
  state.lookups = []
  state.idError = null
  state.emailError = null
})

describe('resolveAdminProfile', () => {
  it('returns the auth-id row and does not look up email', async () => {
    state.rows = [
      adminRow({ email: 'old-admin@example.com' }),
      adminRow({
        id: PUBLIC_ID,
        email: 'admin@example.com',
        role: 'member',
      }),
    ]

    const profile = await resolveAdminProfile({
      id: AUTH_ID,
      email: 'admin@example.com',
    })

    expect(profile).toEqual({
      id: AUTH_ID,
      role: 'admin',
      display_name: 'Ada',
      full_name: 'Ada Lovelace',
      theme: 'dark',
    })
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })

  it('falls back to the session email when the auth id misses', async () => {
    state.rows = [adminRow({ id: PUBLIC_ID, email: 'admin@example.com' })]

    const profile = await resolveAdminProfile({
      id: AUTH_ID,
      email: 'admin@example.com',
    })

    expect(profile?.id).toBe(PUBLIC_ID)
    expect(profile?.role).toBe('admin')
    expect(state.lookups).toEqual([
      { column: 'id', value: AUTH_ID },
      { column: 'email', value: 'admin@example.com' },
    ])
  })

  it('keeps a drifted-email admin that matches the auth id', async () => {
    state.rows = [adminRow({ email: 'old-admin@example.com' })]

    const profile = await resolveAdminProfile({
      id: AUTH_ID,
      email: 'new-session@example.com',
    })

    expect(profile?.id).toBe(AUTH_ID)
    expect(profile?.role).toBe('admin')
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })

  it('does not fall through to email after an id lookup error', async () => {
    state.idError = { message: 'lookup failed' }
    state.rows = [adminRow({ id: PUBLIC_ID, email: 'admin@example.com' })]

    const profile = await resolveAdminProfile({
      id: AUTH_ID,
      email: 'admin@example.com',
    })

    expect(profile).toBeNull()
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })

  it('returns null when the email lookup fails', async () => {
    state.rows = []
    state.emailError = { message: 'ambiguous email' }

    const profile = await resolveAdminProfile({
      id: AUTH_ID,
      email: 'admin@example.com',
    })

    expect(profile).toBeNull()
  })

  it('skips the email lookup when the session has no email', async () => {
    state.rows = [adminRow({ id: PUBLIC_ID })]

    const profile = await resolveAdminProfile({ id: AUTH_ID, email: null })

    expect(profile).toBeNull()
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })
})
