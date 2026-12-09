/**
 * PATCH /api/admin/products and the transcript save on
 * POST /api/admin/transcribe used to put PostgREST `error.message` on the
 * JSON body. These calls keep status 500, return a stable message, and leave
 * the constraint name in a redacted server log. A source scan covers every
 * admin route so a direct `.message` or String(err) interpolation cannot
 * land in a response again.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const LEAK = {
  code: '23505',
  message: 'duplicate key value violates unique constraint "users_email_key"',
  details: 'Key (email)=(secret@example.com) already exists. Caller 555-010-0199.',
  hint: 'See public.users',
}

const SECRET = 'secret@example.com'
const PHONE = '555-010-0199'

type Row = { data: unknown; error: typeof LEAK | null }

const state = vi.hoisted(() => ({
  queues: {} as Record<string, Row[]>,
  transcriptError: null as typeof LEAK | null,
}))

function queryResult(value: Row) {
  const node: Record<string, unknown> = {
    then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(value).then(resolve, reject),
  }
  for (const method of ['select', 'eq', 'neq', 'order', 'limit', 'in', 'update']) {
    node[method] = () => node
  }
  return node
}

vi.mock('@/lib/admin/helpers', () => ({
  requireAdminApi: async () => ({ userId: 'admin-1' }),
}))

vi.mock('@/lib/supabase/admin', () => ({
  adminClient: {
    from: (table: string) => {
      const queue = state.queues[table]
      const next = queue && queue.length > 0 ? queue.shift()! : { data: null, error: null }
      return queryResult(next)
    },
  },
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => ({
      update: () => ({
        eq: async () => ({ error: state.transcriptError }),
      }),
    }),
  }),
}))

vi.mock('openai', () => ({
  default: class OpenAI {
    audio = { transcriptions: { create: async () => 'transcribed line' } }
  },
}))

vi.mock('@/lib/http/publicFetch', () => ({
  fetchPublicResource: async () => ({
    ok: true as const,
    url: 'https://audio.example/file.mp3',
    response: new Response('audio-bytes', { status: 200 }),
  }),
}))

import { PATCH as patchProducts } from '@/app/api/admin/products/route'
import { POST as transcribe } from '@/app/api/admin/transcribe/route'

const PROVIDER_MESSAGE_IN_RESPONSE = [
  /error:\s*[A-Za-z0-9_?]+\.message/,
  /\+\s*[A-Za-z0-9_?]+\.message/,
  /\$\{[^}]*\.message\}/,
  /error:\s*String\(\s*err(?:or)?\s*\)/,
  /\$\{[^}]*String\(\s*err(?:or)?\s*\)[^}]*\}/,
]

function adminRouteFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name)
    if (entry.isDirectory()) out.push(...adminRouteFiles(full))
    else if (entry.name === 'route.ts' || entry.name === 'route.tsx') out.push(full)
  }
  return out
}

function jsonRequest(url: string, method: string, body: unknown): Request {
  return new Request(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function jsonBody(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>
}

describe('admin catalogue and transcribe routes hide provider error text', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    state.queues = {}
    state.transcriptError = null
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    errorSpy.mockRestore()
  })

  function logged(): string {
    return errorSpy.mock.calls.map(call => JSON.stringify(call)).join('\n')
  }

  function assertHidden(body: Record<string, unknown>) {
    const serialized = JSON.stringify(body)
    expect(serialized).not.toContain(SECRET)
    expect(serialized).not.toContain(PHONE)
    expect(serialized).not.toContain('users_email_key')
    expect(serialized).not.toContain('23505')
    expect(serialized).not.toContain('public.users')
    const log = logged()
    expect(log).not.toContain(SECRET)
    expect(log).not.toContain(PHONE)
    expect(log).toContain('[redacted-email]')
    expect(log).toContain('[redacted-phone]')
    expect(log).toContain('users_email_key')
    expect(log).toContain('23505')
  }

  it('PATCH /api/admin/products hides a price update failure', async () => {
    state.queues.prices = [{ data: null, error: LEAK }]
    const res = await patchProducts(jsonRequest('http://localhost/api/admin/products', 'PATCH', {
      priceUpdates: [{ id: 'price-1', unit_amount: 14900 }],
    }))
    const body = await jsonBody(res)
    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Could not update that price.' })
    assertHidden(body)
  })

  it('PATCH /api/admin/products hides a product update failure', async () => {
    state.queues.products = [{ data: null, error: LEAK }]
    const res = await patchProducts(jsonRequest('http://localhost/api/admin/products', 'PATCH', {
      productUpdates: [{ id: 'product-1', active: false }],
    }))
    const body = await jsonBody(res)
    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Could not update that product.' })
    assertHidden(body)
  })

  it('POST /api/admin/transcribe hides a transcript save failure', async () => {
    state.transcriptError = LEAK
    const res = await transcribe(jsonRequest('http://localhost/api/admin/transcribe', 'POST', {
      episodeId: 'ep-1',
      audioUrl: 'https://audio.example/file.mp3',
    }))
    const body = await jsonBody(res)
    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Transcript generated but failed to save.' })
    assertHidden(body)
  })

  it('admin route sources do not return a provider message', () => {
    const root = resolve(__dirname, '../../app/api/admin')
    const files = adminRouteFiles(root)
    expect(files.length).toBeGreaterThan(10)
    for (const file of files) {
      const source = readFileSync(file, 'utf8')
      for (const pattern of PROVIDER_MESSAGE_IN_RESPONSE) {
        expect(source, file).not.toMatch(pattern)
      }
    }
  })

  it('source scan catches a provider message or String(err) in a response', () => {
    const samples = [
      '{ error: error.message }',
      '{ error: error?.message }',
      "{ error: 'save failed: ' + updateError.message }",
      '{ error: `${error.message}` }',
      '{ error: String(err) }',
      '{ error: String(error) }',
      '{ error: `${String(err)}` }',
      '{ error: `${String(error)}` }',
    ]
    for (const sample of samples) {
      expect(
        PROVIDER_MESSAGE_IN_RESPONSE.some(pattern => pattern.test(sample)),
        sample,
      ).toBe(true)
    }
    const loggedOnly = [
      "console.error(label, error.message)",
      'logProviderError(label, error)',
      'const message = err instanceof Error ? err.message : String(err)',
    ]
    for (const sample of loggedOnly) {
      for (const pattern of PROVIDER_MESSAGE_IN_RESPONSE) {
        expect(sample, sample).not.toMatch(pattern)
      }
    }
  })
})
