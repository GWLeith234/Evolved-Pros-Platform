import { redirect } from 'next/navigation'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'

export default async function MyProfileRedirectPage({
  searchParams,
}: {
  searchParams?: Record<string, string | string[] | undefined>
}) {
  const profile = await resolveCurrentUser()
  if (!profile) redirect('/login')

  const params = new URLSearchParams()
  if (searchParams) {
    for (const [key, value] of Object.entries(searchParams)) {
      if (value === undefined) continue
      if (Array.isArray(value)) {
        for (const v of value) params.append(key, v)
      } else {
        params.append(key, value)
      }
    }
  }
  const qs = params.toString()
  redirect(`/profile/${profile.id}${qs ? `?${qs}` : ''}`)
}
