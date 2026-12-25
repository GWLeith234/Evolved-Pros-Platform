import Link from 'next/link'
import { formatLessonDuration, mssLessonPad } from '@/lib/academy/masterSalesSeries'
import type { MssLessonView } from '@/lib/academy/masterSalesSeries'

export function MssModuleRail({
  moduleNumber,
  moduleName,
  lessons,
  activeSlug,
}: {
  moduleNumber: number
  moduleName: string
  lessons: MssLessonView[]
  activeSlug: string
}) {
  return (
    <aside className="mss-rail" aria-label={`Module ${moduleNumber} lessons`}>
      <h2>Module {moduleNumber}</h2>
      <p className="mss-kicker">{moduleName}</p>
      <ol>
        {lessons.map(lesson => (
          <li key={lesson.slug}>
            <Link
              href={lesson.href}
              className={lesson.slug === activeSlug ? 'is-active' : undefined}
              aria-current={lesson.slug === activeSlug ? 'page' : undefined}
            >
              <span className="mss-lesson-num">{mssLessonPad(lesson.lessonNumber)}</span>
              <span>{lesson.title}</span>
              <span className="mss-rail-dur">{formatLessonDuration(lesson.durationSeconds)}</span>
            </Link>
          </li>
        ))}
      </ol>
    </aside>
  )
}
