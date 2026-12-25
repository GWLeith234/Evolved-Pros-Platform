import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  flushGaQueue,
  markPurchaseFired,
  purchaseAlreadyFired,
  trackBeginCheckout,
  trackGaEvent,
} from './events'

describe('queued GA4 events', () => {
  const gtag = vi.fn()

  beforeEach(() => {
    gtag.mockReset()
    vi.stubGlobal('window', {
      location: { search: '', protocol: 'https:' },
      __ep_ga_queue: [],
    })
    vi.stubGlobal('document', { cookie: '', referrer: '' })
    const store: Record<string, string> = {}
    vi.stubGlobal('sessionStorage', {
      getItem(key: string) {
        return store[key] ?? null
      },
      setItem(key: string, value: string) {
        store[key] = value
      },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('queues events until gtag is ready, then flushes', () => {
    trackGaEvent('view_pricing', { page: '/pricing' })
    expect(window.__ep_ga_queue).toHaveLength(1)
    window.gtag = gtag
    flushGaQueue()
    expect(gtag).toHaveBeenCalledWith('event', 'view_pricing', expect.objectContaining({ page: '/pricing' }))
    expect(window.__ep_ga_queue).toHaveLength(0)
  })

  it('sends immediately when gtag is already present', () => {
    window.gtag = gtag
    trackBeginCheckout({ tier: 'vip', value: 99 })
    expect(gtag).toHaveBeenCalledWith(
      'event',
      'begin_checkout',
      expect.objectContaining({ tier: 'vip', value: 99, currency: 'USD' }),
    )
  })

  it('dedupes purchase fires in sessionStorage', () => {
    expect(purchaseAlreadyFired('cs_test_1')).toBe(false)
    markPurchaseFired('cs_test_1')
    expect(purchaseAlreadyFired('cs_test_1')).toBe(true)
  })
})
