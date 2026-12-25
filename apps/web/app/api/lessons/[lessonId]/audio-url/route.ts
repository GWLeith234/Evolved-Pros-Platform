import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { canOpenSeriesLesson } from '@/lib/entitlements'
import {
  MASTER_SALES_AUDIO_BUCKET,
  MASTER_SALES_AUDIO_TTL_SECONDS,
  MASTER_SALES_SERIES_SLUG,
} from '@/lib/academy/masterSalesSeries'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, props: { params: Promise<{ lessonId: string }> }) {
  const params = await props.params;
  const supabase = await createClient()
  const profile = await resolveCurrentUser(supabase)
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: lesson } = await adminClient
    .from('lessons')
    .select(
      'id, is_published, module_number, required_tier, audio_path, course:courses(slug, required_tier, is_published)',
    )
    .eq('id', params.lessonId)
    .maybeSingle()

  const courseRel = (lesson as {
    course?:
      | { slug?: string; required_tier?: string; is_published?: boolean }
      | { slug?: string; required_tier?: string; is_published?: boolean }[]
      | null
  } | null)?.course
  const courseRow = Array.isArray(courseRel) ? courseRel[0] : courseRel

  if (
    !lesson ||
    !lesson.is_published ||
    !courseRow?.is_published ||
    courseRow.slug !== MASTER_SALES_SERIES_SLUG ||
    !lesson.audio_path
  ) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  if (!canOpenSeriesLesson({
    tier: profile.tier,
    tierStatus: profile.tier_status,
    courseSlug: courseRow.slug,
    moduleNumber: lesson.module_number,
    lessonRequiredTier: lesson.required_tier,
    courseRequiredTier: courseRow.required_tier,
  })) {
    return NextResponse.json({ error: 'Upgrade required' }, { status: 403 })
  }

  const { data, error } = await adminClient.storage
    .from(MASTER_SALES_AUDIO_BUCKET)
    .createSignedUrl(lesson.audio_path, MASTER_SALES_AUDIO_TTL_SECONDS)

  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  return NextResponse.json({
    url: data.signedUrl,
    expiresIn: MASTER_SALES_AUDIO_TTL_SECONDS,
  })
}
