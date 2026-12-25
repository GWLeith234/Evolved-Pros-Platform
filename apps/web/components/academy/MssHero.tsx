import Image from 'next/image'
import Link from 'next/link'
import {
  MASTER_SALES_SERIES_PATH,
  formatCourseDuration,
  mssCatalogTotalSeconds,
  mssContinueTarget,
  mssLessonPad,
} from '@/lib/academy/masterSalesSeries'
import type { MssLessonView } from '@/lib/academy/masterSalesSeries'

export function MssHero({
  lessons,
  unpublished,
}: {
  lessons: MssLessonView[]
  unpublished: boolean
}) {
  const totalSeconds = mssCatalogTotalSeconds(
    lessons.map(lesson => ({ durationSeconds: lesson.durationSeconds })),
  )
  const completed = lessons.filter(lesson => lesson.completedAt).length
  const total = lessons.length || 43
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0
  const cont = mssContinueTarget(lessons)
  const previewHref = `${MASTER_SALES_SERIES_PATH}/module-1/lesson-01`
  const ctaHref = cont?.href ?? previewHref
  const ctaLabel = cont?.started
    ? `CONTINUE LESSON ${mssLessonPad(cont.lessonNumber)}`
    : 'START MODULE 1 FREE'

  return (
    <header className="mss-hero">
      <div className="mss-wrap mss-hero-grid">
        <div className="mss-hero-copy">
          <p className="mss-eyebrow">
            <Image
              src="/brand/masthead/academy-lockup-dark.png"
              alt="Evolved Pros Academy"
              width={168}
              height={28}
            />
            <span className="mss-kicker">ACADEMY SERIES · AUDIO COURSE</span>
          </p>
          <h1>MASTER SALES SERIES</h1>
          <p className="mss-lede">
            Forty three audio lessons from George Leith.
            <br />
            Build a sales operating system you can run every day.
          </p>
          <ul className="mss-chips">
            <li>5 Modules</li>
            <li>{total} Lessons</li>
            <li>{formatCourseDuration(totalSeconds)}</li>
            <li>Module 1 Free</li>
          </ul>
          <div className="mss-progress">
            <p className="mss-progress-label">
              <span>Your progress</span>
              <span>{completed} of {total} complete</span>
            </p>
            <div
              className="mss-progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={completed}
              aria-label="Master Sales Series progress"
            >
              <div className="mss-progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="mss-hero-actions">
            <Link href={ctaHref} className="mss-btn">{ctaLabel}</Link>
            <Link href={previewHref} className="mss-preview-link">PREVIEW LESSON 1</Link>
          </div>
          {unpublished ? (
            <p className="mss-preview-note">Preview: this series stays unpublished until launch approval.</p>
          ) : null}
        </div>
        <div className="mss-hero-portrait">
          <Image
            src="/live/george-stage-blue-jacket.jpg"
            alt="George Leith on stage"
            width={640}
            height={720}
          />
        </div>
      </div>
    </header>
  )
}
