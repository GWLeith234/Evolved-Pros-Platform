import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { clientSafeError } from '@/lib/http/clientError'
import { saveOnboardingProgress } from '@/lib/onboarding/saveOnboardingProgress'

export async function PATCH(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const step = (body as { step?: unknown }).step
  if (typeof step !== 'number' || !Number.isInteger(step) || step < 1 || step > 5) {
    return NextResponse.json({ error: 'step must be 1–5' }, { status: 422 })
  }

  const saved = await saveOnboardingProgress(
    { id: user.id, email: user.email },
    { onboarding_step: step },
  )
  if (!saved.ok) {
    if (saved.reason === 'empty') {
      console.error('[onboarding/step] wrote zero rows', { userId: user.id })
      return NextResponse.json({ error: 'No user record was written' }, { status: 404 })
    }
    return NextResponse.json(
      { error: clientSafeError('[PATCH /api/onboarding/step]', saved.error, 'Could not save your progress.') },
      { status: 500 },
    )
  }

  return NextResponse.json({ ok: true })
}
