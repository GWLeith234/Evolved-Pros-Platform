'use client'

import { useEffect, useRef, useState } from 'react'

const SPEEDS = [0.75, 1, 1.25, 1.5, 2]

export function MasterSalesAudioPlayer({
  lessonId,
  initialProgress,
}: {
  lessonId: string
  initialProgress: number
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [speed, setSpeed] = useState(1)
  const [message, setMessage] = useState('Loading audio')
  const lastSent = useRef(0)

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

  return (
    <div className="mss-player">
      {src ? (
        <audio
          ref={audioRef}
          controls
          preload="metadata"
          src={src}
          onLoadedMetadata={e => {
            const el = e.currentTarget
            if (initialProgress > 0 && initialProgress < (el.duration || Infinity)) {
              el.currentTime = initialProgress
            }
          }}
          onTimeUpdate={e => persist(e.currentTarget.currentTime)}
          onPause={e => persist(e.currentTarget.currentTime)}
        >
          Your browser does not support audio playback.
        </audio>
      ) : (
        <p className="mss-player-empty">{message}</p>
      )}
      <div className="mss-speed" role="group" aria-label="Playback speed">
        {SPEEDS.map(value => (
          <button
            key={value}
            type="button"
            className={value === speed ? 'is-active' : ''}
            onClick={() => setSpeed(value)}
          >
            {value}x
          </button>
        ))}
      </div>
    </div>
  )
}
