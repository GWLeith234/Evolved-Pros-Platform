import { describe, expect, it } from 'vitest'
import {
  ATTRIBUTION_FIRST_COOKIE,
  ATTRIBUTION_LAST_COOKIE,
  ATTRIBUTION_MAX_AGE_SECONDS,
  attributionEventParams,
  cookieOptions,
  crmSourceFromAttribution,
  parseAttributionSearch,
  parseTouchCookie,
  persistAttribution,
  readAttributionFromCookies,
  serializeTouch,
  stripeAttributionMetadata,
  type AttributionCookieStore,
} from './attribution'

function memoryStore(initial: Record<string, string> = {}): AttributionCookieStore & {
  data: Record<string, string>
  writes: Array<{ name: string; value: string; secure: boolean; maxAge: number; sameSite: string }>
} {
  const data = { ...initial }
  const writes: Array<{ name: string; value: string; secure: boolean; maxAge: number; sameSite: string }> = []
  return {
    data,
    writes,
    get(name) {
      return data[name]
    },
    set(name, value, options) {
      data[name] = value
      writes.push({
        name,
        value,
        secure: options.secure,
        maxAge: options.maxAge,
        sameSite: options.sameSite,
      })
    },
  }
}

describe('parseAttributionSearch', () => {
  it('captures utm params, gclid, and referrer', () => {
    expect(
      parseAttributionSearch(
        '?utm_source=google&utm_medium=cpc&utm_campaign=mss&utm_content=hero&utm_term=sales&gclid=abc',
        'https://news.example/story',
      ),
    ).toEqual({
      utm_source: 'google',
      utm_medium: 'cpc',
      utm_campaign: 'mss',
      utm_content: 'hero',
      utm_term: 'sales',
      gclid: 'abc',
      referrer: 'https://news.example/story',
    })
  })
})

describe('persistAttribution', () => {
  it('sets first-touch only when absent and always writes last-touch on new UTMs', () => {
    const store = memoryStore()
    persistAttribution({
      incoming: parseAttributionSearch('?utm_source=google&utm_medium=cpc'),
      store,
      secure: true,
      now: new Date('2026-12-01T00:00:00.000Z'),
    })
    persistAttribution({
      incoming: parseAttributionSearch('?utm_source=linkedin&utm_campaign=retarget'),
      store,
      secure: true,
      now: new Date('2026-12-02T00:00:00.000Z'),
    })
    const snap = readAttributionFromCookies(name => store.get(name))
    expect(snap.first_touch?.utm_source).toBe('google')
    expect(snap.last_touch?.utm_source).toBe('linkedin')
    expect(snap.last_touch?.utm_campaign).toBe('retarget')
    expect(store.writes.every(w => w.maxAge === ATTRIBUTION_MAX_AGE_SECONDS)).toBe(true)
    expect(store.writes.every(w => w.sameSite === 'lax')).toBe(true)
    expect(store.writes.every(w => w.secure === true)).toBe(true)
  })

  it('does not overwrite first-touch on a later visit', () => {
    const first = serializeTouch({ utm_source: 'newsletter', captured_at: '2026-11-01T00:00:00.000Z' })
    const store = memoryStore({ [ATTRIBUTION_FIRST_COOKIE]: first })
    persistAttribution({
      incoming: parseAttributionSearch('?utm_source=google'),
      store,
      secure: false,
    })
    expect(parseTouchCookie(store.get(ATTRIBUTION_FIRST_COOKIE))?.utm_source).toBe('newsletter')
    expect(parseTouchCookie(store.get(ATTRIBUTION_LAST_COOKIE))?.utm_source).toBe('google')
  })

  it('keeps last-touch when a later page has no campaign params', () => {
    const store = memoryStore()
    persistAttribution({
      incoming: parseAttributionSearch('?utm_source=google'),
      store,
      secure: false,
    })
    persistAttribution({
      incoming: parseAttributionSearch('', 'https://www.evolvedpros.com/media'),
      store,
      secure: false,
    })
    expect(parseTouchCookie(store.get(ATTRIBUTION_LAST_COOKIE))?.utm_source).toBe('google')
  })
})

describe('cookieOptions', () => {
  it('is 90 days, Lax, and Secure only on HTTPS', () => {
    expect(cookieOptions(true)).toMatchObject({
      maxAge: 90 * 24 * 60 * 60,
      path: '/',
      sameSite: 'lax',
      secure: true,
    })
    expect(cookieOptions(false).secure).toBe(false)
  })
})

describe('attribution helpers', () => {
  it('flattens last-touch utm params and nests first and last touch', () => {
    const params = attributionEventParams({
      first_touch: { utm_source: 'google' },
      last_touch: { utm_source: 'linkedin', utm_medium: 'social' },
    })
    expect(params.utm_source).toBe('linkedin')
    expect(params.utm_medium).toBe('social')
    expect(params.first_touch).toEqual({ utm_source: 'google' })
    expect(params.last_touch).toEqual({ utm_source: 'linkedin', utm_medium: 'social' })
  })

  it('builds Stripe metadata and CRM source from last touch', () => {
    const snap = {
      first_touch: { utm_source: 'google' },
      last_touch: { utm_source: 'linkedin', gclid: 'xyz' },
    }
    expect(crmSourceFromAttribution(snap)).toBe('linkedin')
    expect(stripeAttributionMetadata(snap).utm_source).toBe('linkedin')
    expect(stripeAttributionMetadata(snap).gclid).toBe('xyz')
  })
})
