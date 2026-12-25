'use client'

import { FormEvent, useState } from 'react'
import {
  MSS_CATALOG,
  MSS_PRICE_FREE,
  MSS_PRICE_PRO,
  MSS_PRICE_VIP,
} from '@/lib/academy/masterSalesSeries'
import { attributionUtmJson, readClientAttribution } from '@/lib/analytics/attribution'
import { trackMssModule1Optin } from '@/lib/analytics/events'

const MODULE1 = MSS_CATALOG.filter(lesson => lesson.moduleNumber === 1)

export function MssModule1Optin() {
  const [firstName, setFirstName] = useState('')
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (status === 'saving') return
    setStatus('saving')
    setError(null)
    const snapshot = readClientAttribution()
    try {
      const res = await fetch('/api/academy/mss-optin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: firstName,
          email,
          website,
          ...attributionUtmJson(snapshot),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error ?? 'Could not send your request.')
      trackMssModule1Optin({ optin_surface: 'media_academy' })
      setStatus('done')
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Could not send your request.')
    }
  }

  return (
    <section id="mss-module1-optin" className="mss-optin" aria-labelledby="mss-module1-optin-heading">
      <p className="mss-kicker">Master Sales Series</p>
      <h2 id="mss-module1-optin-heading">Module 1 is free with Community {MSS_PRICE_FREE}</h2>
      <p className="mss-optin-lede">
        Eleven audio lessons from George Leith. Modules 2 to 5, 32 lessons, unlock with VIP {MSS_PRICE_VIP} or The Evolved Pros 99 {MSS_PRICE_PRO}.
      </p>
      <ol className="mss-optin-lessons">
        {MODULE1.map(lesson => (
          <li key={lesson.slug}>
            <span>{String(lesson.lessonNumber).padStart(2, '0')}</span>
            {lesson.title}
          </li>
        ))}
      </ol>
      {status === 'done' ? (
        <p className="mss-optin-done" role="status">
          Check your inbox. The sign-in link opens Module 1 Lesson 1.
        </p>
      ) : (
        <form className="mss-optin-form" onSubmit={onSubmit}>
          <label>
            First Name
            <input
              value={firstName}
              onChange={e => setFirstName(e.target.value)}
              required
              autoComplete="given-name"
            />
          </label>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </label>
          <label className="mss-honeypot" aria-hidden="true">
            Website
            <input
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={e => setWebsite(e.target.value)}
            />
          </label>
          {error ? <p className="mss-error" role="alert">{error}</p> : null}
          <button type="submit" className="mss-btn" disabled={status === 'saving'}>
            {status === 'saving' ? 'Sending' : 'Get Module 1 free'}
          </button>
        </form>
      )}
    </section>
  )
}
