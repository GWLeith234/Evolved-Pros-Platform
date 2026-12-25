/**
 * 90-day first-touch / last-touch attribution.
 *
 * Captures utm_source, utm_medium, utm_campaign, utm_content, utm_term,
 * gclid, and referrer. First-touch lives in cookie `ep_ft` (set only when
 * absent). Last-touch lives in cookie `ep_lt` (rewritten whenever new UTM
 * or gclid params arrive). Both cookies last 90 days, SameSite=Lax, and
 * Secure on HTTPS. Safe to call during SSR: helpers no-op without window.
 */

export const ATTRIBUTION_FIRST_COOKIE = 'ep_ft'
export const ATTRIBUTION_LAST_COOKIE = 'ep_lt'
export const ATTRIBUTION_MAX_AGE_SECONDS = 90 * 24 * 60 * 60

export const ATTRIBUTION_PARAM_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'gclid',
] as const

export type AttributionParamKey = (typeof ATTRIBUTION_PARAM_KEYS)[number]

export interface AttributionTouch {
  utm_source?: string
  utm_medium?: string
  utm_campaign?: string
  utm_content?: string
  utm_term?: string
  gclid?: string
  referrer?: string
  captured_at?: string
}

export interface AttributionSnapshot {
  first_touch: AttributionTouch | null
  last_touch: AttributionTouch | null
}

export interface AttributionCookieStore {
  get(name: string): string | undefined
  set(name: string, value: string, options: AttributionCookieOptions): void
}

export interface AttributionCookieOptions {
  maxAge: number
  path: string
  sameSite: 'lax'
  secure: boolean
}

const VALUE_MAX = 200

function clip(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim().slice(0, VALUE_MAX)
  return trimmed || undefined
}

export function emptyTouch(): AttributionTouch {
  return {}
}

export function hasCampaignParams(touch: AttributionTouch | null | undefined): boolean {
  if (!touch) return false
  return ATTRIBUTION_PARAM_KEYS.some(key => Boolean(touch[key]))
}

export function parseAttributionSearch(
  search: string | URLSearchParams | null | undefined,
  referrer?: string | null,
): AttributionTouch {
  const params =
    search instanceof URLSearchParams
      ? search
      : new URLSearchParams(typeof search === 'string' ? search.replace(/^\?/, '') : '')
  const touch: AttributionTouch = {}
  for (const key of ATTRIBUTION_PARAM_KEYS) {
    const value = clip(params.get(key))
    if (value) touch[key] = value
  }
  const ref = clip(referrer)
  if (ref) touch.referrer = ref
  return touch
}

export function serializeTouch(touch: AttributionTouch): string {
  return encodeURIComponent(JSON.stringify(touch))
}

export function parseTouchCookie(raw: string | undefined | null): AttributionTouch | null {
  if (!raw) return null
  try {
    const decoded = decodeURIComponent(raw)
    const parsed = JSON.parse(decoded) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const src = parsed as Record<string, unknown>
    const touch: AttributionTouch = {}
    for (const key of ATTRIBUTION_PARAM_KEYS) {
      const value = clip(typeof src[key] === 'string' ? src[key] : undefined)
      if (value) touch[key] = value
    }
    const referrer = clip(typeof src.referrer === 'string' ? src.referrer : undefined)
    if (referrer) touch.referrer = referrer
    const captured = clip(typeof src.captured_at === 'string' ? src.captured_at : undefined)
    if (captured) touch.captured_at = captured
    return touch
  } catch {
    return null
  }
}

export function cookieOptions(secure: boolean): AttributionCookieOptions {
  return {
    maxAge: ATTRIBUTION_MAX_AGE_SECONDS,
    path: '/',
    sameSite: 'lax',
    secure,
  }
}

export function readCookieHeader(header: string | null | undefined, name: string): string | undefined {
  if (!header) return undefined
  const parts = header.split(';')
  for (const part of parts) {
    const idx = part.indexOf('=')
    if (idx < 0) continue
    const key = part.slice(0, idx).trim()
    if (key === name) return part.slice(idx + 1).trim()
  }
  return undefined
}

