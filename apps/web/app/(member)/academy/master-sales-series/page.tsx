import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loginHrefFor } from '@/lib/auth/gatedIntent'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { publicPageMetadata } from '@/lib/seo/canonical'
import { MasterSalesBridgeCard } from '@/components/academy/MasterSalesBridgeCard'
import {
  MASTER_SALES_SERIES_PATH,
  MASTER_SALES_SERIES_TITLE,
  canViewMasterSalesContent,
  isMasterSalesAdminRole,
  MSS_MODULES,
  MSS_PRICE_FREE,
  MSS_PRICE_PRO,
  MSS_PRICE_VIP,
  formatLessonDuration,
} from '@/lib/academy/masterSalesSeries'
import {
  catalogFallbackLessons,
  fetchMasterSalesCourse,
  fetchMasterSalesLessons,
  fetchMasterSalesProgress,
  toLessonViews,
} from '@/lib/academy/fetchMasterSales'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = publicPageMetadata(MASTER_SALES_SERIES_PATH, {
  title: `${MASTER_SALES_SERIES_TITLE} | Evolved Pros`,
  description:
    'Forty three audio lessons from George Leith. Module 1 is free for signed-in Community members. Modules 2 to 5 open with VIP.',
})

export default async function MasterSalesSeriesPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(loginHrefFor(MASTER_SALES_SERIES_PATH))

  const profile = await resolveCurrentUser(supabase)
  if (!profile) redirect(loginHrefFor(MASTER_SALES_SERIES_PATH))

  const course = await fetchMasterSalesCourse()
  const isAdmin = isMasterSalesAdminRole(profile.role)
  if (!canViewMasterSalesContent({
    role: profile.role,
    coursePublished: course?.is_published,
  })) {
    notFound()
  }

  const dbLessons = course ? await fetchMasterSalesLessons() : []
  const visibleLessons = isAdmin
    ? dbLessons
    : dbLessons.filter(lesson => lesson.is_published)
  const lessons = visibleLessons.length > 0
    ? visibleLessons
    : isAdmin
      ? catalogFallbackLessons()
      : []
  if (!isAdmin && lessons.length === 0) notFound()
  const progress = await fetchMasterSalesProgress(
    profile.id,
    lessons.filter(l => !l.id.startsWith('catalog-')).map(l => l.id),
  )
  const views = toLessonViews({
    lessons,
    course,
    tier: profile.tier,
    tierStatus: profile.tier_status,
    progress,
  })

  const worksheets = lessons.filter(l => l.worksheet_path)

  return (
    <div className="mss-page">
      <header className="mss-hero">
        <p className="mss-kicker">Academy series</p>
        <h1>{MASTER_SALES_SERIES_TITLE}</h1>
        <p className="mss-lede">
          Five modules and 43 audio lessons. Module 1 is {MSS_PRICE_FREE} for signed-in Community members.
          Modules 2 to 5 open with VIP at {MSS_PRICE_VIP} or The Evolved Pros 99 at {MSS_PRICE_PRO}.
        </p>
        {!course?.is_published ? (
          <p className="mss-preview-note">Preview: this series stays unpublished until launch approval.</p>
        ) : null}
      </header>

      <section className="mss-modules" aria-labelledby="mss-modules-heading">
        <h2 id="mss-modules-heading">Five modules</h2>
        <ol>
          {MSS_MODULES.map(mod => (
            <li key={mod.slug}>
              <strong>Module {mod.number}.</strong> {mod.name}
              {mod.number === 1 ? ` (${MSS_PRICE_FREE})` : ` (VIP ${MSS_PRICE_VIP})`}
            </li>
          ))}
        </ol>
      </section>

      <section className="mss-lesson-list" aria-labelledby="mss-lessons-heading">
        <h2 id="mss-lessons-heading">All 43 lessons</h2>
        {MSS_MODULES.map(mod => (
          <div key={mod.slug} className="mss-module-block">
            <h3>Module {mod.number}: {mod.name}</h3>
            <ul>
              {views.filter(v => v.moduleNumber === mod.number).map(lesson => (
                <li key={lesson.slug}>
                  <Link href={lesson.href}>
                    <span>{lesson.title}</span>
                    <span>{formatLessonDuration(lesson.durationSeconds)}</span>
                    {lesson.isLocked ? <span className="mss-lock">Locked</span> : null}
                    {lesson.completedAt ? <span>Complete</span> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="mss-worksheets" aria-labelledby="mss-worksheets-heading">
        <h2 id="mss-worksheets-heading">Worksheets</h2>
        {worksheets.length === 0 ? (
          <p>Worksheets will appear here when they are attached to a lesson.</p>
        ) : (
          <ul>
            {worksheets.map(lesson => (
              <li key={lesson.id}>
                <a href={`/api/lessons/${lesson.id}/worksheet`}>{lesson.title} worksheet</a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mss-tiers" aria-labelledby="mss-tiers-heading">
        <h2 id="mss-tiers-heading">Compare access</h2>
        <table>
          <thead>
            <tr>
              <th>Plan</th>
              <th>Price</th>
              <th>Master Sales Series</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Community</td>
              <td>{MSS_PRICE_FREE}</td>
              <td>Module 1, 11 lessons</td>
            </tr>
            <tr>
              <td>VIP</td>
              <td>{MSS_PRICE_VIP}</td>
              <td>All 5 modules, 43 lessons</td>
            </tr>
            <tr>
              <td>The Evolved Pros 99</td>
              <td>{MSS_PRICE_PRO}</td>
              <td>All 5 modules, 43 lessons</td>
            </tr>
          </tbody>
        </table>
      </section>

      <MasterSalesBridgeCard
        defaultName={profile.display_name ?? profile.full_name ?? ''}
        defaultEmail={profile.email ?? ''}
        sourcePlacement="series-overview"
      />
    </div>
  )
}
