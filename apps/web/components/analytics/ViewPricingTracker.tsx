'use client'

import { useEffect, useRef } from 'react'
import { trackViewPricing } from '@/lib/analytics/events'

/** Fire view_pricing once per visit to /pricing. */
export function ViewPricingTracker() {
  const fired = useRef(false)
  useEffect(() => {
    if (fired.current) return
    fired.current = true
    trackViewPricing()
  }, [])
  return null
}
