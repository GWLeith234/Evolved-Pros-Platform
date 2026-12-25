/**
 * MASTER SALES SERIES by George Leith.
 *
 * Catalog, slugs, copy, and URL helpers for the academy course at
 * /academy/master-sales-series. Pages read lesson rows from the database
 * after the server gate. This module is the seed source of truth and the
 * fallback when a preview environment has not applied migrations yet.
 *
 * Copy rules: no em dashes, no en dashes, currency as $0 USD / $99 USD/mo /
 * $849 USD/mo, public URLs on https://www.evolvedpros.com.
 */

export const MASTER_SALES_SERIES_SLUG = 'master-sales-series'
export const MASTER_SALES_SERIES_TITLE = 'MASTER SALES SERIES by George Leith'
export const MASTER_SALES_SERIES_PATH = '/academy/master-sales-series'
export const MASTER_SALES_SERIES_CANONICAL =
  'https://www.evolvedpros.com/academy/master-sales-series'
export const MASTER_SALES_AUDIO_BUCKET = 'academy-audio'
export const MASTER_SALES_AUDIO_TTL_SECONDS = 2 * 60 * 60
export const MASTER_SALES_PILLAR_NUMBER = 100

export const MSS_PRICE_FREE = '$0 USD'
export const MSS_PRICE_VIP = '$99 USD/mo'
export const MSS_PRICE_PRO = '$849 USD/mo'

export const MSS_MEDIA_SERIES_LABEL = 'Academy Series'
export const MSS_MEDIA_LOCK_PHRASE = 'in the Master Sales Series'
export const MSS_MEDIA_CARD_BADGE = 'Module 1 free'
export const MSS_LESSON_COUNT = 43
export const MSS_MOBILE_PROGRESS_LABEL = 'Master Sales Series'
export const MSS_MOBILE_PROGRESS_META = 'Module 1 free'

export function isMasterSalesSeriesCourse(opts: {
  slug?: string | null
  pillarNumber?: number | null
}): boolean {
  return (
    opts.slug === MASTER_SALES_SERIES_SLUG ||
    opts.pillarNumber === MASTER_SALES_PILLAR_NUMBER
  )
}

/**
 * Public /media/academy catalog order. Master Sales Series (pillar 100)
 * leads so it is the first card, ahead of Pillars 1 to 6.
 */
export function promoteMasterSalesSeriesFirst<T extends {
  slug?: string | null
  pillar_number?: number | null
}>(courses: readonly T[]): T[] {
  const series: T[] = []
  const rest: T[] = []
  for (const course of courses) {
    if (isMasterSalesSeriesCourse({ slug: course.slug, pillarNumber: course.pillar_number })) {
      series.push(course)
    } else {
      rest.push(course)
    }
  }
  return [...series, ...rest]
}

export function mediaAcademyPreviewHeader(opts: {
  slug?: string | null
  pillarNumber?: number | null
  pillarLabel: string
}): string {
  if (isMasterSalesSeriesCourse(opts)) {
    return `Academy Preview · ${MSS_MEDIA_SERIES_LABEL}`
  }
  return `Academy Preview · ${opts.pillarLabel} Pillar`
}

export function mediaAcademyPreviewFallback(opts: {
  slug?: string | null
  pillarNumber?: number | null
  pillarLabel: string
}): string {
  if (isMasterSalesSeriesCourse(opts)) {
    return 'This lesson covers key concepts in the Master Sales Series.'
  }
  return `This lesson covers key concepts in the ${opts.pillarLabel} pillar of the EVOLVED Architecture\u2122.`
}

export function mediaAcademyLockCopy(opts: {
  slug?: string | null
  pillarNumber?: number | null
  pillarLabel: string
}): string {
  if (isMasterSalesSeriesCourse(opts)) {
    return `Join Evolved Pros to access all lessons ${MSS_MEDIA_LOCK_PHRASE}, plus 5 more pillars, live events, and the full community.`
  }
  return `Join Evolved Pros to access all lessons in the ${opts.pillarLabel} pillar, plus 5 more pillars, live events, and the full community.`
}

export const MSS_MODULE1_OPTIN_HASH = '#mss-module1-optin'

