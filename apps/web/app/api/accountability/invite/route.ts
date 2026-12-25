export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { createNotification } from '@/lib/notifications/create'
import { clientSafeError } from '@/lib/http/clientError'

export async function POST(request: Request) {
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: Record<string, unknown>
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const partnerEmail = typeof body.partner_email === 'string' ? body.partner_email.trim().toLowerCase() : null
  const courseId     = typeof body.course_id     === 'string' ? body.course_id.trim()                   : null

  if (!partnerEmail) return NextResponse.json({ error: 'partner_email is required' }, { status: 422 })
  if (!courseId)     return NextResponse.json({ error: 'course_id is required' },     { status: 422 })
  if (partnerEmail === profile.email?.toLowerCase()) {
    return NextResponse.json({ error: 'You cannot invite yourself' }, { status: 422 })
  }

  // Look up partner by email
  const { data: partner, error: lookupErr } = await adminClient
    .from('users')
    .select('id, display_name, full_name, email')
    .ilike('email', partnerEmail)
    .maybeSingle()

  if (lookupErr) {
    return NextResponse.json(
      { error: clientSafeError('[POST /api/accountability/invite] lookup', lookupErr, 'Could not look up that member.') },
      { status: 500 },
    )
  }
  if (!partner) {
    return NextResponse.json({ error: 'No member found with that email address' }, { status: 404 })
  }
  if (partner.id === profile.id) {
    return NextResponse.json({ error: 'You cannot invite yourself' }, { status: 422 })
  }

  // Check for existing active/pending pair between these two users.
  // Key on public.users.id (resolveCurrentUser), not the auth uid.
  const { data: existing, error: existingErr } = await adminClient
    .from('accountability_pairs')
    .select('id, status')
    .or(`and(user_id.eq.${profile.id},partner_id.eq.${partner.id}),and(user_id.eq.${partner.id},partner_id.eq.${profile.id})`)
    .in('status', ['active', 'pending'])
    .maybeSingle()

  if (existingErr) {
    return NextResponse.json(
      { error: clientSafeError('[POST /api/accountability/invite] existing', existingErr, 'Could not check for an existing pair.') },
      { status: 500 },
    )
  }

  if (existing) {
    return NextResponse.json({ error: 'An active or pending pair already exists with this member' }, { status: 409 })
  }

  // Insert pair
  const { data: pair, error: pairErr } = await adminClient
    .from('accountability_pairs')
    .insert({
      user_id:    profile.id,
      partner_id: partner.id,
      course_id:  courseId,
      status:     'pending',
    })
    .select('id, user_id, partner_id, course_id, status, paired_at, created_at')
    .single()

  if (pairErr || !pair) {
    return NextResponse.json(
      { error: clientSafeError('[POST /api/accountability/invite] insert', pairErr, 'Failed to create invite') },
      { status: 500 },
    )
  }

  // Notify the partner
  const inviterName = profile.full_name
    ?? profile.display_name
    ?? profile.email
    ?? 'A member'

  // accountability_invite is not in the notifications.type CHECK — it never
  // landed. Reuse the existing factory + system_general so the invite
  // actually reaches the bell.
  void createNotification({
    userId:    partner.id,
    type:      'system_general',
    title:     'Accountability Partner Invite',
    body:      `${inviterName} wants to be your accountability partner`,
    actionUrl: '/academy/accountability',
  })

  return NextResponse.json({ pair, partner }, { status: 201 })
}
