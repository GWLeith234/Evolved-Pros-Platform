/**
 * GET /api/stripe/verify-session?session_id=cs_...
 *
 * Read-only Stripe Checkout lookup for the GA4 purchase event. Returns
 * paid status, amount, currency, and tier. Does not write.
 */

export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getStripe, stripeConfigured } from '@/lib/stripe/config'

export async function GET(request: Request) {
  if (!stripeConfigured()) {
    return NextResponse.json({ error: 'Payments are not available yet.' }, { status: 503 })
  }

  const sessionId = new URL(request.url).searchParams.get('session_id')?.trim() ?? ''
  if (!sessionId.startsWith('cs_')) {
    return NextResponse.json({ error: 'Invalid session.' }, { status: 422 })
  }

  try {
    const stripe = getStripe()
    const session = await stripe.checkout.sessions.retrieve(sessionId)
    const paid = session.payment_status === 'paid' || session.status === 'complete'
    const amountTotal = typeof session.amount_total === 'number' ? session.amount_total / 100 : 0
    const tier =
      (typeof session.metadata?.tier === 'string' && session.metadata.tier) ||
      (amountTotal >= 849 ? 'pro' : 'vip')
    return NextResponse.json({
      ok: paid,
      paid,
      transaction_id: session.id,
      value: amountTotal,
      currency: 'USD',
      tier,
    })
  } catch {
    return NextResponse.json({ error: 'Could not verify checkout.' }, { status: 404 })
  }
}
