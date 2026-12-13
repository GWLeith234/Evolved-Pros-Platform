/**
 * A handful of admin catches used to put the thrown provider message on the
 * JSON body. These calls keep the status, return a stable message, and leave
 * the constraint name in a redacted server log.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const LEAK =
  'duplicate key value violates unique constraint "users_email_key" secret@example.com Caller 555-010-0199 Bearer tok_live_abc sk_live_testsecret'

const state = vi.hoisted(() => ({
  voiceThrow: null as unknown,
  anthropicThrow: null as unknown,
  muxThrow: null as unknown,
  fetchThrow: null as unknown,
  parseThrow: null as unknown,
}))

vi.mock('@/lib/admin/helpers', () => ({
  requireAdminApi: async () => ({ userId: 'admin-1' }),
}))

vi.mock('@/lib/supabase/admin', () => ({
  adminClient: { from: () => ({ select: () => ({}) }) },
}))

vi.mock('@/lib/ai/voice', () => ({
  generateWithVoice: async () => {
    if (state.voiceThrow) throw state.voiceThrow
    return '{}'
  },
  parseJsonResponse: (raw: string) => JSON.parse(raw),
}))

vi.mock('@anthropic-ai/sdk', () => ({
  default: class Anthropic {
    messages = {
      create: async () => {
        if (state.anthropicThrow) throw state.anthropicThrow
        return { content: [{ type: 'text', text: '{"replies":["ok"]}' }] }
      },
    }
  },
}))

vi.mock('@mux/mux-node', () => ({
  default: class Mux {
    video = {
      uploads: {
        create: async () => {
          if (state.muxThrow) throw state.muxThrow
          return { url: 'https://mux.example/upload', id: 'up-1' }
        },
      },
    }
  },
}))

vi.mock('fast-xml-parser', () => ({
  XMLParser: class {
    parse() {
      if (state.parseThrow) throw state.parseThrow
      return { rss: { channel: {} } }
    }
  },
}))

import { POST as writeEpisode } from '@/app/api/admin/ai/write-episode/route'
import { POST as writeEvent } from '@/app/api/admin/ai/write-event/route'
import { POST as suggestReply } from '@/app/api/admin/community/suggest-reply/route'
import { POST as crosspost } from '@/app/api/admin/media/crosspost/route'
import { POST as muxUpload } from '@/app/api/admin/mux-upload/route'
import { POST as podcastSync } from '@/app/api/admin/podcast/sync/route'

const ROUTES = [
  'app/api/admin/ai/write-episode/route.ts',
  'app/api/admin/ai/write-event/route.ts',
  'app/api/admin/community/suggest-reply/route.ts',
  'app/api/admin/media/crosspost/route.ts',
  'app/api/admin/mux-upload/route.ts',
  'app/api/admin/podcast/sync/route.ts',
]

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function jsonBody(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>
}

describe('admin caught provider errors stay off the JSON body', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    state.voiceThrow = null
    state.anthropicThrow = null
    state.muxThrow = null
    state.fetchThrow = null
    state.parseThrow = null
    process.env.ANTHROPIC_API_KEY = 'test-anthropic-key'
    process.env.MUX_TOKEN_ID = 'mux-id'
    process.env.MUX_TOKEN_SECRET = 'mux-secret'
    process.env.PODCAST_RSS_URL = 'https://rss.example/feed.xml'
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', async () => {
      if (state.fetchThrow) throw state.fetchThrow
      return new Response('<rss></rss>', { status: 200 })
    })
  })

  afterEach(() => {
    errorSpy.mockRestore()
    vi.unstubAllGlobals()
  })

  function logged(): string {
    return errorSpy.mock.calls.map(call => JSON.stringify(call)).join('\n')
  }

  function assertHidden(body: Record<string, unknown>) {
    const serialized = JSON.stringify(body)
    expect(serialized).not.toContain('secret@example.com')
    expect(serialized).not.toContain('555-010-0199')
    expect(serialized).not.toContain('users_email_key')
    expect(serialized).not.toContain('sk_live_testsecret')
    expect(serialized).not.toContain('tok_live_abc')
    const log = logged()
    expect(log).toContain('[redacted-email]')
    expect(log).toContain('[redacted-phone]')
    expect(log).toContain('[redacted-token]')
    expect(log).toContain('[redacted-secret]')
    expect(log).toContain('users_email_key')
  }

  it('POST /api/admin/ai/write-episode hides a provider failure', async () => {
    state.voiceThrow = new Error(LEAK)
    const res = await writeEpisode(jsonRequest('http://localhost/api/admin/ai/write-episode', {
      title: 'A title long enough',
      guest_name: 'Ada',
    }))
    const body = await jsonBody(res)
    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'AI request failed' })
    assertHidden(body)
  })

  it('POST /api/admin/ai/write-event hides a provider failure', async () => {
    state.voiceThrow = new Error(LEAK)
    const res = await writeEvent(jsonRequest('http://localhost/api/admin/ai/write-event', {
      title: 'Workshop',
    }))
    const body = await jsonBody(res)
    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'AI request failed' })
    assertHidden(body)
  })

  it('POST /api/admin/community/suggest-reply hides a thrown provider string', async () => {
    state.anthropicThrow = LEAK
    const res = await suggestReply(jsonRequest('http://localhost/api/admin/community/suggest-reply', {
      postBody: 'Shipped the first draft.',
    }))
    const body = await jsonBody(res)
    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Could not suggest replies.' })
    assertHidden(body)
  })

  it('POST /api/admin/media/crosspost hides a provider failure', async () => {
    state.anthropicThrow = new Error(LEAK)
    const res = await crosspost(jsonRequest('http://localhost/api/admin/media/crosspost', {
      title: 'Owned audience',
      body: 'Count what you own.',
    }))
    const body = await jsonBody(res)
    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Could not draft that crosspost.' })
    assertHidden(body)
  })

  it('POST /api/admin/mux-upload hides a provider failure', async () => {
    state.muxThrow = new Error(LEAK)
    const res = await muxUpload()
    const body = await jsonBody(res)
    expect(res.status).toBe(500)
    expect(body).toEqual({ error: 'Mux upload failed' })
    assertHidden(body)
  })

  it('POST /api/admin/podcast/sync hides a feed fetch failure', async () => {
    state.fetchThrow = new Error(LEAK)
    const res = await podcastSync()
    const body = await jsonBody(res)
    expect(res.status).toBe(502)
    expect(body).toEqual({ error: 'RSS fetch failed.' })
    assertHidden(body)
  })

  it('POST /api/admin/podcast/sync hides an XML parse failure', async () => {
    state.parseThrow = new Error(LEAK)
    const res = await podcastSync()
    const body = await jsonBody(res)
    expect(res.status).toBe(502)
    expect(body).toEqual({ error: 'Could not parse the podcast feed.' })
    assertHidden(body)
  })

  it('these routes no longer return a caught provider message', () => {
    for (const file of ROUTES) {
      const source = readFileSync(resolve(__dirname, '../..', file), 'utf8')
      expect(source, file).toContain('clientSafeError(')
      expect(source, file).not.toMatch(/error:\s*(message|msg)\b/)
      expect(source, file).not.toMatch(/\$\{msg\}/)
      expect(source, file).not.toMatch(/\$\{[^}]*\.message\}/)
      expect(source, file).not.toMatch(/error:\s*[A-Za-z0-9_?]+\.message/)
    }
  })
})
