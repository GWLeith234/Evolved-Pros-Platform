export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { clientSafeError } from '@/lib/http/clientError'
import { isMissingSingleRow } from '@/lib/http/missingRow'

export async function PATCH(_request: Request, props: { params: Promise<{ pairId: string }> }) {
  const params = await props.params;
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: pair, error: fetchErr } = await adminClient
    .from('accountability_pairs')
    .select('id, user_id, partner_id, status')
    .eq('id', params.pairId)
    .single()

  if (fetchErr && !isMissingSingleRow(fetchErr)) {
    return NextResponse.json(
      { error: clientSafeError('[PATCH /api/accountability/[pairId]/accept] fetch', fetchErr, 'Could not load that pair.') },
      { status: 500 },
    )
  }
  if (!pair) return NextResponse.json({ error: 'Pair not found' }, { status: 404 })

  // Only the invited person (partner_id) can accept.
  // Compare public.users.id, not the auth uid.
  if ((pair as Record<string, unknown>).partner_id !== profile.id) {
    return NextResponse.json({ error: 'Only the invited member can accept' }, { status: 403 })
  }

  if ((pair as Record<string, unknown>).status !== 'pending') {
    return NextResponse.json({ error: 'Pair is not in pending state' }, { status: 409 })
  }

  const { data: updated, error: updateErr } = await adminClient
    .from('accountability_pairs')
    .update({ status: 'active', paired_at: new Date().toISOString() })
    .eq('id', params.pairId)
    .select('id, user_id, partner_id, course_id, status, paired_at, created_at')
    .single()

  if (updateErr || !updated) {
    return NextResponse.json(
      { error: clientSafeError('[PATCH /api/accountability/[pairId]/accept]', updateErr, 'Failed to accept') },
      { status: 500 },
    )
  }

  return NextResponse.json({ pair: updated })
}
