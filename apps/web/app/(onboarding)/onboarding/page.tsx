export const dynamic = 'force-dynamic'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow'
import { readOnboardingProfile } from '@/lib/onboarding/saveOnboardingProgress'
import { cookies } from 'next/headers'
import { POST_ONBOARDING_COOKIE, safePostOnboardingPath } from '@/lib/onboarding/postOnboardingRedirect'

export default async function OnboardingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Same id-then-email row the step and complete writes update. A missing
  // row or a lookup error renders step 1 and does not redirect to /home.
  const profile = await readOnboardingProfile({ id: user.id, email: user.email ?? null })

  if (profile?.onboarding_completed === true) {
    const intended = safePostOnboardingPath((await cookies()).get(POST_ONBOARDING_COOKIE)?.value)
    redirect(intended ?? '/home')
  }

  const initialStep = profile?.onboarding_step ?? 1
  const displayName = profile?.display_name ?? profile?.full_name ?? ''
  const company = profile?.company ?? ''

  return <OnboardingFlow initialStep={initialStep} displayName={displayName} company={company} />
}
