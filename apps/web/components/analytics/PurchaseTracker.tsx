'use client'

import { useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  markPurchaseFired,
  purchaseAlreadyFired,
  trackPurchase,
} from '@/lib/analytics/events'

/**
 * After Stripe returns to /pricing?checkout=success&session_id=..., verify
 * the session server-side and emit purchase once per transaction_id.
 */
export function PurchaseTracker() {
  const searchParams = useSearchParams()

  useEffect(() => {
    const checkout = searchParams.get('checkout')
    const sessionId = searchParams.get('session_id')
    if (checkout !== 'success' || !sessionId) return
    if (purchaseAlreadyFired(sessionId)) return

    let cancelled = false
    void fetch(`/api/stripe/verify-session?session_id=${encodeURIComponent(sessionId)}`)
      .then(async res => {
        if (!res.ok) return
        const data = (await res.json()) as {
          paid?: boolean
          transaction_id?: string
          value?: number
          tier?: string
        }
        if (cancelled || !data.paid || !data.transaction_id) return
        if (purchaseAlreadyFired(data.transaction_id)) return
        trackPurchase({
          transaction_id: data.transaction_id,
          value: typeof data.value === 'number' ? data.value : 0,
          tier: data.tier ?? 'vip',
        })
        markPurchaseFired(data.transaction_id)
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
    }
  }, [searchParams])

  return null
}
