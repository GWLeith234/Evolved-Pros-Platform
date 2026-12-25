'use client'

import { FormEvent, useMemo, useState } from 'react'
import { MSS_LEAD_CONSENT_TEXT } from '@/lib/academy/masterSalesLead'

const ROLE_OPTIONS = [
  { value: 'individual_seller', label: 'Individual seller' },
  { value: 'sales_leader', label: 'Sales leader' },
  { value: 'agency_owner', label: 'Agency owner' },
  { value: 'founder', label: 'Founder' },
  { value: 'other', label: 'Other' },
] as const

const TEAM_OPTIONS = [
  { value: 'solo', label: 'Solo' },
  { value: '2_10', label: '2 to 10' },
  { value: '11_50', label: '11 to 50' },
  { value: '51_plus', label: '51 plus' },
] as const

export function MasterSalesBridgeCard({
  defaultName,
  defaultEmail,
  sourcePlacement,
  sourceContentId,
}: {
  defaultName: string
  defaultEmail: string
  sourcePlacement: string
  sourceContentId?: string
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(defaultName)
  const [email, setEmail] = useState(defaultEmail)
  const [company, setCompany] = useState('')
  const [roleType, setRoleType] = useState('')
  const [teamSize, setTeamSize] = useState('')
  const [note, setNote] = useState('')
  const [consent, setConsent] = useState(false)
  const [website, setWebsite] = useState('')
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  const utm = useMemo(() => {
    if (typeof window === 'undefined') return {}
    const params = new URLSearchParams(window.location.search)
    const out: Record<string, string> = {}
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']) {
      const value = params.get(key)
      if (value) out[key] = value
    }
    return out
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!consent || status === 'saving') return
    setStatus('saving')
    setError(null)
    try {
      const res = await fetch('/api/master-sales-series/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          company,
          role_type: roleType,
          team_size: teamSize,
          note,
          consent,
          website,
          source_placement: sourcePlacement,
          source_content_id: sourceContentId ?? null,
          ...utm,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error ?? 'Could not send your request.')
      setStatus('done')
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Could not send your request.')
    }
  }

  return (
    <section className="mss-bridge" aria-labelledby="mss-bridge-heading">
      <div>
        <p className="mss-kicker">Evolved Pros</p>
        <h2 id="mss-bridge-heading">Running a sales team or agency?</h2>
        <p>Get practical help from the Evolved Pros team to grow your team&apos;s sales results.</p>
        {status === 'done' ? (
          <p className="mss-bridge-done">Thanks. The Evolved Pros team will follow up.</p>
        ) : !open ? (
          <button type="button" className="mss-btn" onClick={() => setOpen(true)}>
            Talk to the Evolved Pros team
          </button>
        ) : null}
      </div>
      {status !== 'done' && open ? (
        <form className="mss-bridge-form" onSubmit={onSubmit}>
          <label>
            Name
            <input value={name} onChange={e => setName(e.target.value)} required autoComplete="name" />
          </label>
          <label>
            Email
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" />
          </label>
          <label>
            Company
            <input value={company} onChange={e => setCompany(e.target.value)} autoComplete="organization" />
          </label>
          <label>
            Role
            <select value={roleType} onChange={e => setRoleType(e.target.value)} required>
              <option value="">Select a role</option>
              {ROLE_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>
          <label>
            Team size
            <select value={teamSize} onChange={e => setTeamSize(e.target.value)} required>
              <option value="">Select team size</option>
              {TEAM_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>
          <label>
            Note (optional)
            <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} />
          </label>
          <label className="mss-honeypot" aria-hidden="true">
            Website
            <input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} />
          </label>
          <label className="mss-consent">
            <input
              type="checkbox"
              checked={consent}
              onChange={e => setConsent(e.target.checked)}
            />
            <span>{MSS_LEAD_CONSENT_TEXT}</span>
          </label>
          {error ? <p className="mss-error" role="alert">{error}</p> : null}
          <button type="submit" className="mss-btn" disabled={!consent || status === 'saving'}>
            {status === 'saving' ? 'Sending' : 'Talk to the Evolved Pros team'}
          </button>
        </form>
      ) : (
        <div />
      )}
    </section>
  )
}
