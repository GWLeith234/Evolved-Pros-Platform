import { adminClient } from '@/lib/supabase/admin'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AdminPageHeader } from '@/components/admin/template'
import { MediaStoryForm } from '../../MediaStoryForm'
import { CrossPostPanel } from '@/components/admin/media/CrossPostPanel'

export const dynamic = 'force-dynamic'

export default async function EditMediaStoryPage(
  props: {
    params: Promise<{ id: string }>
    searchParams?: Promise<{ hero?: string }>
  }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  // RSC prefetch guard — redirect() during a prefetch yields a 503 because
  // Next can't pack a redirect into the streamed RSC payload. Render
  // nothing on prefetch; the real navigation re-renders with full data.
  const h = await headers()
  if (h.get('RSC') === '1' || h.get('Next-Router-Prefetch') === '1') {
    return null
  }

  const { data: story, error } = await adminClient
    .from('media_stories')
    .select('*')
    .eq('id', params.id)
    .single()

  if (error || !story) redirect('/admin/media')

  return (
    <div className="px-4 sm:px-8 py-6">
      <AdminPageHeader
        title="Edit Story"
        subline="Update a Pros Media story. Publish still asks for confirm."
      />
      <MediaStoryForm
        isEdit
        heroStatus={searchParams?.hero ?? null}
        initial={{
          id: story.id,
          title: story.title,
          slug: story.slug,
          excerpt: story.excerpt ?? '',
          body: story.body ?? '',
          pillar: story.pillar ?? '',
          tags: Array.isArray(story.tags) ? (story.tags as string[]).join(', ') : '',
          story_type: story.story_type,
          source_url: story.source_url ?? '',
          source_name: story.source_name ?? '',
          featured_image_url: story.featured_image_url ?? '',
          author: story.author ?? 'George Leith',
          seo_title: story.seo_title ?? '',
          seo_description: story.seo_description ?? '',
          is_featured: story.is_featured ?? false,
        }}
      />

      {story.is_published && (
        <CrossPostPanel
          title={story.title}
          body={story.body ?? ''}
          slug={story.slug}
          pillar={story.pillar ?? ''}
        />
      )}
    </div>
  )
}
