import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { clientSafeError } from '@/lib/http/clientError'
import { supabaseIntakeDb } from '@/lib/crm/intakeDb'
import {
  displayNameFromEmail,
  notifyJoinIfNew,
  upsertJoinProspect,
} from '@/lib/crm/join'
import { saveOnboardingProgress } from '@/lib/onboarding/saveOnboardingProgress'

export async function PATCH() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const saved = await saveOnboardingProgress(
    { id: user.id, email: user.email },
    { onboarding_completed: true, onboarding_step: 5 },
  )
  if (!saved.ok) {
    if (saved.reason === 'empty') {
      console.error('[onboarding/complete] wrote zero rows', { userId: user.id })
      return NextResponse.json({ error: 'No user record was written' }, { status: 404 })
    }
    return NextResponse.json(
      { error: clientSafeError('[PATCH /api/onboarding/complete]', saved.error, 'Could not finish onboarding.') },
      { status: 500 },
    )
  }

  // Backstop for join CRM when the client provision hook was skipped.
  // user_id is the public profile id from the write above, not a second guess.
  try {
    const { data: profileRows } = await adminClient
      .from('users')
      .select('id, email, full_name, first_name, last_name')
      .eq('id', saved.profileId)
      .limit(1)
    const profile = (Array.isArray(profileRows) ? profileRows[0] : profileRows) as {
      full_name?: string | null
      first_name?: string | null
      last_name?: string | null
    } | null
    const fullName =
      profile?.full_name?.trim() ||
      [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim() ||
      displayNameFromEmail(user.email)
    const joinWrite = { email: user.email.toLowerCase(), full_name: fullName, user_id: saved.profileId }
    const crm = await upsertJoinProspect(supabaseIntakeDb, joinWrite)
    if (crm.kind === 'error') {
      console.error('[onboarding/complete] join crm failed', crm.code ?? 'unknown')
    } else {
      const notified = await notifyJoinIfNew(supabaseIntakeDb, joinWrite, crm)
      if (notified.code) {
        console.error('[onboarding/complete] join notify failed', notified.code)
      }
    }
  } catch {
    console.error('[onboarding/complete] join crm threw')
  }

  return NextResponse.json({ ok: true })
}
