export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { clientSafeError } from '@/lib/http/clientError'
import type { Json } from '@evolved-pros/db'

export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: Record<string, unknown>
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const content = body.content
  if (content === undefined) return NextResponse.json({ error: 'content is required' }, { status: 422 })

  const { data, error } = await supabase
    .from('strategic_plans')
    .update({ content: content as Json, updated_at: new Date().toISOString() })
    .eq('id', params.id)
    .eq('user_id', profile.id)
    .select('id, course_id, domain, content, status, updated_at')
    .single()

  if (error || !data) {
    return NextResponse.json(
      { error: clientSafeError('[PATCH /api/strategic-plans/[id]]', error, 'Not found or not authorised') },
      { status: 500 },
    )
  }

  return NextResponse.json({ plan: data })
}
