export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { clientSafeError } from '@/lib/http/clientError'

export async function GET(request: Request) {
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const weekStart = searchParams.get('week_start')

  let query = supabase
    .from('weekly_commitments')
    .select('id, commitment, is_completed, completed_at, week_start')
    .eq('user_id', profile.id)
    .order('created_at', { ascending: true })

  if (weekStart) query = query.eq('week_start', weekStart)

  const { data, error } = await query
  if (error) {
    return NextResponse.json(
      { error: clientSafeError('[GET /api/commitments]', error, 'Could not load commitments.') },
      { status: 500 },
    )
  }

  return NextResponse.json({ commitments: data ?? [] })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: Record<string, unknown>
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const weekStart = typeof body.week_start === 'string' ? body.week_start.trim() : null
  const courseId = typeof body.course_id === 'string' ? body.course_id.trim() : null
  const rawCommitments = Array.isArray(body.commitments) ? body.commitments : []
  const commitmentTexts: string[] = rawCommitments
    .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    .slice(0, 3)
    .map(c => c.trim())

  if (!weekStart) return NextResponse.json({ error: 'week_start is required' }, { status: 422 })
  if (!commitmentTexts.length) return NextResponse.json({ error: 'At least one commitment is required' }, { status: 422 })

  const rows = commitmentTexts.map(commitment => ({
    user_id: profile.id,
    week_start: weekStart,
    commitment,
    course_id: courseId,
    is_completed: false,
  }))

  const { data, error } = await supabase
    .from('weekly_commitments')
    .insert(rows)
    .select('id, commitment, is_completed, completed_at, week_start')

  if (error || !data) {
    return NextResponse.json(
      { error: clientSafeError('[POST /api/commitments]', error, 'Failed to save commitments') },
      { status: 500 },
    )
  }

  return NextResponse.json({ commitments: data }, { status: 201 })
}