export function mediaAcademyUnlockHref(opts: {
  slug?: string | null
  pillarNumber?: number | null
  signedIn?: boolean
}): string {
  if (isMasterSalesSeriesCourse(opts)) {
    return opts.signedIn ? MASTER_SALES_SERIES_PATH : MSS_MODULE1_OPTIN_HASH
  }
  return opts.signedIn ? '/academy' : '/signup?tier=community&source=media_academy'
}

export function mediaAcademySeriesCardHref(signedIn: boolean): string {
  return signedIn ? MASTER_SALES_SERIES_PATH : MSS_MODULE1_OPTIN_HASH
}

export function mediaAcademyCourseKicker(opts: {
  slug?: string | null
  pillarNumber?: number | null
  pillarLabel: string
  lessonCount: number
}): string {
  const unit = opts.lessonCount === 1 ? 'lesson' : 'lessons'
  const label = isMasterSalesSeriesCourse(opts)
    ? MSS_MEDIA_SERIES_LABEL
    : opts.pillarLabel
  return `${label} · ${opts.lessonCount} ${unit}`
}

export function mediaAcademyCourseBadge(opts: {
  slug?: string | null
  pillarNumber?: number | null
}): string {
  return isMasterSalesSeriesCourse(opts) ? MSS_MEDIA_CARD_BADGE : '🔒 Members only'
}

export const MSS_MODULES = [
  { number: 1, slug: 'module-1', name: 'Mindset & Daily Operating System', lessonStart: 1, lessonEnd: 11 },
  { number: 2, slug: 'module-2', name: 'Targeting & Prospecting', lessonStart: 12, lessonEnd: 20 },
  { number: 3, slug: 'module-3', name: 'Discovery, Pitch & Closing', lessonStart: 21, lessonEnd: 29 },
  { number: 4, slug: 'module-4', name: 'Positioning, Retention & Modern Tools', lessonStart: 30, lessonEnd: 38 },
  { number: 5, slug: 'module-5', name: 'Sales Leadership & Revenue Discipline', lessonStart: 39, lessonEnd: 43 },
] as const

export type MssModuleNumber = 1 | 2 | 3 | 4 | 5

export interface MssCatalogLesson {
  moduleNumber: MssModuleNumber
  lessonNumber: number
  clCode: string
  durationSeconds: number
  audioPath: string
  moduleName: string
  title: string
  slug: string
  moduleSlug: string
  requiredTier: 'community' | 'vip'
}

const RAW: ReadonlyArray<
  readonly [MssModuleNumber, number, string, number, string]
