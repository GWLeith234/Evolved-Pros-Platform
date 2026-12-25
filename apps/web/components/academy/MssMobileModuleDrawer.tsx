'use client'

import { useState } from 'react'
import Link from 'next/link'
import { formatLessonDuration, mssLessonPad } from '@/lib/academy/masterSalesSeries'
import type { MssLessonView } from '@/lib/academy/masterSalesSeries'

export function MssMobileModuleDrawer({
  moduleNumber,
  lessons,
  activeSlug,
}: {
  moduleNumber: number
  lessons: MssLessonView[]
  activeSlug: string
}) {
  const [open, setOpen] = useState(false)
  const panelId = `mss-mobile-module-${moduleNumber}`
  return (
    <div className="mss-mobile-drawer">
      <button
        type="button"
        className="mss-mobile-drawer-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(value => !value)}
      >
        MODULE {moduleNumber} LESSONS ({lessons.length})
      </button>
      {open ? (
        <ol id={panelId} className="mss-lesson-rows">
          {lessons.map(lesson => (
            <li key={lesson.slug}>
              <Link
                href={lesson.href}
                className={lesson.slug === activeSlug ? 'mss-lesson-row is-active' : 'mss-lesson-row'}
                aria-current={lesson.slug === activeSlug ? 'page' : undefined}
              >
                <span className="mss-lesson-num">{mssLessonPad(lesson.lessonNumber)}</span>
                <span />
                <span className="mss-lesson-title">{lesson.title}</span>
                <span className="mss-lesson-dur">{formatLessonDuration(lesson.durationSeconds)}</span>
              </Link>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  )
}
