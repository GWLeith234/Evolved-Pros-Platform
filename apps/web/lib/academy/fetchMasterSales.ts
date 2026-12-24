import 'server-only'
import { adminClient } from '@/lib/supabase/admin'
import { canOpenSeriesLesson } from '@/lib/entitlements'
import {
  MASTER_SALES_SERIES_SLUG,
  MSS_CATALOG,
  catalogLesson,
  draftDescription,
  draftEvolvedUpdate,
  draftPlaybook,
  draftTakeaways,
  parseLessonSlug,
  parseModuleSlug,
  type MssCatalogLesson,
} from '@/lib/academy/masterSalesSeries'
import { asKeyTakeaways } from '@/lib/academy/takeaways'
import { asPlaybook, type MssPlaybookStep } from '@/lib/academy/masterSalesSeries'

export interface MssCourseRow {
  id: string
  slug: string
  title: string
  description: string | null
  required_tier: string
  is_published: boolean
  pillar_number: number
}

export interface MssLessonRow {
  id: string
  slug: string
  title: string
  description: string | null
  duration_seconds: number | null
  sort_order: number
  is_published: boolean
  module_number: number | null
  required_tier: string | null
  audio_path: string | null
  playbook: unknown
  evolved_update: string | null
  worksheet_path: string | null
  key_takeaways: unknown
}

export interface MssLessonView {
  id: string
  slug: string
  title: string
  moduleNumber: number
  moduleSlug: string
  lessonNumber: number
  durationSeconds: number | null
  requiredTier: string
  isLocked: boolean
  completedAt: string | null
  href: string
}

function moduleSlugFor(n: number | null | undefined): string {
  return `module-${n ?? 0}`
}

export async function fetchMasterSalesCourse(): Promise<MssCourseRow | null> {
  const { data } = await adminClient
    .from('courses')
    .select('id, slug, title, description, required_tier, is_published, pillar_number')
    .eq('slug', MASTER_SALES_SERIES_SLUG)
    .maybeSingle()
  return (data as MssCourseRow | null) ?? null
}

export async function fetchMasterSalesLessons(): Promise<MssLessonRow[]> {
  const course = await fetchMasterSalesCourse()
  if (!course) return []
  const { data } = await adminClient
    .from('lessons')
    .select(
      'id, slug, title, description, duration_seconds, sort_order, is_published, module_number, required_tier, audio_path, playbook, evolved_update, worksheet_path, key_takeaways',
    )
    .eq('course_id', course.id)
    .order('sort_order')
  return (data as MssLessonRow[] | null) ?? []
}

export async function fetchMasterSalesLesson(
  moduleSlug: string,
  lessonSlug: string,
): Promise<{ course: MssCourseRow; lesson: MssLessonRow; catalog: MssCatalogLesson } | null> {
  const catalog = catalogLesson(moduleSlug, lessonSlug)
  if (!catalog) return null
  const course = await fetchMasterSalesCourse()
  if (!course) return null
  const { data } = await adminClient
    .from('lessons')
    .select(
      'id, slug, title, description, duration_seconds, sort_order, is_published, module_number, required_tier, audio_path, playbook, evolved_update, worksheet_path, key_takeaways',
    )
    .eq('course_id', course.id)
    .eq('slug', lessonSlug)
    .maybeSingle()
  if (!data) return null
  const lesson = data as MssLessonRow
  if (lesson.module_number !== catalog.moduleNumber) return null
  return { course, lesson, catalog }
}

export async function fetchMasterSalesProgress(
  userId: string,
  lessonIds: string[],
): Promise<Map<string, { completed_at: string | null; watch_time_seconds: number }>> {
  const map = new Map<string, { completed_at: string | null; watch_time_seconds: number }>()
  if (lessonIds.length === 0) return map
  const { data } = await adminClient
    .from('lesson_progress')
    .select('lesson_id, completed_at, watch_time_seconds')
    .eq('user_id', userId)
    .in('lesson_id', lessonIds)
  for (const row of data ?? []) {
    map.set(row.lesson_id, {
      completed_at: row.completed_at,
      watch_time_seconds: row.watch_time_seconds ?? 0,
    })
  }
  return map
}

export function catalogFallbackLessons(): MssLessonRow[] {
  return MSS_CATALOG.map(item => ({
    id: `catalog-${item.slug}`,
    slug: item.slug,
    title: item.title,
    description: draftDescription(item.title, item.moduleName),
    duration_seconds: item.durationSeconds,
    sort_order: item.lessonNumber,
    is_published: false,
    module_number: item.moduleNumber,
    required_tier: item.requiredTier,
    audio_path: item.audioPath,
    playbook: draftPlaybook(item.title),
    evolved_update: draftEvolvedUpdate(item.title),
    worksheet_path: null,
    key_takeaways: draftTakeaways(item.title),
  }))
}

export function toLessonViews(opts: {
  lessons: MssLessonRow[]
  course: MssCourseRow | null
  tier: string | null | undefined
  tierStatus: string | null | undefined
  progress: Map<string, { completed_at: string | null; watch_time_seconds: number }>
}): MssLessonView[] {
  return opts.lessons.map(lesson => {
    const moduleNumber = lesson.module_number ?? 0
    const locked = !canOpenSeriesLesson({
      tier: opts.tier,
      tierStatus: opts.tierStatus,
      courseSlug: MASTER_SALES_SERIES_SLUG,
      moduleNumber,
      lessonRequiredTier: lesson.required_tier,
      courseRequiredTier: opts.course?.required_tier ?? 'community',
    })
    const catalog = MSS_CATALOG.find(c => c.slug === lesson.slug)
    return {
      id: lesson.id,
      slug: lesson.slug,
      title: lesson.title,
      moduleNumber,
      moduleSlug: catalog?.moduleSlug ?? moduleSlugFor(moduleNumber),
      lessonNumber: catalog?.lessonNumber ?? lesson.sort_order,
      durationSeconds: lesson.duration_seconds,
      requiredTier: lesson.required_tier ?? (moduleNumber === 1 ? 'community' : 'vip'),
      isLocked: locked,
      completedAt: opts.progress.get(lesson.id)?.completed_at ?? null,
      href: `/academy/master-sales-series/${catalog?.moduleSlug ?? moduleSlugFor(moduleNumber)}/${lesson.slug}`,
    }
  })
}

export function lessonCopy(lesson: MssLessonRow, catalog: MssCatalogLesson | null) {
  const title = lesson.title
  const moduleName = catalog?.moduleName ?? 'Master Sales Series'
  return {
    description: lesson.description?.trim() || draftDescription(title, moduleName),
    takeaways: asKeyTakeaways(lesson.key_takeaways) ?? draftTakeaways(title),
    playbook: asPlaybook(lesson.playbook) ?? (draftPlaybook(title).steps as MssPlaybookStep[]),
    evolvedUpdate: lesson.evolved_update?.trim() || draftEvolvedUpdate(title),
  }
}

export function parseSeriesParams(moduleSlug: string, lessonSlug: string) {
  return {
    moduleNumber: parseModuleSlug(moduleSlug),
    lessonNumber: parseLessonSlug(lessonSlug),
  }
}