> = [
  [1, 1, 'CL-201', 1056, 'The Perfect Sales Day'],
  [1, 2, 'CL-205', 740, 'Dressed for Success'],
  [1, 3, 'CL-206', 665, '20 Elite Sales Reads'],
  [1, 4, 'CL-209', 1412, 'Rituals for Better Business Travel'],
  [1, 5, 'CL-210', 1222, 'Discovering Emotional Intelligence'],
  [1, 6, 'CL-211', 739, 'Conquering the Sales Success Hangover'],
  [1, 7, 'CL-349', 981, 'Four Stages of Competence'],
  [1, 8, 'CL-366', 1456, 'Big Hairy Audacious Goals'],
  [1, 9, 'CL-429', 904, '8 Skills Every Top Performer Should Possess'],
  [1, 10, 'CL-447', 1094, "The Top 10 Skills You'll Need To Win At Work"],
  [1, 11, 'CL-503', 622, 'Anatomy Of An Entrepreneur'],
  [2, 12, 'CL-202', 935, 'Prospecting 101'],
  [2, 13, 'CL-208', 994, 'Removing the Fear of the Prospect'],
  [2, 14, 'CL-402', 820, 'Finding your Ideal Customer'],
  [2, 15, 'CL-403', 1650, 'Prospecting 101 (Part 2)'],
  [2, 16, 'CL-410', 1560, 'Top, Middle, & Bottom of Funnel'],
  [2, 17, 'CL-419', 1101, 'Four Fastest ways to Burn a Lead'],
  [2, 18, 'CL-515', 1401, '10 Best Business to Business Prospecting Methods'],
  [2, 19, 'CL-542', 622, '4 Red Flags Telling You a Buyer is a Bad Fit'],
  [2, 20, 'CL-603', 657, "A Strategy That Doesn't Consider The Gen Z Buyer is Doomed to Fail"],
  [3, 21, 'CL-203', 945, 'The Perfect Elevator Pitch'],
  [3, 22, 'CL-204', 944, 'The Killer Presentation Format'],
  [3, 23, 'CL-314', 1352, 'How to Have Effective Discovery Calls'],
  [3, 24, 'CL-319', 892, 'Creating Competitive Sales Battlecards'],
  [3, 25, 'CL-323', 1694, 'Converting Leads - Part 1'],
  [3, 26, 'CL-324', 1312, 'Converting Leads, with Existing Clients - Part 2'],
  [3, 27, 'CL-325', 1902, 'The Art of the Elevator Pitch'],
  [3, 28, 'CL-347', 1533, 'Reviewing your Sales Call'],
  [3, 29, 'CL-529', 1198, '10 Elements Of A Successful Sales Pitch'],
  [4, 30, 'CL-310', 2094, 'Booth or No Booth at Conferences'],
  [4, 31, 'CL-328', 1171, 'Be the Hero'],
  [4, 32, 'CL-330', 990, 'Brand Identity'],
  [4, 33, 'CL-336', 744, 'Be the Trusted Local Expert'],
  [4, 34, 'CL-407', 945, '10 Tips for Remote Selling'],
  [4, 35, 'CL-413', 872, 'Benefits of Marketing to Existing Customers'],
  [4, 36, 'CL-511', 989, '11 Mistakes Customer Success Professionals Should Avoid'],
  [4, 37, 'CL-545', 434, 'Stop Using the Recession as an Excuse'],
  [4, 38, 'CL-610', 615, 'ChatGPT for Sellers: Useful Tool or More Meaningless Buzz?'],
  [5, 39, 'CL-207', 1087, '13 Success Tactics for Sales Managers'],
  [5, 40, 'CL-212', 505, 'Four Critical Aspects of Modern Sales'],
  [5, 41, 'CL-312', 1257, 'Pain Points of Forecasting'],
  [5, 42, 'CL-423', 1984, 'Building a Positive Team Culture'],
  [5, 43, 'CL-524', 1339, 'Top 10 Sales Metrics'],
]

function padLesson(n: number): string {
  return String(n).padStart(2, '0')
}

export const MSS_CATALOG: readonly MssCatalogLesson[] = RAW.map(
  ([moduleNumber, lessonNumber, clCode, durationSeconds, title]) => {
    const mod = MSS_MODULES[moduleNumber - 1]
    return {
      moduleNumber,
      lessonNumber,
      clCode,
      durationSeconds,
      audioPath: `master-sales-series/${clCode}.mp3`,
      moduleName: mod.name,
      title,
      slug: `lesson-${padLesson(lessonNumber)}`,
      moduleSlug: mod.slug,
      requiredTier: moduleNumber === 1 ? 'community' : 'vip',
    }
  },
)

export function mssLessonHref(moduleSlug: string, lessonSlug: string): string {
  return `${MASTER_SALES_SERIES_PATH}/${moduleSlug}/${lessonSlug}`
}

export function parseModuleSlug(slug: string | null | undefined): MssModuleNumber | null {
  const match = /^module-([1-5])$/.exec(slug ?? '')
  if (!match) return null
  return Number(match[1]) as MssModuleNumber
}

/** Admin preview only. Non-admins never see unpublished series content. */
export function isMasterSalesAdminRole(role: string | null | undefined): boolean {
  return (role ?? '').trim().toLowerCase() === 'admin'
}

export function canShowMasterSalesCard(opts: {
  role?: string | null
  coursePublished?: boolean | null
}): boolean {
  if (opts.coursePublished === true) return true
  return isMasterSalesAdminRole(opts.role)
}

export function canViewMasterSalesContent(opts: {
  role?: string | null
  coursePublished?: boolean | null
  lessonPublished?: boolean | null
}): boolean {
  if (isMasterSalesAdminRole(opts.role)) return true
  if (opts.coursePublished !== true) return false
  if (opts.lessonPublished != null && opts.lessonPublished !== true) return false
  return true
}

