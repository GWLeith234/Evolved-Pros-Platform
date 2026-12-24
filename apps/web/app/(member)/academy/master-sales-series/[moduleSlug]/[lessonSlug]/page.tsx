import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loginHrefFor } from '@/lib/auth/gatedIntent'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { canOpenSeriesLesson } from '@/lib/entitlements'
import { publicPageMetadata } from '@/lib/seo/canonical'
import { MasterSalesAudioPlayer } from '@/components/academy/MasterSalesAudioPlayer'
import { MasterSalesBridgeCard } from '@/components/academy/MasterSalesBridgeCard'
import { MasterSalesLessonActions } from '@/components/academy/MasterSalesLessonActions'
import {
  MASTER_SALES_SERIES_PATH,
  MASTER_SALES_SERIES_SLUG,
  MASTER_SALES_SERIES_TITLE,
  canViewMasterSalesContent,
  isMasterSalesAdminRole,
  MSS_CATALOG,
  MSS_PRICE_VIP,
  catalogLesson,
  formatLessonDuration,
  mssLessonHref,
} from '@/lib/academy/masterSalesSeries'
import {
  catalogFallbackLessons,
  fetchMasterSalesCourse,
  fetchMasterSalesLesson,
  fetchMasterSalesLessons,
  fetchMasterSalesProgress,
  lessonCopy,
} from '@/lib/academy/fetchMasterSales'

export const dynamic = 'force-dynamic'

interface Props {
  params: { moduleSlug: string; lessonSlug: string }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const catalog = catalogLesson(params.moduleSlug, params.lessonSlug)
  const path = `${MASTER_SALES_SERIES_PATH}/${params.moduleSlug}/${params.lessonSlug}`
  return publicPageMetadata(path, {
    title: catalog
      ? `${catalog.title} | ${MASTER_SALES_SERIES_TITLE}`
      : MASTER_SALES_SERIES_TITLE,
    description: catalog
      ? `${catalog.title} from ${MASTER_SALES_SERIES_TITLE}.`
      : MASTER_SALES_SERIES_TITLE,
  })
}