export function persistAttribution(opts: {
  incoming: AttributionTouch
  store: AttributionCookieStore
  secure: boolean
  now?: Date
}): AttributionSnapshot {
  const nowIso = (opts.now ?? new Date()).toISOString()
  const incoming: AttributionTouch = { ...opts.incoming, captured_at: nowIso }
  const existingFirst = parseTouchCookie(opts.store.get(ATTRIBUTION_FIRST_COOKIE))
  const options = cookieOptions(opts.secure)

  if (!existingFirst) {
    opts.store.set(ATTRIBUTION_FIRST_COOKIE, serializeTouch(incoming), options)
  }

  const shouldWriteLast = hasCampaignParams(opts.incoming) || !parseTouchCookie(opts.store.get(ATTRIBUTION_LAST_COOKIE))
  if (shouldWriteLast) {
    const last: AttributionTouch = hasCampaignParams(opts.incoming)
      ? incoming
      : { ...incoming, ...(existingFirst ?? {}) , captured_at: existingFirst?.captured_at ?? nowIso }
    opts.store.set(ATTRIBUTION_LAST_COOKIE, serializeTouch(last), options)
  }

  return {
    first_touch: parseTouchCookie(opts.store.get(ATTRIBUTION_FIRST_COOKIE)),
    last_touch: parseTouchCookie(opts.store.get(ATTRIBUTION_LAST_COOKIE)),
  }
}

function browserCookieStore(): AttributionCookieStore | null {
  if (typeof document === 'undefined') return null
  return {
    get(name: string) {
      return readCookieHeader(document.cookie, name)
    },
    set(name, value, options) {
      const parts = [
        `${name}=${value}`,
        `Max-Age=${options.maxAge}`,
        `Path=${options.path}`,
        `SameSite=${options.sameSite}`,
      ]
      if (options.secure) parts.push('Secure')
      document.cookie = parts.join('; ')
    },
  }
}

export function isBrowserSecure(): boolean {
  if (typeof window === 'undefined') return false
  return window.location.protocol === 'https:'
}

/** Capture on page load. No-ops during SSR. */
export function captureAttributionFromWindow(): AttributionSnapshot {
  if (typeof window === 'undefined') {
    return { first_touch: null, last_touch: null }
  }
  const store = browserCookieStore()
  if (!store) return { first_touch: null, last_touch: null }
  const incoming = parseAttributionSearch(window.location.search, document.referrer)
  return persistAttribution({
    incoming,
    store,
    secure: isBrowserSecure(),
  })
}

export function readAttributionFromCookies(
  getCookie: (name: string) => string | undefined,
): AttributionSnapshot {
  return {
    first_touch: parseTouchCookie(getCookie(ATTRIBUTION_FIRST_COOKIE)),
    last_touch: parseTouchCookie(getCookie(ATTRIBUTION_LAST_COOKIE)),
  }
}

export function readClientAttribution(): AttributionSnapshot {
  if (typeof document === 'undefined') {
    return { first_touch: null, last_touch: null }
  }
  return readAttributionFromCookies(name => readCookieHeader(document.cookie, name))
}

export function readRequestAttribution(cookieHeader: string | null | undefined): AttributionSnapshot {
  return readAttributionFromCookies(name => readCookieHeader(cookieHeader, name))
}

/** Flat utm_* plus nested first/last touch for GA4, CRM, opt-in, and Stripe. */
export function attributionEventParams(
  snapshot: AttributionSnapshot = readClientAttribution(),
): Record<string, unknown> {
  const last = snapshot.last_touch ?? snapshot.first_touch ?? {}
  const flat: Record<string, unknown> = {}
  for (const key of ATTRIBUTION_PARAM_KEYS) {
    if (last[key]) flat[key] = last[key]
  }
  if (last.referrer) flat.referrer = last.referrer
  flat.first_touch = snapshot.first_touch
  flat.last_touch = snapshot.last_touch
  return flat
}

export function attributionUtmJson(
  snapshot: AttributionSnapshot = readClientAttribution(),
): Record<string, unknown> {
  return {
    ...attributionEventParams(snapshot),
  }
}

export function stripeAttributionMetadata(
  snapshot: AttributionSnapshot,
): Record<string, string> {
  const last = snapshot.last_touch ?? snapshot.first_touch ?? {}
  const meta: Record<string, string> = {}
  for (const key of ATTRIBUTION_PARAM_KEYS) {
    const value = last[key]
    if (value) meta[key] = value.slice(0, 500)
  }
  if (snapshot.first_touch) {
    meta.first_touch = JSON.stringify(snapshot.first_touch).slice(0, 500)
  }
  if (snapshot.last_touch) {
    meta.last_touch = JSON.stringify(snapshot.last_touch).slice(0, 500)
  }
  return meta
}

export function crmSourceFromAttribution(
  snapshot: AttributionSnapshot,
  fallback = 'join',
): string {
  const last = snapshot.last_touch ?? snapshot.first_touch
  const source = last?.utm_source?.trim()
  return source || fallback
}
