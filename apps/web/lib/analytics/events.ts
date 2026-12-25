/**
 * Queued GA4 event helper.
 *
 * GoogleAnalytics loads gtag with strategy="lazyOnload", so early conversions
 * used to drop. Events fired before window.gtag exists land on
 * window.__ep_ga_queue and flush once gtag initializes. Attribution params
 * from attribution.ts attach automatically.
 */

import { attributionEventParams, captureAttributionFromWindow } from './attribution'

export const GA_QUEUE_KEY = '__ep_ga_queue'

export type GaEventName =
  | 'sign_up'
  | 'mss_module1_optin'
  | 'view_pricing'
  | 'begin_checkout'
  | 'purchase'
  | 'lesson_audio_play'
  | 'event_rsvp'
  | 'brief_subscribe'

export interface QueuedGaEvent {
  name: string
  params: Record<string, unknown>
}

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
    __ep_ga_queue?: QueuedGaEvent[]
    __ep_ga_flush?: () => void
  }
}

function queue(): QueuedGaEvent[] {
  if (typeof window === 'undefined') return []
  if (!window.__ep_ga_queue) window.__ep_ga_queue = []
  return window.__ep_ga_queue
}

export function gtagReady(): boolean {
  return typeof window !== 'undefined' && typeof window.gtag === 'function'
}

export function flushGaQueue(): void {
  if (!gtagReady()) return
  const pending = queue().splice(0, queue().length)
  for (const event of pending) {
    window.gtag!('event', event.name, event.params)
  }
}

export function installGaFlush(): void {
  if (typeof window === 'undefined') return
  window.__ep_ga_flush = flushGaQueue
  flushGaQueue()
}

export function trackGaEvent(
  name: GaEventName | string,
  params: Record<string, unknown> = {},
): void {
  if (typeof window === 'undefined') return
  captureAttributionFromWindow()
  const payload = {
    ...attributionEventParams(),
    ...params,
  }
  if (gtagReady()) {
    window.gtag!('event', name, payload)
    return
  }
  queue().push({ name, params: payload })
}

export function trackSignUp(params: Record<string, unknown> = {}): void {
  trackGaEvent('sign_up', { method: 'community', ...params })
}

export function trackMssModule1Optin(params: Record<string, unknown> = {}): void {
  trackGaEvent('mss_module1_optin', params)
}

export function trackViewPricing(params: Record<string, unknown> = {}): void {
  trackGaEvent('view_pricing', params)
}

export function trackBeginCheckout(opts: {
  tier: 'vip' | 'pro'
  value: 99 | 849
}): void {
  trackGaEvent('begin_checkout', {
    tier: opts.tier,
    value: opts.value,
    currency: 'USD',
  })
}

export function trackPurchase(opts: {
  transaction_id: string
  value: number
  tier: string
}): void {
  trackGaEvent('purchase', {
    transaction_id: opts.transaction_id,
    value: opts.value,
    currency: 'USD',
    tier: opts.tier,
  })
}

export function trackLessonAudioPlay(opts: {
  course_slug: string
  module_number: number
  lesson_slug: string
  tier: string
}): void {
  trackGaEvent('lesson_audio_play', opts)
}

export function trackEventRsvp(params: Record<string, unknown> = {}): void {
  trackGaEvent('event_rsvp', params)
}

export function trackBriefSubscribe(params: Record<string, unknown> = {}): void {
  trackGaEvent('brief_subscribe', params)
}

export const PURCHASE_DEDUP_PREFIX = 'ep_purchase_'

export function purchaseAlreadyFired(transactionId: string): boolean {
  if (typeof sessionStorage === 'undefined') return false
  try {
    return sessionStorage.getItem(`${PURCHASE_DEDUP_PREFIX}${transactionId}`) === '1'
  } catch {
    return false
  }
}

export function markPurchaseFired(transactionId: string): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.setItem(`${PURCHASE_DEDUP_PREFIX}${transactionId}`, '1')
  } catch {
    // Private mode can throw. The server verify still ran.
  }
}
