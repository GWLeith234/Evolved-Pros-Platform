'use client'

import { useEffect } from 'react'
import { captureAttributionFromWindow } from '@/lib/analytics/attribution'
import { installGaFlush } from '@/lib/analytics/events'

/** Capture UTMs on every page load and flush any queued GA4 events. */
export function AttributionCapture() {
  useEffect(() => {
    captureAttributionFromWindow()
    installGaFlush()
  }, [])
  return null
}
