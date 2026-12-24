/**
 * POST /api/ai/write-post used to put the thrown provider message on the
 * JSON body. The call keeps status 500, returns a stable message, and leaves
 * the provider HTTP status in a redacted server log.
 *
 * A non-JSON model reply stays 502. The log keeps lengths and an error kind,
 * not the member idea or the model text.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const LEAK =
  '529 overloaded secret@example.com Caller 555-010-0199 sk_live_testsecret'

const state = vi.hoisted(() => ({
  profile: { id: 'user-1' } as { id: string } | null,
  voiceThrow: null as unknown,
  voiceText: null as string | null,
  parseThrow: null as unknown,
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
    return state.voiceText ?? '{"content":"A field note.","suggested_pillar":"foundation"}'
  },
  parseJsonResponse: (raw: string) => {
    if (state.parseThrow) throw state.parseThrow
    return JSON.parse(raw)
  },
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
  let logSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    state.profile = { id: 'user-1' }
    state.voiceThrow = null
    state.voiceText = null
    state.parseThrow = null
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    errorSpy.mockRestore()
    logSpy.mockRestore()
  })

  function serializeArg(value: unknown): string {
    if (typeof value === 'string') return value
    if (value instanceof Error) {
      const fields: Record<string, unknown> = { name: value.name, message: value.message }
      for (const key of Object.keys(value)) {
        fields[key] = (value as unknown as Record<string, unknown>)[key]
      }
      return JSON.stringify(fields)
    }
    return JSON.stringify(value)
  }

  function logged(): string {
    return [...errorSpy.mock.calls, ...logSpy.mock.calls]
      .map(call => call.map(serializeArg).join(' '))
      .join('\n')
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

  it('logs a JSON parse failure without the idea or the raw model text', async () => {
    const idea = 'IDEA9f3c2a private note about Dana at Northwind'
    const raw = `${idea}\nMODELRAW7c1e not json, just a story about the member`
    state.voiceText = raw

    const res = await writePost(jsonRequest({ idea, type: 'win' }))
    const body = await jsonBody(res)

    expect(res.status).toBe(502)
    expect(body).toEqual({ error: 'AI returned non-JSON output. Try again.' })
    expect(JSON.stringify(body)).not.toContain('IDEA9f3c2a')
    expect(JSON.stringify(body)).not.toContain('MODELRAW7c1e')
    expect(JSON.stringify(body)).not.toContain('Northwind')

    const log = logged()
    expect(log).not.toContain('IDEA9f3c2a')
    expect(log).not.toContain('MODELRAW7c1e')
    expect(log).not.toContain('Northwind')
    expect(log).not.toContain('Dana')
    expect(log).toContain('[ai/write-post] JSON parse failed')
    expect(log).toContain(`"ideaLength":${idea.length}`)
    expect(log).toContain(`"rawLength":${raw.length}`)
    expect(log).toContain('"errorKind":"SyntaxError"')
    expect(log).not.toContain('"status"')
  })

  it('logs a provider status on parse failure without the error text', async () => {
    const idea = 'IDEA9f3c2a private note about Dana at Northwind'
    const raw = 'MODELRAW7c1e leaked model body'
    state.voiceText = raw
    state.parseThrow = Object.assign(new Error(`parse blew up ${idea} ${raw}`), { status: 529 })

    const res = await writePost(jsonRequest({ idea, type: 'win' }))
    const body = await jsonBody(res)

    expect(res.status).toBe(502)
    expect(body).toEqual({ error: 'AI returned non-JSON output. Try again.' })

    const log = logged()
    expect(log).toContain('"status":529')
    expect(log).toContain('"errorKind":"Error"')
    expect(log).toContain(`"ideaLength":${idea.length}`)
    expect(log).toContain(`"rawLength":${raw.length}`)
    expect(log).not.toContain('IDEA9f3c2a')
    expect(log).not.toContain('MODELRAW7c1e')
    expect(log).not.toContain('parse blew up')
    expect(log).not.toContain('Northwind')
  })

  it('does not return a caught provider message from source', () => {
    const source = readFileSync(resolve(__dirname, '../../app/api/ai/write-post/route.ts'), 'utf8')
    expect(source).toContain('clientSafeError(')
    expect(source).not.toMatch(/error:\s*message\b/)
    expect(source).not.toMatch(/\$\{[^}]*\.message\}/)
    expect(source).not.toMatch(/error:\s*[A-Za-z0-9_?]+\.message/)
  })
})
