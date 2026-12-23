/**
 * The onboarding, beta, and admin gates used to load public.users by the
 * session email. The onboarding page and writes now resolve auth id, then
 * email. These cases keep the gate on that same row.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const AUTH_ID = '11111111-1111-4111-8111-111111111111'
const PUBLIC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

type GateProfile = {
  id: string
  email: string
  role: string
  onboarding_completed: boolean
  access_status: string | null
  comp_promo_code_id: string | null
}

const state = vi.hoisted(() => ({
  user: null as null | { id: string; email: string | null },
  rows: [] as GateProfile[],
  lookups: [] as { column: string; value: string }[],
}))

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user } }),
    },
  }),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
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
          if (matches.length > 1) {
            return { data: null, error: { code: 'PGRST116', message: 'multiple rows' } }
          }
          const row = matches[0]
          if (!row) return { data: null, error: null }
          return {
            data: {
              role: row.role,
              onboarding_completed: row.onboarding_completed,
              access_status: row.access_status,
              comp_promo_code_id: row.comp_promo_code_id,
            },
            error: null,
          }
        },
      }
      return builder
    },
  }),
}))

import { middleware } from '../../middleware'

const WWW = 'https://www.evolvedpros.com'
const MEMBER_COOKIE = 'sb-project-auth-token=session'

function call(path: string) {
  const headers = new Headers()
  headers.set('cookie', MEMBER_COOKIE)
  return middleware(new NextRequest(new URL(path, WWW), { headers }))
}

function locationOf(res: Response): URL {
  const location = res.headers.get('location')
  expect(location, 'Location').toBeTruthy()
  return new URL(location!, WWW)
}

function memberRow(overrides: Partial<GateProfile> = {}): GateProfile {
  return {
    id: AUTH_ID,
    email: 'member@example.com',
    role: 'member',
    onboarding_completed: true,
    access_status: 'active',
    comp_promo_code_id: null,
    ...overrides,
  }
}

beforeEach(() => {
  state.user = { id: AUTH_ID, email: 'member@example.com' }
  state.rows = [memberRow()]
  state.lookups = []
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://placeholder.supabase.co')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-test-key')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test-key')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('middleware onboarding gate identity', () => {
  it('lets a completed member through when the auth id matches and the stored email drifted', async () => {
    state.user = { id: AUTH_ID, email: 'new-session@example.com' }
    state.rows = [memberRow({ email: 'old-profile@example.com', onboarding_completed: true })]

    const res = await call('/home')
    expect(res.status).toBe(200)
    expect(res.headers.get('location')).toBeNull()
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })

  it('does not send a completed email-matched member back to onboarding when the public id is not the auth id', async () => {
    state.rows = [
      memberRow({
        id: PUBLIC_ID,
        email: 'member@example.com',
        onboarding_completed: true,
      }),
    ]

    const res = await call('/community')
    expect(res.status).toBe(200)
    expect(state.lookups).toEqual([
      { column: 'id', value: AUTH_ID },
      { column: 'email', value: 'member@example.com' },
    ])
  })

  it('uses the auth-id row when another profile shares the session email', async () => {
    state.rows = [
      memberRow({ id: AUTH_ID, email: 'other@example.com', onboarding_completed: true }),
      memberRow({
        id: PUBLIC_ID,
        email: 'member@example.com',
        onboarding_completed: false,
      }),
    ]

    const res = await call('/home')
    expect(res.status).toBe(200)
    expect(state.lookups).toEqual([{ column: 'id', value: AUTH_ID }])
  })

  it('still sends an unfinished member to onboarding', async () => {
    state.rows = [memberRow({ onboarding_completed: false })]
    const res = await call('/home')
    expect(res.status).toBe(307)
    expect(locationOf(res).pathname).toBe('/onboarding')
  })

  it('pauses a suspended member resolved by auth id after the stored email drifted', async () => {
    state.user = { id: AUTH_ID, email: 'new-session@example.com' }
    state.rows = [
      memberRow({
        email: 'old-profile@example.com',
        access_status: 'suspended',
      }),
    ]

    const res = await call('/home')
    expect(res.status).toBe(307)
    expect(locationOf(res).pathname).toBe('/beta-paused')
  })

  it('lets an admin through /admin when the auth id matches and the stored email drifted', async () => {
    state.user = { id: AUTH_ID, email: 'new-session@example.com' }
    state.rows = [
      memberRow({
        email: 'old-profile@example.com',
        role: 'admin',
      }),
    ]

    const res = await call('/admin')
    expect(res.status).toBe(200)
    expect(res.headers.get('location')).toBeNull()
  })

  it('forbids /admin when the resolved profile is not an admin', async () => {
    const res = await call('/admin')
    expect(res.status).toBe(307)
    expect(locationOf(res).pathname).toBe('/home')
  })
})

describe('middleware profile lookup wiring', () => {
  it('loads the gate profile by auth id, then email, and does not key the gate on email alone', () => {
    const src = readFileSync(resolve(__dirname, '../../middleware.ts'), 'utf8')
    expect(src).toContain('loadMiddlewareProfile')
    expect(src).toContain('middlewareUsers')
    expect(src).not.toMatch(/\.eq\('email', user\.email!\)/)
    expect(src).toContain("profile?.role !== 'admin'")
    expect(src).toContain('!profile?.onboarding_completed')
  })
})
