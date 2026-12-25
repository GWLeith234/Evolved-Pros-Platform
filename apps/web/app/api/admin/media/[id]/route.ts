import { clientSafeError } from '@/lib/http/clientError'
import { mediaStoryPublicUrl, podcastEpisodePublicUrl, queueIndexNowPing } from '@/lib/seo/indexnow'
import { NextResponse } from 'next/server'
import { requireAdminApi } from '@/lib/admin/helpers'
import { adminClient } from '@/lib/supabase/admin'
import { featuredImageForPublish } from '@/lib/media/heroPublishGuard'
import { publishHeroGate } from '@/lib/media/heroReachable'
import { mediaStoryWriteFailure } from '@/lib/media/mediaStoryWrite'
import { stripLeadingTitle } from '@/lib/media/storyBody'
import { mediaStoryUpdateFromBody } from '@/lib/media/storyPatch'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const check = await requireAdminApi()
  if (check instanceof Response) return check

  const { data, error } = await adminClient
    .from('media_stories')
    .select('*')
    .eq('id', params.id)
    .single()

  if (error) {
    return NextResponse.json(
      { error: clientSafeError('[GET /api/admin/media/[id]]', error, 'Not found') },
      { status: 404 },
    )
  }
  return NextResponse.json(data)
}

export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const check = await requireAdminApi()
  if (check instanceof Response) return check

  let body: Record<string, unknown>
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const publishing = body.is_published === true
  const { data: current } = publishing
    ? await adminClient
        .from('media_stories')
        .select('featured_image_url')
        .eq('id', params.id)
        .maybeSingle()
    : { data: null }

  if (publishing) {
    const featuredImageUrl = featuredImageForPublish({
      bodyHasImage: Object.prototype.hasOwnProperty.call(body, 'featured_image_url'),
      bodyImage: body.featured_image_url,
      currentImage: current?.featured_image_url,
    })
    const decision = await publishHeroGate({
      isPublished: true,
      featuredImageUrl,
    })
    if (!decision.allow) {
      return NextResponse.json({ error: decision.error }, { status: 422 })
    }
  }

  const update = mediaStoryUpdateFromBody(body, new Date().toISOString())
  if (!update) {
    return NextResponse.json({ error: 'source_url must be an http(s) URL.' }, { status: 422 })
  }

  if (typeof update.body === 'string') {
    let title = typeof update.title === 'string' ? update.title : ''
    if (!title) {
      const { data: existing } = await adminClient
        .from('media_stories')
        .select('title')
        .eq('id', params.id)
        .maybeSingle()
      title = existing?.title ?? ''
    }
    if (title) update.body = stripLeadingTitle(update.body, title)
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: 'No valid fields' }, { status: 422 })
  }

  const { data, error } = await adminClient
    .from('media_stories')
    .update(update)
    .eq('id', params.id)
    .select()
    .single()

  if (error) {
    const failure = mediaStoryWriteFailure(error)
    return NextResponse.json({ error: failure.error }, { status: failure.status })
  }
  // Tell Bing/IndexNow about the public story URL (no-op without INDEXNOW_KEY).
  if (data.is_published) queueIndexNowPing([mediaStoryPublicUrl(data)])

  // Member alerts are inserted by notify_media_published() (migration 106)
  // in this same write. Do not call notifyMediaPublished here.

  const hero = !data.is_published && !data.featured_image_url
    ? (await import('@/lib/media/generateHero')).queueDraftHero({
        id: data.id,
        slug: data.slug,
        title: data.title,
        excerpt: data.excerpt,
        dek: data.seo_description,
      })
    : undefined

  return NextResponse.json(hero ? { ...data, hero } : data)
}

export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const check = await requireAdminApi()
  if (check instanceof Response) return check

  const { error } = await adminClient
    .from('media_stories')
    .delete()
    .eq('id', params.id)

  if (error) {
    return NextResponse.json(
      { error: clientSafeError('[DELETE /api/admin/media/[id]]', error, 'Could not delete that story.') },
      { status: 500 },
    )
  }
  return NextResponse.json({ ok: true })
}
