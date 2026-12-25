import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { storyRedirectTarget } from '@/lib/http/outboundUrl'
import { adminClient } from '@/lib/supabase/admin'
import { asMediaStoryRecord, type MediaStoryRecord } from '@/lib/media/storyRecord'
import { mediaStorySocialMetadata } from '@/lib/media/storyMeta'
import { MediaStoryDocument } from '@/components/media/MediaStoryDocument'
import { publicPageMetadata } from '@/lib/seo/canonical'
import { NOINDEX_MEDIA_PATHS } from '@/lib/media/sitemap'

export const revalidate = 3600
export const dynamicParams = true

async function fetchStory(pillar: string, slug: string): Promise<MediaStoryRecord | null> {
  const query = adminClient
    .from('media_stories')
    .select('*')
    .eq('slug', slug)
    .eq('is_published', true)
  const { data } = pillar === 'general'
    ? await query.is('pillar', null).maybeSingle()
    : await query.eq('pillar', pillar).maybeSingle()
  return asMediaStoryRecord(data)
}

export async function generateStaticParams() {
  const { data } = await adminClient
    .from('media_stories')
    .select('pillar, slug')
    .eq('is_published', true)
  return (data ?? [])
    .filter(s => s.slug)
    .map(s => ({ pillar: s.pillar ? String(s.pillar) : 'general', slug: String(s.slug) }))
}

export async function generateMetadata(props: { params: Promise<{ pillar: string; slug: string }> }): Promise<Metadata> {
  const params = await props.params;
  const story = await fetchStory(params.pillar, params.slug)
  if (!story) notFound()
  const path = `/media/${params.pillar}/${params.slug}`
  const meta = publicPageMetadata(path, mediaStorySocialMetadata(story))
  return NOINDEX_MEDIA_PATHS.has(path)
    ? { ...meta, robots: { index: false, follow: true } }
    : meta
}

export default async function StoryPage(
  props: {
    params: Promise<{ pillar: string; slug: string }>
  }
) {
  const params = await props.params;
  const story = await fetchStory(params.pillar, params.slug)
  if (!story) return notFound()

  const target = storyRedirectTarget(story.story_type, story.source_url)
  if (target) redirect(target)

  return (
    <MediaStoryDocument
      story={story}
      routePillar={params.pillar}
      routeSlug={params.slug}
    />
  )
}
