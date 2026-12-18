import { describe, expect, it } from 'vitest'
import {
  writeOnboardingProgress,
  type IdLookup,
  type OnboardingPatch,
  type OnboardingUsers,
} from '@/lib/onboarding/onboardingProgress'

const AUTH_ID = '11111111-1111-4111-8111-111111111111'
const PUBLIC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const OTHER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const EMAIL = 'member@example.com'

type Row = { id: string; email: string; onboarding_step?: number; onboarding_completed?: boolean; tier?: string }

function dbFor(rows: Row[], fail?: { op: 'findById' | 'findByEmail' | 'update' | 'insert'; error: unknown }) {
  const updates: { id: string; patch: OnboardingPatch }[] = []
  const inserts: unknown[] = []
  let finds = 0
  const db: OnboardingUsers = {
    async findById(id) {
      finds += 1
      if (fail?.op === 'findById') return { ids: [], error: fail.error }
      return { ids: rows.filter(row => row.id === id).map(row => row.id), error: null }
    },
    async findByEmail(email) {
      if (fail?.op === 'findByEmail') return { ids: [], error: fail.error }
      return { ids: rows.filter(row => row.email === email).map(row => row.id), error: null }
    },
    async updateById(id, patch) {
      updates.push({ id, patch })
      if (fail?.op === 'update') return { ids: [], error: fail.error }
      const row = rows.find(item => item.id === id)
      if (!row) return { ids: [], error: null }
      Object.assign(row, patch)
      return { ids: [id], error: null }
    },
    async insertNew(row) {
      inserts.push(row)
      if (fail?.op === 'insert') return { ids: [], error: fail.error }
      if (rows.some(item => item.id === row.id || item.email === row.email)) {
        return { ids: [], error: { code: '23505', message: 'duplicate key' } }
      }
      rows.push({ ...row })
      return { ids: [row.id], error: null }
    },
  }
  return { db, updates, inserts, rows, findCount: () => finds }
}

const stepPatch: OnboardingPatch = { onboarding_step: 2 }
const donePatch: OnboardingPatch = { onboarding_step: 5, onboarding_completed: true }

describe('writeOnboardingProgress', () => {
  it('inserts a new profile with the auth id and no billing columns', async () => {
    const { db, inserts, rows } = dbFor([])
    const result = await writeOnboardingProgress(db, { id: AUTH_ID, email: EMAIL }, stepPatch)
    expect(result).toEqual({ ok: true, profileId: AUTH_ID })
    expect(inserts).toEqual([{ id: AUTH_ID, email: EMAIL, onboarding_step: 2 }])
    expect(rows).toHaveLength(1)
    expect(rows[0]).not.toHaveProperty('tier')
  })

  it('updates an email-matched profile in place and does not rewrite its id', async () => {
    const { db, inserts, updates, rows } = dbFor([{ id: PUBLIC_ID, email: EMAIL, tier: 'pro' }])
    const result = await writeOnboardingProgress(db, { id: AUTH_ID, email: EMAIL }, donePatch)
    expect(result).toEqual({ ok: true, profileId: PUBLIC_ID })
    expect(inserts).toEqual([])
    expect(updates).toEqual([
      { id: PUBLIC_ID, patch: { onboarding_step: 5, onboarding_completed: true } },
    ])
    expect(rows[0].id).toBe(PUBLIC_ID)
    expect(rows[0].tier).toBe('pro')
    expect(rows[0].onboarding_completed).toBe(true)
  })

  it('prefers the auth-id row and does not overwrite a different email-matched profile', async () => {
    const rows: Row[] = [
      { id: AUTH_ID, email: 'old@example.com', tier: 'community' },
      { id: PUBLIC_ID, email: EMAIL, tier: 'pro' },
    ]
    const { db, inserts, updates } = dbFor(rows)
    const result = await writeOnboardingProgress(db, { id: AUTH_ID, email: EMAIL }, stepPatch)
    expect(result).toEqual({ ok: true, profileId: AUTH_ID })
    expect(inserts).toEqual([])
    expect(updates).toEqual([{ id: AUTH_ID, patch: { onboarding_step: 2 } }])
    expect(rows[1]).toEqual({ id: PUBLIC_ID, email: EMAIL, tier: 'pro' })
  })

  it('does not insert or update when the email matches more than one row', async () => {
    const rows: Row[] = [
      { id: PUBLIC_ID, email: EMAIL },
      { id: OTHER_ID, email: EMAIL },
    ]
    const { db, inserts, updates } = dbFor(rows)
    const result = await writeOnboardingProgress(db, { id: AUTH_ID, email: EMAIL }, stepPatch)
    expect(result.ok).toBe(false)
    expect(inserts).toEqual([])
    expect(updates).toEqual([])
    expect(rows.every(row => row.onboarding_step === undefined)).toBe(true)
  })

  it('does not insert when the lookup fails', async () => {
    const { db, inserts } = dbFor([], { op: 'findById', error: { code: 'XX000', message: 'db down' } })
    const result = await writeOnboardingProgress(db, { id: AUTH_ID, email: EMAIL }, stepPatch)
    expect(result).toEqual({ ok: false, reason: 'error', error: { code: 'XX000', message: 'db down' } })
    expect(inserts).toEqual([])
  })

  it('retries once after a unique insert conflict and updates the row that won', async () => {
    const rows: Row[] = []
    let insertAttempts = 0
    const updates: { id: string; patch: OnboardingPatch }[] = []
    const db: OnboardingUsers = {
      async findById() {
        return { ids: rows.filter(row => row.id === AUTH_ID).map(row => row.id), error: null }
      },
      async findByEmail() {
        return { ids: rows.filter(row => row.email === EMAIL).map(row => row.id), error: null }
      },
      async updateById(id, patch) {
        updates.push({ id, patch })
        const row = rows.find(item => item.id === id)
        if (!row) return { ids: [], error: null }
        Object.assign(row, patch)
        return { ids: [id], error: null }
      },
      async insertNew(row) {
        insertAttempts += 1
        if (insertAttempts === 1) {
          rows.push({ id: PUBLIC_ID, email: EMAIL, tier: 'pro' })
          return { ids: [], error: { code: '23505', message: 'duplicate key' } }
        }
        rows.push({ ...row })
        return { ids: [row.id], error: null }
      },
    }
    const result = await writeOnboardingProgress(db, { id: AUTH_ID, email: EMAIL }, stepPatch)
    expect(result).toEqual({ ok: true, profileId: PUBLIC_ID })
    expect(insertAttempts).toBe(1)
    expect(updates).toEqual([{ id: PUBLIC_ID, patch: { onboarding_step: 2 } }])
    expect(rows.map(row => row.id)).toEqual([PUBLIC_ID])
  })

  it('reports an empty write when the update matches nothing', async () => {
    const lookup: IdLookup = { ids: [PUBLIC_ID], error: null }
    const db: OnboardingUsers = {
      async findById() {
        return lookup
      },
      async findByEmail() {
        return { ids: [], error: null }
      },
      async updateById() {
        return { ids: [], error: null }
      },
      async insertNew() {
        throw new Error('insert')
      },
    }
    const result = await writeOnboardingProgress(db, { id: AUTH_ID, email: EMAIL }, stepPatch)
    expect(result).toEqual({ ok: false, reason: 'empty' })
  })

  it('does not query when the session has no email', async () => {
    const { db, findCount } = dbFor([])
    const result = await writeOnboardingProgress(db, { id: AUTH_ID, email: '' }, stepPatch)
    expect(result.ok).toBe(false)
    expect(findCount()).toBe(0)
  })
})
