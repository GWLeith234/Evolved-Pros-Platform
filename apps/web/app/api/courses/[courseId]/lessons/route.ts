import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { canOpenLesson } from '@/lib/entitlements'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, props: { params: Promise<{ courseId: string }> }) {
  const params = await props.params;
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: course } = await supabase
    .from('courses')
    .select('id, slug, pillar_number, required_tier')
    .eq('id', params.courseId)
    .single()

  if (!course) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { data: lessons } = await supabase
    .from('lessons')
    .select('id, course_id, slug, title, duration_seconds, sort_order, is_published')
    .eq('course_id', params.courseId)
    .eq('is_published', true)
    .order('sort_order')

  if (!lessons?.length) return NextResponse.json({ lessons: [] })

  const lessonIds = lessons.map(l => l.id)
  const { data: progress } = await supabase
    .from('lesson_progress')
    .select('lesson_id, completed_at, watch_time_seconds')
    .eq('user_id', profile.id)
    .in('lesson_id', lessonIds)

  const progressMap = new Map((progress ?? []).map(p => [p.lesson_id, p]))

  const result = lessons.map(l => {
    const prog = progressMap.get(l.id)
    const isLocked = !canOpenLesson({
      tier: profile.tier,
      tierStatus: profile.tier_status,
      requiredTier: course.required_tier,
      courseSlug: course.slug,
      pillarNumber: course.pillar_number,
      sortOrder: l.sort_order,
    })
    return {
      id: l.id,
      slug: l.slug,
      title: l.title,
      description: null,
      muxPlaybackId: null,
      durationSeconds: l.duration_seconds,
      sortOrder: l.sort_order,
      isPublished: l.is_published,
      completedAt: prog?.completed_at ?? null,
      watchTimeSeconds: prog?.watch_time_seconds ?? 0,
      isLocked,
    }
  })

  return NextResponse.json({ lessons: result })
}
