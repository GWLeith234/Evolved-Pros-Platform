export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { clientSafeError } from '@/lib/http/clientError'
import { isMissingSingleRow } from '@/lib/http/missingRow'

// PATCH: cancel (inviter) or decline (partner) — sets status=inactive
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
      { error: clientSafeError('[PATCH /api/accountability/[pairId]] fetch', fetchErr, 'Could not load that pair.') },
      { status: 500 },
    )
  }
  if (!pair) return NextResponse.json({ error: 'Pair not found' }, { status: 404 })

  const p = pair as Record<string, unknown>
  // Both the inviter and the partner may cancel/end the relationship.
  // Compare public.users.id, not the auth uid.
  if (p.user_id !== profile.id && p.partner_id !== profile.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: updated, error: updateErr } = await adminClient
    .from('accountability_pairs')
    .update({ status: 'inactive' })
    .eq('id', params.pairId)
    .select('id, status')
    .single()

  if (updateErr || !updated) {
    return NextResponse.json(
      { error: clientSafeError('[PATCH /api/accountability/[pairId]]', updateErr, 'Failed to update') },
      { status: 500 },
    )
  }

  return NextResponse.json({ pair: updated })
}
