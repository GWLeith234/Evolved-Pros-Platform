export const dynamic = 'force-dynamic'

import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { hasTierAccess } from '@/lib/tier'
import type { EventItem, EventType } from '@/lib/events/types'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { eventPrivilegedColumns, privilegedEventSelect } from '@/lib/events/eventColumns'
import { eventCityFromRow, privilegedEventUrls } from '@/lib/events/privilegedUrls'

export const revalidate = 300

export async function GET() {
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const columns = await eventPrivilegedColumns()
  const { data: rows, error } = await adminClient
    .from('events')
    .select(privilegedEventSelect(columns))
    .eq('is_published', true)
    .not('recording_url', 'is', null)
    .lte('starts_at', new Date().toISOString())
    .order('starts_at', { ascending: false })
    .limit(50)

  if (error) return NextResponse.json({ error: 'Failed to fetch recordings' }, { status: 500 })

  const eventIds = (rows ?? []).map(e => e.id)
  const { data: regs } = eventIds.length > 0
    ? await supabase
        .from('event_registrations')
        .select('event_id')
        .eq('user_id', profile.id)
        .in('event_id', eventIds)
    : { data: [] }

  const registeredIds = new Set((regs ?? []).map(r => r.event_id))

  const events: EventItem[] = (rows ?? []).map(e => {
    const isRegistered = registeredIds.has(e.id)
    const urls = privilegedEventUrls(e, {
      userTier: profile.tier,
      isRegistered,
      isAdmin: profile.role === 'admin',
    })
    return {
      id: e.id,
      title: e.title,
      description: e.description,
      eventType: e.event_type as EventType,
      startsAt: e.starts_at,
      endsAt: e.ends_at,
      zoomUrl: null,
      recordingUrl: urls.recordingUrl,
      imageUrl: e.image_url,
      city: eventCityFromRow(e),
      requiredTier: e.required_tier as 'community' | 'vip' | 'pro' | null,
      registrationCount: e.registration_count,
      isRegistered,
      hasAccess: hasTierAccess(profile.tier, e.required_tier as 'community' | 'vip' | 'pro' | null),
      isPublished: e.is_published,
    }
  })

  return NextResponse.json({ events })
}
