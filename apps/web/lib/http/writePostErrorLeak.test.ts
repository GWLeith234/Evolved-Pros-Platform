/**
 * POST /api/ai/write-post used to put the thrown provider message on the
 * JSON body. The call keeps status 500, returns a stable message, and leaves
 * the provider HTTP status in a redacted server log.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const LEAK =
  '529 overloaded secret@example.com Caller 555-010-0199 sk_live_testsecret'

const state = vi.hoisted(() => ({
  profile: { id: 'user-1' } as { id: string } | null,
  voiceThrow: null as unknown,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({}),
}))

vi.mock('@/lib/auth/resolveCurrentUser', () => ({
  resolveCurrentUser: async () => state.profile,
}))

vi.mock('@/lib/ai/voice', () => ({
  generateWithVoice: async () => {
    if (state.voiceThrow) throw state.voiceThrow
    return '{"content":"A field note.","suggested_pillar":"foundation"}'
  },
  parseJsonResponse: (raw: string) => JSON.parse(raw),
}))

import { POST as writePost } from '@/app/api/ai/write-post/route'

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/ai/write-post', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function jsonBody(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>
}

describe('POST /api/ai/write-post hides provider error text', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    state.profile = { id: 'user-1' }
    state.voiceThrow = null
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    errorSpy.mockRestore()
  })

  function logged(): string {
    return errorSpy.mock.calls.map(call => JSON.stringify(call)).join('\n')
  }

  it('returns a stable 500 and logs the provider HTTP status', async () => {
    state.voiceThrow = Object.assign(new Error(LEAK), { status: 529 })
    const res = await writePost(jsonRequest({ idea: 'a closed deal', type: 'win' }))
    const body = await jsonBody(res)

    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'AI request failed' })
    const serialized = JSON.stringify(body)
    expect(serialized).not.toContain('secret@example.com')
    expect(serialized).not.toContain('555-010-0199')
    expect(serialized).not.toContain('sk_live_testsecret')
    expect(serialized).not.toContain('529')
    const log = logged()
    expect(log).toContain('[redacted-email]')
    expect(log).toContain('[redacted-phone]')
    expect(log).toContain('[redacted-secret]')
    expect(log).toContain('"status":529')
    expect(log).not.toContain('secret@example.com')
    expect(log).not.toContain('555-010-0199')
    expect(log).not.toContain('sk_live_testsecret')
  })

  it('hides a thrown provider string and still returns the stable message', async () => {
    state.voiceThrow = LEAK
    const res = await writePost(jsonRequest({ idea: 'a closed deal', type: 'win' }))
    const body = await jsonBody(res)

    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'AI request failed' })
    expect(JSON.stringify(body)).not.toContain('secret@example.com')
    expect(logged()).toContain('[redacted-email]')
    expect(logged()).not.toContain('"status"')
  })

  it('does not return a caught provider message from source', () => {
    const source = readFileSync(resolve(__dirname, '../../app/api/ai/write-post/route.ts'), 'utf8')
    expect(source).toContain('clientSafeError(')
    expect(source).not.toMatch(/error:\s*message\b/)
    expect(source).not.toMatch(/\$\{[^}]*\.message\}/)
    expect(source).not.toMatch(/error:\s*[A-Za-z0-9_?]+\.message/)
  })
})
