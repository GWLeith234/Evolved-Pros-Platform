export const dynamic = 'force-dynamic'

import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'

export async function POST(_request: Request, props: { params: Promise<{ postId: string }> }) {
  const params = await props.params;
  const profile = await resolveCurrentUser(await createClient())
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // post_bookmarks.user_id FKs public.users(id).
  const userId = profile.id

  // Check if already bookmarked
  const { data: existing } = await adminClient
    .from('post_bookmarks')
    .select('post_id')
    .eq('post_id', params.postId)
    .eq('user_id', userId)
    .single()

  if (existing) {
    await adminClient
      .from('post_bookmarks')
      .delete()
      .eq('post_id', params.postId)
      .eq('user_id', userId)

    return NextResponse.json({ bookmarked: false })
  } else {
    const { error } = await adminClient
      .from('post_bookmarks')
      .insert({ post_id: params.postId, user_id: userId } as never)

    if (error) return NextResponse.json({ error: 'Bookmark failed' }, { status: 500 })

    return NextResponse.json({ bookmarked: true })
  }
}
