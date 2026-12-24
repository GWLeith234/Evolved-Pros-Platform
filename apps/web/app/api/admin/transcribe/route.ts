export const dynamic = 'force-dynamic'
// Allow up to 5 minutes for long audio files
export const maxDuration = 300

import OpenAI from 'openai'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requireAdminApi } from '@/lib/admin/helpers'
import { logProviderError } from '@/lib/http/clientError'
import { fetchPublicResource } from '@/lib/http/publicFetch'

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

const adminClient = createSupabaseClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(request: Request) {
  const guard = await requireAdminApi()
  if (guard instanceof Response) return guard

  let episodeId: string
  let audioUrl: string
  try {
    const body = await request.json()
    episodeId = body.episodeId
    audioUrl = body.audioUrl
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!episodeId || typeof episodeId !== 'string') {
    return NextResponse.json({ error: 'episodeId is required' }, { status: 422 })
  }
  if (!audioUrl || typeof audioUrl !== 'string') {
    return NextResponse.json({ error: 'audioUrl is required' }, { status: 422 })
  }
  audioUrl = audioUrl.trim()

  // The URL is request input. Refuse private, link-local, and metadata targets
  // before the bytes are downloaded or sent to Whisper.
  const fetched = await fetchPublicResource(audioUrl, {
    cache: 'no-store',
    timeoutMs: 30_000,
  })
  if (!fetched.ok) {
    const error = fetched.reason === 'network'
      ? 'Could not reach audio URL'
      : 'audioUrl must be a public http(s) URL'
    return NextResponse.json({ error }, { status: 422 })
  }
  const audioResponse = fetched.response
  if (!audioResponse.ok) {
    await audioResponse.body?.cancel().catch(() => undefined)
    return NextResponse.json(
      { error: `Failed to fetch audio: HTTP ${audioResponse.status}` },
      { status: 422 }
    )
  }

  const audioBlob = await audioResponse.blob()
  const audioFile = new File([audioBlob], 'episode.mp3', { type: 'audio/mpeg' })

  // Send to Whisper
  let transcription: string
  try {
    const result = await openai.audio.transcriptions.create({
      file: audioFile,
      model: 'whisper-1',
      response_format: 'text',
    })
    transcription = result as unknown as string
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Whisper transcription failed'
    return NextResponse.json({ error: msg }, { status: 500 })
  }

  // Persist to episodes table
  const { error: updateError } = await adminClient
    .from('episodes')
    .update({ transcript: transcription })
    .eq('id', episodeId)

  if (updateError) {
    logProviderError('[POST /api/admin/transcribe] transcript save failed', updateError)
    return NextResponse.json(
      { error: 'Transcript generated but failed to save.' },
      { status: 500 }
    )
  }

  return NextResponse.json({ success: true, transcript: transcription })
}