export default async function MasterSalesLessonPage({ params }: Props) {
  const supabase = createClient()
  const returnPath = `${MASTER_SALES_SERIES_PATH}/${params.moduleSlug}/${params.lessonSlug}`
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(loginHrefFor(returnPath))

  const profile = await resolveCurrentUser(supabase)
  if (!profile) redirect(loginHrefFor(returnPath))

  const catalog = catalogLesson(params.moduleSlug, params.lessonSlug)
  if (!catalog) notFound()

  const loaded = await fetchMasterSalesLesson(params.moduleSlug, params.lessonSlug)
  const course = loaded?.course ?? (await fetchMasterSalesCourse())
  const isAdmin = isMasterSalesAdminRole(profile.role)
  if (!canViewMasterSalesContent({
    role: profile.role,
    coursePublished: course?.is_published,
    lessonPublished: loaded?.lesson.is_published,
  })) {
    notFound()
  }
  const fallback = isAdmin
    ? catalogFallbackLessons().find(l => l.slug === params.lessonSlug) ?? null
    : null
  const lesson = loaded?.lesson ?? fallback
  if (!lesson) notFound()
  if (!isAdmin && !lesson.is_published) notFound()

  const open = canOpenSeriesLesson({
    tier: profile.tier,
    tierStatus: profile.tier_status,
    courseSlug: MASTER_SALES_SERIES_SLUG,
    moduleNumber: lesson.module_number ?? catalog.moduleNumber,
    lessonRequiredTier: lesson.required_tier ?? catalog.requiredTier,
    courseRequiredTier: course?.required_tier ?? 'community',
  })

  const dbLessons = course ? await fetchMasterSalesLessons() : []
  const publishedLessons = isAdmin ? dbLessons : dbLessons.filter(row => row.is_published)
  const sequence = (publishedLessons.length > 0 ? publishedLessons : isAdmin ? catalogFallbackLessons() : [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
  const idx = sequence.findIndex(l => l.slug === lesson.slug)
  const next = idx >= 0 ? sequence[idx + 1] ?? null : null
  const nextCatalog = next ? MSS_CATALOG.find(c => c.slug === next.slug) : null

  if (!open) {
    return (
      <div className="mss-page">
        <nav className="mss-crumb">
          <Link href="/academy">Academy</Link>
          <span aria-hidden="true">/</span>
          <Link href={MASTER_SALES_SERIES_PATH}>Master Sales Series</Link>
        </nav>
        <section className="mss-upgrade">
          <p className="mss-kicker">VIP</p>
          <h1>This lesson is part of VIP</h1>
          <p>
            Modules 2 to 5 open with VIP at {MSS_PRICE_VIP}. Module 1 stays free for signed-in Community members.
          </p>
          <Link href="/pricing" className="mss-btn">Upgrade to VIP ({MSS_PRICE_VIP})</Link>
        </section>
      </div>
    )
  }

  const progressMap = lesson.id.startsWith('catalog-')
    ? new Map()
    : await fetchMasterSalesProgress(profile.id, [lesson.id])
  const progress = progressMap.get(lesson.id)
  const copy = lessonCopy(lesson, catalog)
  const nextOpen = next
    ? canOpenSeriesLesson({
        tier: profile.tier,
        tierStatus: profile.tier_status,
        courseSlug: MASTER_SALES_SERIES_SLUG,
        moduleNumber: next.module_number,
        lessonRequiredTier: next.required_tier,
        courseRequiredTier: course?.required_tier ?? 'community',
      })
    : false

  return (
    <div className="mss-page">
      <nav className="mss-crumb">
        <Link href="/academy">Academy</Link>
        <span aria-hidden="true">/</span>
        <Link href={MASTER_SALES_SERIES_PATH}>Master Sales Series</Link>
        <span aria-hidden="true">/</span>
        <span>{catalog.moduleName}</span>
      </nav>

      <header className="mss-lesson-hero">
        <p className="mss-kicker">
          Module {catalog.moduleNumber} · Lesson {catalog.lessonNumber} · {formatLessonDuration(lesson.duration_seconds)}
        </p>
        <h1>{lesson.title}</h1>
        <p>{copy.description}</p>
      </header>

      {lesson.id.startsWith('catalog-') ? (
        <p className="mss-player-empty">Audio will be available after launch approval.</p>
      ) : (
        <MasterSalesAudioPlayer
          lessonId={lesson.id}
          initialProgress={progress?.watch_time_seconds ?? 0}
        />
      )}

      <section>
        <h2>Key takeaways</h2>
        <ul>
          {copy.takeaways.map(item => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <section>
        <h2>3-step playbook</h2>
        <ol>
          {copy.playbook.map(step => (
            <li key={step.title}>
              <strong>{step.title}.</strong> {step.body}
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2>Evolved Update</h2>
        <p>{copy.evolvedUpdate}</p>
      </section>

      {lesson.worksheet_path && !lesson.id.startsWith('catalog-') ? (
        <p>
          <a href={`/api/lessons/${lesson.id}/worksheet`}>Download worksheet</a>
        </p>
      ) : null}

      {lesson.id.startsWith('catalog-') ? null : (
        <MasterSalesLessonActions
          lessonId={lesson.id}
          initialCompleted={!!progress?.completed_at}
        />
      )}

      {next && nextCatalog ? (
        <p className="mss-next">
          {nextOpen ? (
            <Link href={mssLessonHref(nextCatalog.moduleSlug, next.slug)}>
              Next lesson: {next.title}
            </Link>
          ) : (
            <Link href={mssLessonHref(nextCatalog.moduleSlug, next.slug)}>
              Next lesson is VIP ({MSS_PRICE_VIP})
            </Link>
          )}
        </p>
      ) : (
        <p className="mss-next">
          <Link href={MASTER_SALES_SERIES_PATH}>Back to the series overview</Link>
        </p>
      )}

      <MasterSalesBridgeCard
        defaultName={profile.display_name ?? profile.full_name ?? ''}
        defaultEmail={profile.email ?? ''}
        sourcePlacement="series-lesson"
        sourceContentId={catalog.clCode}
      />
    </div>
  )
}
