'use client'

import { useState } from 'react'
import Link from 'next/link'
import { MSS_MODULES, formatLessonDuration, mssLessonPad } from '@/lib/academy/masterSalesSeries'
import type { MssLessonView } from '@/lib/academy/masterSalesSeries'

function PlayIcon() {
  return (
    <svg className="mss-play-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5v14l11-7z" fill="currentColor" />
    </svg>
  )
}

function LockIcon() {
  return (
    <svg className="mss-lock-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M7 11V8a5 5 0 0 1 10 0v3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <rect x="5" y="11" width="14" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  )
}

export function MssCurriculumAccordion({
  lessons,
  paidAccess,
}: {
  lessons: MssLessonView[]
  paidAccess: boolean
}) {
  const [open, setOpen] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {}
    for (const mod of MSS_MODULES) {
      initial[mod.number] = paidAccess || mod.number === 1
    }
    return initial
  })

  return (
    <section className="mss-curriculum" aria-labelledby="mss-lessons-heading">
      <div className="mss-wrap">
        <h2 id="mss-lessons-heading" className="mss-section-title">Course curriculum</h2>
        {MSS_MODULES.map(mod => {
          const rows = lessons.filter(lesson => lesson.moduleNumber === mod.number)
          const expanded = !!open[mod.number]
          const lockedModule = !paidAccess && mod.number > 1
          const panelId = `mss-module-panel-${mod.number}`
          return (
            <div key={mod.slug} className="mss-module">
              <button
                type="button"
                className="mss-module-toggle"
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => setOpen(current => ({ ...current, [mod.number]: !current[mod.number] }))}
              >
                <h3>Module {mod.number}: {mod.name}</h3>
                <span className="mss-module-meta">
                  {lockedModule ? <LockIcon /> : null}
                  {lockedModule ? <span className="mss-vip-pill">VIP</span> : null}
                  <span>{rows.length} lessons</span>
                </span>
              </button>
              {expanded ? (
                <ul id={panelId} className="mss-lesson-rows">
                  {rows.map(lesson => (
                    <li key={lesson.slug}>
                      <Link
                        href={lesson.href}
                        className={lesson.isLocked ? 'mss-lesson-row is-locked' : 'mss-lesson-row'}
                      >
                        <span className="mss-lesson-num">{mssLessonPad(lesson.lessonNumber)}</span>
                        {lesson.isLocked ? <LockIcon /> : <PlayIcon />}
                        <span className="mss-lesson-title">{lesson.title}</span>
                        {lesson.completedAt ? <span className="mss-complete-mark">Complete</span> : <span />}
                        <span className="mss-lesson-dur">{formatLessonDuration(lesson.durationSeconds)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )
        })}
      </div>
    </section>
  )
}
