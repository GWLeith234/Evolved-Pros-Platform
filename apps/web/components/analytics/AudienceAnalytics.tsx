import { Suspense } from 'react'
import { getClarityId, getGaMeasurementId } from '@/lib/analytics/public-ids'
import { AttributionCapture } from './AttributionCapture'
import { DatamoonPixel } from './DatamoonPixel'
import { GoogleAnalytics } from './GoogleAnalytics'
import { MicrosoftClarity } from './MicrosoftClarity'

/**
 * Audience tags for the membership app. Datamoon loads on every page.
 * GA4 and Clarity render only when the corresponding env vars are set so
 * production can deploy those tags without secrets.
 */
export function AudienceAnalytics() {
  const gaId = getGaMeasurementId()
  const clarityId = getClarityId()

  return (
    <>
      <DatamoonPixel />
      <AttributionCapture />
      {gaId ? (
        <Suspense fallback={null}>
          <GoogleAnalytics measurementId={gaId} />
        </Suspense>
      ) : null}
      {clarityId ? <MicrosoftClarity clarityId={clarityId} /> : null}
    </>
  )
}
