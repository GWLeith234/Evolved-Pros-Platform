export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { clientSafeError } from '@/lib/http/clientError'
import type { Json } from '@evolved-pros/db'

export async function GET(request: Request) {
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const courseId = searchParams.get('course_id')
  const domain   = searchParams.get('domain')

  let query = supabase
    .from('strategic_plans')
    .select('id, course_id, domain, content, status, updated_at, created_at')
    .eq('user_id', profile.id)
    .order('updated_at', { ascending: false })

  if (courseId) query = query.eq('course_id', courseId)
  if (domain)   query = query.eq('domain', domain)

  const { data, error } = await query
  if (error) {
    return NextResponse.json(
      { error: clientSafeError('[GET /api/strategic-plans]', error, 'Could not load plans.') },
      { status: 500 },
    )
  }

  return NextResponse.json({ plans: data ?? [] })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: Record<string, unknown>
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const courseId = typeof body.course_id === 'string' ? body.course_id.trim() : null
  const domain   = typeof body.domain    === 'string' ? body.domain.trim()    : null
  const content  = body.content ?? null

  if (!courseId) return NextResponse.json({ error: 'course_id is required' }, { status: 422 })
  if (!domain)   return NextResponse.json({ error: 'domain is required' }, { status: 422 })
  if (!content)  return NextResponse.json({ error: 'content is required' }, { status: 422 })

  // Upsert — one WIG per user+domain
  const { data, error } = await supabase
    .from('strategic_plans')
    .upsert(
      {
        user_id: profile.id,
        course_id: courseId,
        domain,
        content: content as Json,
        status: 'active',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,domain' },
    )
    .select('id, course_id, domain, content, status, updated_at, created_at')
    .single()

  if (error || !data) {
    return NextResponse.json(
      { error: clientSafeError('[POST /api/strategic-plans]', error, 'Failed to save plan') },
      { status: 500 },
    )
  }

  return NextResponse.json({ plan: data }, { status: 201 })
}