export function parseLessonSlug(slug: string | null | undefined): number | null {
  const match = /^lesson-(\d{2})$/.exec(slug ?? '')
  if (!match) return null
  const n = Number(match[1])
  if (n < 1 || n > 43) return null
  return n
}

export function catalogLesson(
  moduleSlug: string,
  lessonSlug: string,
): MssCatalogLesson | null {
  const moduleNumber = parseModuleSlug(moduleSlug)
  const lessonNumber = parseLessonSlug(lessonSlug)
  if (!moduleNumber || !lessonNumber) return null
  const row = MSS_CATALOG.find(
    l => l.moduleNumber === moduleNumber && l.lessonNumber === lessonNumber,
  )
  return row ?? null
}

export function formatLessonDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return ''
  }
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function mssCatalogTotalSeconds(
  lessons: ReadonlyArray<{ durationSeconds?: number | null; duration_seconds?: number | null }> = MSS_CATALOG,
): number {
  return lessons.reduce((sum, lesson) => {
    const value = lesson.durationSeconds ?? lesson.duration_seconds ?? 0
    return sum + (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0)
  }, 0)
}

/** Course chip copy, for example `13h 10m Total`. */
export function formatCourseDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0m Total'
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  if (hours <= 0) return `${minutes}m Total`
  return `${hours}h ${minutes}m Total`
}

export function mssLessonPad(n: number): string {
  return String(n).padStart(2, '0')
}

export function mssHasPaidSeriesAccess(
  effective: 'community' | 'vip' | 'pro' | null | undefined,
): boolean {
  return effective === 'vip' || effective === 'pro'
}

export interface MssContinueTarget {
  href: string
  lessonNumber: number
  title: string
  started: boolean
}

export function mssContinueTarget(
  lessons: ReadonlyArray<{
    href: string
    lessonNumber: number
    title: string
    isLocked: boolean
    completedAt: string | null
  }>,
): MssContinueTarget | null {
  const open = lessons.filter(lesson => !lesson.isLocked)
  if (open.length === 0) return null
  const started = lessons.some(lesson => !!lesson.completedAt)
  const next = open.find(lesson => !lesson.completedAt) ?? open[0]
  return {
    href: next.href,
    lessonNumber: next.lessonNumber,
    title: next.title,
    started,
  }
}

export function draftDescription(title: string, moduleName: string): string {
  return `Draft notes for ${title}, part of ${moduleName}. Full audio lands after launch approval.`
}

export function draftTakeaways(title: string): string[] {
  return [
    `Name the one idea from ${title} you will use this week.`,
    'Write the next action before you leave this lesson.',
    'Replay the audio once the recording is live, then mark the lesson complete.',
  ]
}

export function draftPlaybook(title: string): {
  steps: Array<{ title: string; body: string }>
} {
  return {
    steps: [
      {
        title: 'Listen with a notebook open',
        body: `Capture the one line from ${title} that changes how you sell this week.`,
      },
      {
        title: 'Write the next action',
        body: 'Turn that line into a single action with a time on your calendar.',
      },
      {
        title: 'Use it on the next conversation',
        body: 'Apply the action on your next prospect, customer, or team conversation, then mark the lesson complete.',
      },
    ],
  }
}

export function draftEvolvedUpdate(title: string): string {
  return `Draft Evolved Update for ${title}. This note will be replaced with the current take before launch.`
}

export interface MssPlaybookStep {
  title: string
  body: string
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

export function asPlaybook(value: unknown): MssPlaybookStep[] | null {
  if (!value || typeof value !== 'object') return null
  const steps = (value as { steps?: unknown }).steps
  if (!Array.isArray(steps) || steps.length === 0) return null
  const out: MssPlaybookStep[] = []
  for (const step of steps) {
    if (!step || typeof step !== 'object') return null
    const title = (step as { title?: unknown }).title
    const body = (step as { body?: unknown }).body
    if (typeof title !== 'string' || typeof body !== 'string') return null
    const t = title.trim()
    const b = body.trim()
    if (!t || !b) return null
    out.push({ title: t, body: b })
  }
  return out
}
