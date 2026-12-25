import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loginHrefFor } from '@/lib/auth/gatedIntent'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { publicPageMetadata } from '@/lib/seo/canonical'
import { seriesEffectiveTier } from '@/lib/entitlements'
import { MasterSalesBridgeCard } from '@/components/academy/MasterSalesBridgeCard'
import { MssCurriculumAccordion } from '@/components/academy/MssCurriculumAccordion'
import { MssHero } from '@/components/academy/MssHero'
import { MssVipBanner } from '@/components/academy/MssVipBanner'
import {
  MASTER_SALES_SERIES_PATH,
  MASTER_SALES_SERIES_TITLE,
  canViewMasterSalesContent,
  isMasterSalesAdminRole,
  mssHasPaidSeriesAccess,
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
  const supabase = await createClient()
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
  const paidAccess = isAdmin || mssHasPaidSeriesAccess(
    seriesEffectiveTier(profile.tier, profile.tier_status),
  )

  return (
    <div className="mss-page">
      <MssHero lessons={views} unpublished={!course?.is_published} />
      <MssCurriculumAccordion lessons={views} paidAccess={paidAccess} />
      <MssVipBanner hidden={paidAccess} />
      <div className="mss-wrap">
        <MasterSalesBridgeCard
          defaultName={profile.display_name ?? profile.full_name ?? ''}
          defaultEmail={profile.email ?? ''}
          sourcePlacement="series-overview"
        />
      </div>
    </div>
  )
}
