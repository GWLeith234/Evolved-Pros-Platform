import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { LessonPlayerClient } from './LessonPlayerClient'
import { LessonLayer } from './LessonLayer'
import { CompletionCertificate } from '@/components/academy/CompletionCertificate'
import { generateMuxToken } from '@/lib/mux/client'
import {
  fetchCourseBySlug,
  fetchLessonBySlug,
  fetchLessonsWithProgress,
  fetchLessonProgress,
  fetchCoursesWithProgress,
  fetchUserProfile,
} from '@/lib/academy/fetchers'
import { canOpenLesson } from '@/lib/entitlements'
import { PILLAR_CONFIG } from '@/lib/pillar-colors'
import { asTranscriptSegments } from '@/lib/academy/transcript'
import { asKeyTakeaways } from '@/lib/academy/takeaways'
import { adminClient } from '@/lib/supabase/admin'
import {
  pickAcademySponsors,
  pickScrollBanners,
} from '@/lib/sponsors/partners'
import type { SponsorAd } from '@/components/home/HomeSponsorAd'
import { SPONSOR_AD_COLUMNS } from '@/components/home/HomeSponsorAd'
import { adMatchesSurface, filterLiveAds } from '@/lib/ads/iab'

export const dynamic = 'force-dynamic'

async function fetchAcademyLessonCatalog(): Promise<SponsorAd[]> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sb = adminClient as any
    const { data: rows } = await sb
      .from('platform_ads')
      .select(SPONSOR_AD_COLUMNS + ', placement')
      .eq('is_active', true)
      .order('sort_order')
      .limit(12)
    const all = filterLiveAds((rows ?? []) as Array<SponsorAd & { placement?: string | null }>)
    if (all.length === 0) return []
    const preferred = all.filter(a => adMatchesSurface(a, 'academy'))
    return preferred.length ? preferred : all
  } catch {
    return []
  }
}

interface Props {
  params: Promise<{ pillarSlug: string; lessonSlug: string }>
}

