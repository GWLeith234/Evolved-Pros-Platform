'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { formatLessonDuration } from '@/lib/academy/masterSalesSeries'
import { trackLessonAudioPlay } from '@/lib/analytics/events'

const SPEEDS = [0.75, 1, 1.25, 1.5, 2]

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  return formatLessonDuration(seconds) || '0:00'
}

export function MasterSalesAudioPlayer({
  lessonId,
  initialProgress,
  durationSeconds,
  initialCompleted = false,
  prevHref,
  nextHref,
  nextLocked = false,
  courseSlug = 'master-sales-series',
  moduleNumber = 1,
  lessonSlug = '',
  tier = 'community',
}: {
  lessonId: string
  initialProgress: number
  durationSeconds?: number | null
  initialCompleted?: boolean
  prevHref?: string | null
  nextHref?: string | null
  nextLocked?: boolean
  courseSlug?: string
  moduleNumber?: number
  lessonSlug?: string
  tier?: string
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [speed, setSpeed] = useState(1)
  const [message, setMessage] = useState('Loading audio')
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(initialProgress)
  const [duration, setDuration] = useState(durationSeconds ?? 0)
  const [completed, setCompleted] = useState(initialCompleted)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lastSent = useRef(0)
  const playedOnce = useRef(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch(`/api/lessons/${lessonId}/audio-url`)
        if (!res.ok) {
          if (!cancelled) {
            setSrc(null)
            setMessage(
              res.status === 404
                ? 'Audio will be available after launch approval.'
                : res.status === 403
                  ? 'This lesson is locked.'
                  : 'Audio is unavailable right now.',
            )
          }
          return
        }
        const data = (await res.json()) as { url?: string }
        if (!cancelled && data.url) {
          setSrc(data.url)
          setMessage('')
        }
      } catch {
        if (!cancelled) setMessage('Audio is unavailable right now.')
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [lessonId])

  useEffect(() => {
    const el = audioRef.current
    if (!el) return
    el.playbackRate = speed
  }, [speed, src])

  function persist(seconds: number) {
    const rounded = Math.floor(seconds)
    if (rounded <= lastSent.current) return
    lastSent.current = rounded
    void fetch(`/api/lessons/${lessonId}/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ watchTimeSeconds: rounded }),
    }).catch(() => undefined)
  }

  function seekBy(delta: number) {
    const el = audioRef.current
    if (!el) return
    const next = Math.min(Math.max(0, el.currentTime + delta), el.duration || duration || 0)
    el.currentTime = next
    setCurrent(next)
    persist(next)
  }

  function seekTo(ratio: number) {
    const el = audioRef.current
    if (!el) return
    const total = el.duration || duration || 0
    const next = Math.min(Math.max(0, ratio), 1) * total
    el.currentTime = next
    setCurrent(next)
    persist(next)
  }

  async function togglePlay() {
    const el = audioRef.current
    if (!el) return
    if (el.paused) {
      await el.play().catch(() => undefined)
      if (!playedOnce.current) {
        playedOnce.current = true
        trackLessonAudioPlay({
          course_slug: courseSlug,
          module_number: moduleNumber,
          lesson_slug: lessonSlug || lessonId,
          tier,
        })
      }
    } else {
      el.pause()
    }
  }

  function cycleSpeed() {
    const idx = SPEEDS.indexOf(speed)
    setSpeed(SPEEDS[(idx + 1) % SPEEDS.length] ?? 1)
  }

  async function markComplete() {
    if (completed || saving) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/lessons/${lessonId}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ watchTimeSeconds: Math.floor(current), completed: true }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(data.error ?? 'Could not mark complete')
      }
      setCompleted(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark complete')
    } finally {
      setSaving(false)
    }
  }

  const total = duration || durationSeconds || 0
  const ratio = total > 0 ? Math.min(1, current / total) : 0

  return (
    <div className="mss-player">
      <audio
        ref={audioRef}
        preload="metadata"
        src={src ?? undefined}
        onLoadedMetadata={e => {
          const el = e.currentTarget
          if (Number.isFinite(el.duration) && el.duration > 0) setDuration(el.duration)
          if (initialProgress > 0 && initialProgress < (el.duration || Infinity)) {
            el.currentTime = initialProgress
            setCurrent(initialProgress)
          }
        }}
        onTimeUpdate={e => {
          setCurrent(e.currentTarget.currentTime)
          persist(e.currentTarget.currentTime)
        }}
        onPlay={() => setPlaying(true)}
        onPause={e => {
          setPlaying(false)
          persist(e.currentTarget.currentTime)
        }}
        onEnded={() => setPlaying(false)}
      >
        Your browser does not support audio playback.
      </audio>
      {!src && message ? <p className="mss-player-empty">{message}</p> : null}

      <div className="mss-player-main">
        <Image
          className="mss-player-thumb"
          src="/live/george-stage-blue-jacket.jpg"
          alt=""
          width={72}
          height={72}
        />
        <div>
          <div className="mss-player-controls">
            <button
              type="button"
              className="mss-icon-btn"
              aria-label="Back 15 seconds"
              onClick={() => seekBy(-15)}
              disabled={!src}
            >
              <span className="mss-skip-label">-15s</span>
            </button>
            <button
              type="button"
              className="mss-icon-btn"
              aria-label={playing ? 'Pause' : 'Play'}
              onClick={() => void togglePlay()}
              disabled={!src}
            >
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              className="mss-icon-btn"
              aria-label="Forward 15 seconds"
              onClick={() => seekBy(15)}
              disabled={!src}
            >
              <span className="mss-skip-label">+15s</span>
            </button>
            <button
              type="button"
              className="mss-icon-btn"
              aria-label={`Playback speed ${speed}x`}
              onClick={cycleSpeed}
            >
              {speed.toFixed(speed % 1 === 0 ? 1 : 2)}x
            </button>
          </div>
          <div
            className="mss-scrub"
            role="slider"
            tabIndex={0}
            aria-label="Lesson scrub bar"
            aria-valuemin={0}
            aria-valuemax={Math.floor(total) || 0}
            aria-valuenow={Math.floor(current) || 0}
            aria-valuetext={`${formatClock(current)} of ${formatClock(total)}`}
            onClick={e => {
              const rect = e.currentTarget.getBoundingClientRect()
              seekTo((e.clientX - rect.left) / rect.width)
            }}
            onKeyDown={e => {
              if (e.key === 'ArrowRight') {
                e.preventDefault()
                seekBy(5)
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault()
                seekBy(-5)
              } else if (e.key === 'Home') {
                e.preventDefault()
                seekTo(0)
              } else if (e.key === 'End') {
                e.preventDefault()
                seekTo(1)
              }
            }}
          >
            <div className="mss-scrub-fill" style={{ width: `${ratio * 100}%` }} />
          </div>
          <div className="mss-player-time">
            <span>{formatClock(current)}</span>
            <span>{formatClock(total)}</span>
          </div>
        </div>
      </div>

      <div className="mss-speed" role="group" aria-label="Playback speed">
        {SPEEDS.map(value => (
          <button
            key={value}
            type="button"
            className={value === speed ? 'is-active' : ''}
            aria-pressed={value === speed}
            onClick={() => setSpeed(value)}
          >
            {value.toFixed(value % 1 === 0 ? 1 : 2)}x
          </button>
        ))}
      </div>

      <div className="mss-player-footer">
        <button type="button" className="mss-btn" onClick={() => void markComplete()} disabled={completed || saving}>
          {completed ? 'Completed' : saving ? 'Saving' : 'Mark Complete'}
        </button>
        <div className="mss-player-nav">
          {prevHref ? <Link href={prevHref}>Previous lesson</Link> : <span>Previous lesson</span>}
          {nextHref ? (
            <Link href={nextHref}>{nextLocked ? 'Next lesson is VIP' : 'Next lesson'}</Link>
          ) : (
            <span>Next lesson</span>
          )}
        </div>
      </div>
      {error ? <p className="mss-error" role="alert">{error}</p> : null}
    </div>
  )
}
