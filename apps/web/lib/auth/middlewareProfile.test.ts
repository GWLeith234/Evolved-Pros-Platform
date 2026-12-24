import { describe, expect, it } from 'vitest'
import {
  loadMiddlewareProfile,
  type MiddlewareProfile,
  type MiddlewareUsers,
} from './middlewareProfile'

const AUTH_ID = '11111111-1111-4111-8111-111111111111'
const PUBLIC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

const completed: MiddlewareProfile = {
  role: 'member',
  onboarding_completed: true,
  access_status: 'active',
  comp_promo_code_id: null,
}

const unfinished: MiddlewareProfile = {
  role: 'member',
  onboarding_completed: false,
  access_status: 'active',
  comp_promo_code_id: null,
}

function db(rows: {
  byId?: Record<string, MiddlewareProfile>
  byEmail?: Record<string, MiddlewareProfile>
  idError?: unknown
  emailError?: unknown
}): MiddlewareUsers & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    async findById(id) {
      calls.push(`id:${id}`)
      if (rows.idError) return { data: null, error: rows.idError }
      return { data: rows.byId?.[id] ?? null, error: null }
    },
    async findByEmail(email) {
      calls.push(`email:${email}`)
      if (rows.emailError) return { data: null, error: rows.emailError }
      return { data: rows.byEmail?.[email] ?? null, error: null }
    },
  }
}

describe('loadMiddlewareProfile', () => {
  it('returns the auth-id row and does not look up email', async () => {
    const users = db({
      byId: { [AUTH_ID]: completed },
      byEmail: { 'other@example.com': unfinished },
    })
    const profile = await loadMiddlewareProfile(users, {
      id: AUTH_ID,
      email: 'other@example.com',
    })
    expect(profile).toEqual(completed)
    expect(users.calls).toEqual([`id:${AUTH_ID}`])
  })

  it('falls back to the session email when the auth id misses', async () => {
    const users = db({
      byEmail: { 'member@example.com': completed },
    })
    const profile = await loadMiddlewareProfile(users, {
      id: AUTH_ID,
      email: 'member@example.com',
    })
    expect(profile).toEqual(completed)
    expect(users.calls).toEqual([`id:${AUTH_ID}`, 'email:member@example.com'])
  })

  it('keeps a drifted-email profile that matches the auth id', async () => {
    const users = db({
      byId: { [AUTH_ID]: completed },
    })
    const profile = await loadMiddlewareProfile(users, {
      id: AUTH_ID,
      email: 'new-session@example.com',
    })
    expect(profile).toEqual(completed)
    expect(users.calls).toEqual([`id:${AUTH_ID}`])
  })

  it('does not fall through to email after an id lookup error', async () => {
    const users = db({
      idError: { message: 'lookup failed' },
      byEmail: { 'member@example.com': completed },
    })
    const profile = await loadMiddlewareProfile(users, {
      id: AUTH_ID,
      email: 'member@example.com',
    })
    expect(profile).toBeNull()
    expect(users.calls).toEqual([`id:${AUTH_ID}`])
  })

  it('returns null when the email lookup fails', async () => {
    const users = db({
      emailError: { message: 'ambiguous email' },
    })
    const profile = await loadMiddlewareProfile(users, {
      id: AUTH_ID,
      email: 'member@example.com',
    })
    expect(profile).toBeNull()
  })

  it('returns null when neither key finds a row', async () => {
    const users = db({})
    expect(
      await loadMiddlewareProfile(users, { id: AUTH_ID, email: 'missing@example.com' }),
    ).toBeNull()
  })

  it('skips the email lookup when the session has no email', async () => {
    const users = db({
      byId: { [PUBLIC_ID]: completed },
    })
    expect(await loadMiddlewareProfile(users, { id: AUTH_ID, email: null })).toBeNull()
    expect(users.calls).toEqual([`id:${AUTH_ID}`])
  })
})
