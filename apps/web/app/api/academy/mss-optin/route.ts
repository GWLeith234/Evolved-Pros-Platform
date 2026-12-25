/**
 * POST /api/academy/mss-optin
 *
 * Public Module 1 opt-in. Inserts mss_lead_optins (migration 116), creates
 * or reuses a Community user, and emails a magic link that lands on
 * Module 1 Lesson 1. Service role only. Rate-limited, honeypot, validated.
 */

export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import { adminClient } from '@/lib/supabase/admin'
import { MagicLinkEmail } from '@/lib/resend/emails/MagicLink'
import { authCallbackUrl, magicLinkCallbackUrl } from '@/lib/auth/authOrigin'
import { MAGIC_LINK_SEND_FAILED } from '@/lib/auth/magicLink'
import { clientIpFrom, createRateLimiter } from '@/lib/speaking/inquiry'
import {
  MSS_MODULE1_OPTIN_PATH,
  MSS_MODULE1_OPTIN_PLACEMENT,
  validateMssModule1Optin,
  type MssModule1OptinInput,
} from '@/lib/academy/mssModule1Optin'

const limiter = createRateLimiter(5, 10 * 60 * 1000)
const FROM_ADDRESS = process.env.RESEND_FROM_EMAIL ?? 'Evolved Pros <noreply@evolvedpros.com>'

async function findUserIdByEmail(email: string): Promise<string | null> {
  const { data } = await adminClient
    .from('users')
    .select('id')
    .eq('email', email)
    .limit(1)
    .maybeSingle()
  return (data as { id?: string } | null)?.id ?? null
}

export async function POST(request: Request) {
  let body: MssModule1OptinInput
  try {
    body = (await request.json()) as MssModule1OptinInput
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const parsed = validateMssModule1Optin(body)
  if (parsed.kind === 'bot') {
    return NextResponse.json({ ok: true })
  }
  if (parsed.kind === 'invalid') {
    return NextResponse.json({ error: parsed.error }, { status: 422 })
  }

  if (!limiter.check(clientIpFrom(request.headers))) {
    return NextResponse.json(
      { error: 'Too many submissions from this connection. Please try again shortly.' },
      { status: 429 },
    )
  }

  const { firstName, email, utm } = parsed.value

  await adminClient.auth.admin
    .createUser({
      email,
      email_confirm: false,
      user_metadata: { full_name: firstName, first_name: firstName },
    })
    .catch(() => undefined)

  const userId = await findUserIdByEmail(email)

  const { error: insertError } = await adminClient.from('mss_lead_optins').insert({
    user_id: userId,
    name: firstName,
    email,
    consent: true,
    consent_text: 'Module 1 public opt-in on /media/academy',
    consented_at: new Date().toISOString(),
    qualified: false,
    source_placement: MSS_MODULE1_OPTIN_PLACEMENT,
    utm,
  } as never)

  if (insertError) {
    console.error('[POST /api/academy/mss-optin] insert failed', insertError.code ?? 'unknown')
    return NextResponse.json(
      { error: 'Something went wrong on our end. Please try again shortly.' },
      { status: 500 },
    )
  }

  const { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({
    type: 'magiclink',
    email,
    options: { redirectTo: authCallbackUrl(MSS_MODULE1_OPTIN_PATH) },
  })

  const hashedToken = linkData?.properties?.hashed_token
  if (linkErr || !hashedToken) {
    console.error('[POST /api/academy/mss-optin] generateLink failed', linkErr?.message ?? 'no token')
    return NextResponse.json({ error: MAGIC_LINK_SEND_FAILED }, { status: 500 })
  }

  const loginUrl = magicLinkCallbackUrl(hashedToken, 'magiclink', MSS_MODULE1_OPTIN_PATH)
  const resend = new Resend(process.env.RESEND_API_KEY)
  const { error: emailError } = await resend.emails.send({
    from: FROM_ADDRESS,
    to: email,
    subject: 'Your Evolved Pros login link',
    react: MagicLinkEmail({ magicLink: loginUrl }),
  })

  if (emailError) {
    console.error('[POST /api/academy/mss-optin] Resend failed', emailError.message)
    return NextResponse.json({ error: MAGIC_LINK_SEND_FAILED }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
