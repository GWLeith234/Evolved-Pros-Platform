/**
 * Public Master Sales Series Module 1 opt-in validation.
 *
 * First name + email, honeypot, and optional attribution. Pure so the
 * public POST /api/academy/mss-optin route stays thin.
 */

export const MSS_MODULE1_OPTIN_PATH = '/academy/master-sales-series/module-1/lesson-01'
export const MSS_MODULE1_OPTIN_PLACEMENT = 'media_academy_module1'
export const MSS_MODULE1_OPTIN_CONSENT =
  'Yes, create my free Community account and email a sign-in link for Module 1.'

const NAME_MAX = 200
const EMAIL_MAX = 320
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export interface MssModule1OptinInput {
  first_name?: unknown
  name?: unknown
  email?: unknown
  website?: unknown
  utm?: unknown
  utm_source?: unknown
  utm_medium?: unknown
  utm_campaign?: unknown
  utm_content?: unknown
  utm_term?: unknown
  gclid?: unknown
  referrer?: unknown
  first_touch?: unknown
  last_touch?: unknown
}

export interface CleanMssModule1Optin {
  firstName: string
  email: string
  utm: Record<string, unknown> | null
}

export type MssModule1OptinValidation =
  | { kind: 'ok'; value: CleanMssModule1Optin }
  | { kind: 'invalid'; error: string }
  | { kind: 'bot' }

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

function collectUtm(body: MssModule1OptinInput): Record<string, unknown> | null {
  const out: Record<string, unknown> = {}
  const nested =
    body.utm && typeof body.utm === 'object' && !Array.isArray(body.utm)
      ? (body.utm as Record<string, unknown>)
      : {}
  const keys = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
    'gclid',
    'referrer',
  ] as const
  for (const key of keys) {
    const raw = body[key] ?? nested[key]
    const value = str(raw, 200)
    if (value) out[key] = value
  }
  if (body.first_touch && typeof body.first_touch === 'object') {
    out.first_touch = body.first_touch
  } else if (nested.first_touch && typeof nested.first_touch === 'object') {
    out.first_touch = nested.first_touch
  }
  if (body.last_touch && typeof body.last_touch === 'object') {
    out.last_touch = body.last_touch
  } else if (nested.last_touch && typeof nested.last_touch === 'object') {
    out.last_touch = nested.last_touch
  }
  return Object.keys(out).length > 0 ? out : null
}

export function validateMssModule1Optin(body: MssModule1OptinInput): MssModule1OptinValidation {
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return { kind: 'bot' }
  }
  const firstName = str(body.first_name ?? body.name, NAME_MAX)
  if (!firstName) return { kind: 'invalid', error: 'First name is required.' }
  const email = str(body.email, EMAIL_MAX).toLowerCase()
  if (!email || !EMAIL_RE.test(email)) {
    return { kind: 'invalid', error: 'A valid email address is required.' }
  }
  return {
    kind: 'ok',
    value: {
      firstName,
      email,
      utm: collectUtm(body),
    },
  }
}
