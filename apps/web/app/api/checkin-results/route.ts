export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { clientSafeError } from '@/lib/http/clientError'
import type { Json } from '@evolved-pros/db'

export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const courseId = searchParams.get('course_id')
  const checkinType = searchParams.get('checkin_type')

  let query = supabase
    .from('checkin_results')
    .select('id, course_id, module_number, checkin_type, score, max_score, result_json, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)

  if (courseId) query = query.eq('course_id', courseId)
  if (checkinType) query = query.eq('checkin_type', checkinType)

  const { data, error } = await query.maybeSingle()
  if (error) {
    return NextResponse.json(
      { error: clientSafeError('[GET /api/checkin-results]', error, 'Could not load your check-in.') },
      { status: 500 },
    )
  }

  return NextResponse.json({ result: data ?? null })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: Record<string, unknown>
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const courseId = typeof body.course_id === 'string' ? body.course_id.trim() : null
  const moduleNumber = typeof body.module_number === 'number' ? body.module_number : null
  const checkinType = typeof body.checkin_type === 'string' ? body.checkin_type.trim() : null
  const score = typeof body.score === 'number' ? body.score : null
  const maxScore = typeof body.max_score === 'number' ? body.max_score : null
  const resultJson = body.result_json ?? null

  if (!courseId) return NextResponse.json({ error: 'course_id is required' }, { status: 422 })
  if (!checkinType) return NextResponse.json({ error: 'checkin_type is required' }, { status: 422 })
  if (score === null) return NextResponse.json({ error: 'score is required' }, { status: 422 })
  if (maxScore === null) return NextResponse.json({ error: 'max_score is required' }, { status: 422 })

  /* checkin_results.user_id FKs auth.users(id) and RLS checks auth.uid(). */
  const { data, error } = await supabase
    .from('checkin_results')
    .insert({
      user_id: user.id,
      course_id: courseId,
      module_number: moduleNumber,
      checkin_type: checkinType,
      score,
      max_score: maxScore,
      result_json: resultJson as Json,
    })
    .select('id, course_id, module_number, checkin_type, score, max_score, created_at')
    .single()

  if (error || !data) {
    return NextResponse.json(
      { error: clientSafeError('[POST /api/checkin-results]', error, 'Failed to save check-in result') },
      { status: 500 },
    )
  }

  return NextResponse.json({ result: data }, { status: 201 })
}
