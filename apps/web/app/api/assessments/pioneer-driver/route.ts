export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { clientSafeError, logProviderError } from '@/lib/http/clientError'
import type { Json } from '@evolved-pros/db'

type AssessmentType = 'PIONEER' | 'DRIVER' | 'CONNECTOR' | 'ARCHITECT'
const VALID_TYPES: AssessmentType[] = ['PIONEER', 'DRIVER', 'CONNECTOR', 'ARCHITECT']

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data, error } = await supabase
    .from('assessments')
    .select('id, user_id, assessment_type, type_result, scores_json, created_at')
    .eq('user_id', user.id)
    .eq('assessment_type', 'pioneer-driver')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    return NextResponse.json(
      { error: clientSafeError('[GET /api/assessments/pioneer-driver]', error, 'Could not load your assessment.') },
      { status: 500 },
    )
  }

  return NextResponse.json({ assessment: data ?? null })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: Record<string, unknown>
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const typeResult = typeof body.type_result === 'string' ? body.type_result.toUpperCase() : null
  const scoresJson = body.scores_json ?? null

  if (!typeResult || !VALID_TYPES.includes(typeResult as AssessmentType)) {
    return NextResponse.json({ error: 'type_result must be one of PIONEER, DRIVER, CONNECTOR, ARCHITECT' }, { status: 422 })
  }

  /* assessments.user_id FKs auth.users(id) and RLS checks auth.uid().
     Use the session-aware client so the JWT is sent, mirroring the
     checkin_results route that QA confirmed works. */
  const { data: assessment, error: insertError } = await supabase
    .from('assessments')
    .insert({
      user_id: user.id,
      assessment_type: 'pioneer-driver',
      type_result: typeResult,
      scores_json: scoresJson as Json,
    })
    .select('id, user_id, assessment_type, type_result, scores_json, created_at')
    .single()

  if (insertError || !assessment) {
    return NextResponse.json(
      { error: clientSafeError('[POST /api/assessments/pioneer-driver] insert', insertError, 'Failed to save assessment') },
      { status: 500 },
    )
  }

  /* Follow-up users-table update still needs public.users.id (legacy
     accounts have auth.uid() ≠ public.users.id). adminClient because
     RLS on users.update is admin-only. */
  const profile = await resolveCurrentUser(supabase)
  if (profile) {
    const { error: updateError } = await adminClient
      .from('users')
      .update({ pioneer_driver_type: typeResult })
      .eq('id', profile.id)

    if (updateError) {
      // Non-fatal — assessment was saved. Log a redacted provider error only.
      logProviderError('[POST /api/assessments/pioneer-driver] user update', updateError)
    }
  }

  return NextResponse.json({ assessment }, { status: 201 })
}
