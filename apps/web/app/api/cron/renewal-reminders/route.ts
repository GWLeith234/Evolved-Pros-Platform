/**
 * Retired renewal-reminders stub.
 *
 * The scheduled trigger in `.github/workflows/cron.yml` is removed.
 * This route stays authenticated so a leftover caller still fails closed
 * without CRON_SECRET, and returns tagged: 0.
 *
 * TODO(VENDASTA-3): renewal reminders need a Stripe implementation.
 * The previous contact-tag path was a no-op (no real user had a
 * contact id). Do not implement Stripe here. Do not re-add a schedule
 * until that work lands.
 */

import { authorizeCronBearer } from '@/lib/cron/authorize'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  // Guard: require CRON_SECRET. /api/cron is public in middleware.
  const gate = authorizeCronBearer(request.headers.get('authorization'), process.env.CRON_SECRET)
  if (!gate.ok) {
    if (gate.status === 500) console.error('[Cron] CRON_SECRET is not set')
    return Response.json({ error: gate.error }, { status: gate.status })
  }

  // TODO(VENDASTA-3): Stripe renewal reminders. Do not implement here.
  return Response.json({ ok: true, tagged: 0 })
}
