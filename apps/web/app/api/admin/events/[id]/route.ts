export const dynamic = 'force-dynamic'

import { adminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { requireAdminApi } from '@/lib/admin/helpers'
import { clientSafeError, logProviderError } from '@/lib/http/clientError'
import { notifyEventPublished } from '@/lib/notifications/fanout'
import { resolveCityStockWithSearch } from '@/lib/events/cityStockFetch'
import { eventSelectColumns } from '@/lib/events/eventColumns'

const ADMIN_EVENT_CURRENT_COLUMNS = 'is_published, city, image_url' as const

export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireAdminApi()
  if (auth instanceof Response) return auth

  let body: Record<string, unknown>
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }

  // required_tier excluded — tier_access is the new standard
  const allowed = ['title', 'description', 'tagline', 'cta_text', 'pillar', 'event_type', 'starts_at', 'ends_at', 'zoom_url', 'recording_url', 'image_url', 'city', 'tier_access', 'is_published', 'is_draft'] as const
  const update: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) update[key] = body[key]
  }

  const needsCityResolve = 'city' in update || 'image_url' in update
  const publishing = update.is_published === true
  const currentSelect = await eventSelectColumns(ADMIN_EVENT_CURRENT_COLUMNS)
  const { data: current } = needsCityResolve || publishing
    ? await adminClient
        .from('events')
        .select(currentSelect as typeof ADMIN_EVENT_CURRENT_COLUMNS)
        .eq('id', params.id)
        .maybeSingle()
    : { data: null }

  if (needsCityResolve) {
    const cityStock = await resolveCityStockWithSearch({
      city: 'city' in update
        ? (typeof update.city === 'string' ? update.city : null)
        : current?.city ?? null,
      imageUrl: 'image_url' in update
        ? (typeof update.image_url === 'string' ? update.image_url : null)
        : current?.image_url ?? null,
    })
    update.city = cityStock.city
    update.image_url = cityStock.imageUrl
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: 'No valid fields' }, { status: 422 })
  }

  // RLS-FIX: adminClient — see events/route.ts.
  const { data, error } = await adminClient
    .from('events')
    .update(update)
    .eq('id', params.id)
    .select()
    .single()

  if (error || !data) {
    return NextResponse.json({
      error: error
        ? clientSafeError('[PATCH /api/admin/events/[id]]', error, 'Update failed')
        : 'Update failed',
    }, { status: 500 })
  }
  if (publishing && current && !current.is_published && data.is_published) {
    void notifyEventPublished({
      eventId: data.id,
      title: data.title,
      eventType: data.event_type,
    })
  }
  return NextResponse.json(data)
}

export async function DELETE(_request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireAdminApi()
  if (auth instanceof Response) return auth

  const { error } = await adminClient.from('events').delete().eq('id', params.id)
  if (error) {
    logProviderError('[DELETE /api/admin/events/[id]]', error)
    return NextResponse.json({ error: 'Delete failed' }, { status: 500 })
  }
  return new NextResponse(null, { status: 204 })
}
