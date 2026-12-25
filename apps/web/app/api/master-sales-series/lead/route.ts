export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import {
  clientIpFrom,
  createRateLimiter,
  validateMssLead,
  type MssLeadInput,
} from '@/lib/academy/masterSalesLead'
import { sendMasterSalesLeadEmail } from '@/lib/resend/emails/master-sales-lead'

const limiter = createRateLimiter(5, 10 * 60 * 1000)

export async function POST(request: Request) {
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: MssLeadInput
  try {
    body = (await request.json()) as MssLeadInput
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const result = validateMssLead(body)
  if (result.kind === 'bot') {
    return NextResponse.json({ ok: true })
  }
  if (result.kind === 'invalid') {
    return NextResponse.json({ error: result.error }, { status: 422 })
  }

  if (!limiter.check(clientIpFrom(request.headers))) {
    return NextResponse.json(
      { error: 'Too many requests from this connection. Please try again shortly.' },
      { status: 429 },
    )
  }

  const lead = result.value
  const consentedAt = new Date().toISOString()

  const { data: inserted, error } = await adminClient
    .from('mss_lead_optins')
    .insert({
      user_id: profile.id,
      name: lead.name,
      email: lead.email,
      company: lead.company,
      role_type: lead.role_type,
      team_size: lead.team_size,
      note: lead.note,
      consent: true,
      consent_text: lead.consent_text,
      consented_at: consentedAt,
      qualified: lead.qualified,
      source_placement: lead.source_placement,
      source_content_id: lead.source_content_id,
      utm: lead.utm,
    } as never)
    .select('id')
    .maybeSingle()

  if (error || !inserted) {
    console.error('[POST /api/master-sales-series/lead] insert failed', error?.code ?? 'unknown')
    return NextResponse.json(
      { error: 'Something went wrong on our end. Please try again shortly.' },
      { status: 500 },
    )
  }

  void sendMasterSalesLeadEmail(lead)
    .then(async ok => {
      if (!ok) return
      await adminClient
        .from('mss_lead_optins')
        .update({ notified_at: new Date().toISOString() } as never)
        .eq('id', inserted.id)
    })
    .catch(() => {
      console.error('[POST /api/master-sales-series/lead] notify failed')
    })

  return NextResponse.json({ ok: true, qualified: lead.qualified })
}
