import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { EventDetailHero } from '@/components/events/EventDetailHero'
import { hasTierAccess } from '@/lib/tier'
import type { EventItem, EventType } from '@/lib/events/types'
import { loginHrefFor } from '@/lib/auth/gatedIntent'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { eventPrivilegedColumns, privilegedEventSelect } from '@/lib/events/eventColumns'
import { eventCityFromRow, privilegedEventUrls } from '@/lib/events/privilegedUrls'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ eventId: string }>
}

export default async function EventDetailPage(props: Props) {
  const params = await props.params;
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) redirect(loginHrefFor(`/events/${params.eventId}`))

  const columns = await eventPrivilegedColumns()
  const [{ data: row }, regResult] = await Promise.all([
    adminClient
      .from('events')
      .select(privilegedEventSelect(columns))
      .eq('id', params.eventId)
      .single(),
    supabase
      .from('event_registrations')
      .select('event_id')
      .eq('user_id', profile.id)
      .eq('event_id', params.eventId)
      .maybeSingle(),
  ])

  if (!row) notFound()
  if (!row.is_published && profile.role !== 'admin') notFound()

  const isRegistered = !!regResult.data
  const urls = privilegedEventUrls(row, {
    userTier: profile.tier,
    isRegistered,
    isAdmin: profile.role === 'admin',
  })
  const event: EventItem = {
    id: row.id,
    title: row.title,
    description: row.description,
    eventType: row.event_type as EventType,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    zoomUrl: urls.zoomUrl,
    recordingUrl: urls.recordingUrl,
    imageUrl: row.image_url ?? null,
    city: eventCityFromRow(row),
    requiredTier: row.required_tier as 'community' | 'vip' | 'pro' | null,
    registrationCount: row.registration_count,
    isRegistered,
    hasAccess: hasTierAccess(profile.tier as 'community' | 'vip' | 'pro' | null, row.required_tier as 'community' | 'vip' | 'pro' | null),
    isPublished: row.is_published,
  }

  return (
    <div className="ep-page-pad px-8 pb-6 max-w-4xl mx-auto w-full" style={{ backgroundColor: '#faf9f7', minHeight: '100%' }}>
      <div className="mb-4">
        <Link
          href="/events"
          className="font-condensed font-semibold uppercase tracking-wide text-[11px] text-[#7a8a96] hover:text-[#1b3c5a] transition-colors"
        >
          ← Back to Events
        </Link>
      </div>
      <EventDetailHero event={event} />
    </div>
  )
}