export default async function LessonPage(props: Props) {
  const params = await props.params;
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [course, lessonRow, profile] = await Promise.all([
    fetchCourseBySlug(supabase, params.pillarSlug),
    fetchLessonBySlug(supabase, params.pillarSlug, params.lessonSlug),
    fetchUserProfile(supabase, user.id),
  ])

  if (!course || !lessonRow) notFound()

  // Server-side gate, ahead of every content fetch below (lesson body,
  // transcript, takeaways, and the signed Mux token). The course row is the
  // rank check; canOpenLesson also opens the free-tier teaser (Foundation
  // lesson 1) after migration 095 raised that course to vip.
  //
  // Bounces to the pillar page rather than /academy: that page renders the
  // upgrade panel for THIS pillar, so the member lands on the thing they asked
  // for with the price of admission on it.
  if (!canOpenLesson({
    tier: profile?.tier,
    tierStatus: profile?.tier_status,
    requiredTier: course.required_tier,
    courseSlug: course.slug,
    pillarNumber: course.pillar_number,
    sortOrder: lessonRow.sort_order,
  })) {
    redirect(`/academy/${params.pillarSlug}`)
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const profileTier = profile?.tier as any
  // lesson_progress is keyed on public.users.id (profile.id, resolved by
  // email in fetchUserProfile), not the auth session uid.
  const memberId = profile?.id ?? user.id
  const [lessons, progress, allCourses, academyCatalog] = await Promise.all([
    fetchLessonsWithProgress(supabase, params.pillarSlug, memberId, profileTier),
    fetchLessonProgress(supabase, memberId, lessonRow.id),
    fetchCoursesWithProgress(supabase, memberId, profileTier),
    fetchAcademyLessonCatalog(),
  ])

  const muxToken = lessonRow.mux_playback_id
    ? await generateMuxToken(lessonRow.mux_playback_id)
    : null

  // Pillar resolution — keyed by course.pillar_number (1-6).
  // Fixes the "PILLAR UNDEFINED" breadcrumb bug: previous code interpolated
  // pillar_number raw or queried the slug-keyed config in lib/pillars.ts
  // which uses different keys (foundation/identity/...) than the route's
  // course slugs (e.g. "strategic-approach" for pillar 4).
  const pillarConfig = PILLAR_CONFIG[course.pillar_number]
  const pillarLabel = pillarConfig?.label ?? course.title
  const pillarColor = pillarConfig?.color ?? '#FFA538'

  const lessonsSorted = [...lessons].sort((a, b) => a.sortOrder - b.sortOrder)
  const currentIdx = lessonsSorted.findIndex(l => l.id === lessonRow.id)
  const nextLesson = lessonsSorted[currentIdx + 1] ?? null

  // Course-completion takeover (preserves existing behavior).
  const isAllComplete = lessons.length > 0 && lessons.every(l => l.completedAt)
  const sortedCourses = [...allCourses].sort((a, b) => a.sortOrder - b.sortOrder)
  const thisIdx = sortedCourses.findIndex(c => c.slug === params.pillarSlug)
  const nextCourse = sortedCourses[thisIdx + 1]

  if (isAllComplete && !progress?.completed_at) {
    return (
      <div className="p-8" style={{ backgroundColor: '#0A0F18', minHeight: '100%' }}>
        <CompletionCertificate
          courseTitle={course.title}
          courseSlug={course.slug}
          memberName={profile?.display_name ?? profile?.full_name ?? 'Member'}
          completedAt={new Date().toISOString()}
          userId={memberId}
          nextCourseSlug={nextCourse?.hasAccess ? nextCourse.slug : undefined}
        />
      </div>
    )
  }

  // Author — no `author` column on lessons or courses today; default to
  // George until that field lands. Tracked as follow-up.
  const author = 'George Leith'

  return (
    <div style={{ backgroundColor: '#0A0F18', minHeight: '100%' }}>
      {/* Breadcrumb — replaces the persistent left sidebar */}
      <nav
        aria-label="Breadcrumb"
        className="academy-lesson-pad"
        style={{
          maxWidth: 1280,
          margin: '0 auto',
          padding: '16px 24px 12px',
          fontFamily: '"Barlow Condensed", sans-serif',
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: '#5A6070',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
          rowGap: 6,
        }}
      >
        <Link href="/academy" style={{ color: '#B4B0A8', textDecoration: 'none' }}>
          Academy
        </Link>
        <span aria-hidden="true">›</span>
        <Link
          href={`/academy/${course.slug}`}
          style={{ color: '#B4B0A8', textDecoration: 'none' }}
        >
          {pillarLabel}
        </Link>
        <span aria-hidden="true">›</span>
        <span aria-current="page" style={{ color: '#F5F0E8' }}>
          {lessonRow.title}
        </span>
      </nav>

      {/* Full-width player band */}
      <div
        style={{
          width: '100%',
          background: '#000',
        }}
      >
        <div style={{ maxWidth: 1280, margin: '0 auto' }}>
          <LessonPlayerClient
            embedUrl={lessonRow.embed_url}
            playbackId={lessonRow.mux_playback_id ?? ''}
            token={muxToken}
            initialProgress={progress?.watch_time_seconds ?? 0}
            lessonId={lessonRow.id}
            lessonNumber={currentIdx + 1}
            totalLessons={lessons.length}
            courseTitle={`Pillar ${course.pillar_number} — ${course.title}`}
            maxHeight={720}
          />
        </div>
      </div>

      {/* Learning layer */}
      <LessonLayer
        lesson={{
          id: lessonRow.id,
          title: lessonRow.title,
          description: lessonRow.description,
          durationSeconds: lessonRow.duration_seconds,
          // jsonb segments imported from HeyGen; null (or malformed) falls
          // back to the "Transcript coming soon" empty state.
          transcript: asTranscriptSegments(lessonRow.transcript),
          keyTakeaways: asKeyTakeaways(lessonRow.key_takeaways),
          discussionPrompt: lessonRow.discussion_prompt?.trim() || null,
        }}
        course={{ slug: course.slug, title: course.title }}
        pillar={{
          number: course.pillar_number,
          label: pillarLabel,
          color: pillarColor,
        }}
        author={author}
        isCompleted={!!progress?.completed_at}
        nextLesson={
          nextLesson
            ? {
                slug: nextLesson.slug,
                title: nextLesson.title,
                durationSeconds: nextLesson.durationSeconds,
                isLocked: nextLesson.isLocked,
              }
            : null
        }
        sponsorAds={pickAcademySponsors(academyCatalog, 6)}
        scrollBanner={pickScrollBanners(academyCatalog, 2)[0] ?? null}
      />
    </div>
  )
}
