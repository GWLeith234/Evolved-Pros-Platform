import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { hasTierAccess } from '@/lib/tier'
import type { EventItem, EventType } from '@/lib/events/types'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { eventPrivilegedColumns, privilegedEventSelect } from '@/lib/events/eventColumns'
import { eventCityFromRow, privilegedEventUrls } from '@/lib/events/privilegedUrls'
import { withoutConquerLocal } from '@/lib/events/nextEvent'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const typeFilter = searchParams.get('type') as EventType | null
  const upcomingOnly = searchParams.get('upcoming') !== 'false'
  const limit = Math.min(parseInt(searchParams.get('limit') ?? '50', 10), 100)
  const cursor = searchParams.get('cursor') ?? ''

  const columns = await eventPrivilegedColumns()
  let query = adminClient
    .from('events')
    .select(privilegedEventSelect(columns))
    .eq('is_published', true)
    .order('starts_at', { ascending: upcomingOnly })
    .limit(limit + 1)

  if (upcomingOnly) {
    query = query.gt('starts_at', new Date().toISOString())
  } else {
    query = query.lte('starts_at', new Date().toISOString())
  }

  if (typeFilter) query = query.eq('event_type', typeFilter)
  if (cursor) {
    query = upcomingOnly
      ? query.gt('starts_at', cursor)
      : query.lt('starts_at', cursor)
  }

  const { data: rows, error } = await query
  if (error) return NextResponse.json({ error: 'Failed to fetch events' }, { status: 500 })

  const allRows = withoutConquerLocal(rows ?? [])
  const hasMore = allRows.length > limit
  const page = allRows.slice(0, limit)
  const nextCursor = hasMore && page.length > 0 ? page[page.length - 1].starts_at : null

  // Fetch user's registrations for these event IDs
  const eventIds = page.map(e => e.id)
  const { data: regs } = eventIds.length > 0
    ? await supabase
        .from('event_registrations')
        .select('event_id')
        .eq('user_id', profile.id)
        .in('event_id', eventIds)
    : { data: [] }

  const registeredIds = new Set((regs ?? []).map(r => r.event_id))

  const events: EventItem[] = page.map(e => {
    const isRegistered = registeredIds.has(e.id)
    const access = hasTierAccess(profile.tier, e.required_tier as 'community' | 'vip' | 'pro' | null)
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
      zoomUrl: urls.zoomUrl,
      recordingUrl: urls.recordingUrl,
      imageUrl: e.image_url,
      city: eventCityFromRow(e),
      requiredTier: e.required_tier as 'community' | 'vip' | 'pro' | null,
      registrationCount: e.registration_count,
      isRegistered,
      hasAccess: access,
      isPublished: e.is_published,
    }
  })

  return NextResponse.json({ events, nextCursor, hasMore })
}
