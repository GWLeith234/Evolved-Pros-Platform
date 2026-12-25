export const dynamic = 'force-dynamic'

import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { clientSafeError } from '@/lib/http/clientError'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'

async function readAttendingCount(eventId: string): Promise<number> {
  // events.attending_count is added in migration 034 — types regen lands
  // after the migration runs, so cast through `any` until then.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (adminClient as any)
    .from('events')
    .select('attending_count')
    .eq('id', eventId)
    .single() as { data: { attending_count: number } | null }
  return data?.attending_count ?? 0
}

export async function POST(_request: Request, props: { params: Promise<{ eventId: string }> }) {
  const params = await props.params;
  const profile = await resolveCurrentUser(await createClient())
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Idempotent — clicking "Add to my events" twice doesn't error.
  // `event_rsvps` is added in migration 034 — types.ts is regenerated after
  // the migration runs, so cast through `any` until that lands.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (adminClient as any)
    .from('event_rsvps')
    .upsert(
      { user_id: profile.id, event_id: params.eventId },
      { onConflict: 'user_id,event_id', ignoreDuplicates: true },
    )
  if (error) {
    return NextResponse.json(
      { error: clientSafeError('[POST /api/events/[eventId]/rsvp]', error, 'Could not save your RSVP.') },
      { status: 500 },
    )
  }

  const attending_count = await readAttendingCount(params.eventId)
  return NextResponse.json({ ok: true, attending_count })
}

export async function DELETE(_request: Request, props: { params: Promise<{ eventId: string }> }) {
  const params = await props.params;
  const profile = await resolveCurrentUser(await createClient())
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (adminClient as any)
    .from('event_rsvps')
    .delete()
    .eq('user_id', profile.id)
    .eq('event_id', params.eventId)
  if (error) {
    return NextResponse.json(
      { error: clientSafeError('[DELETE /api/events/[eventId]/rsvp]', error, 'Could not remove your RSVP.') },
      { status: 500 },
    )
  }

  const attending_count = await readAttendingCount(params.eventId)
  return NextResponse.json({ ok: true, attending_count })
}
