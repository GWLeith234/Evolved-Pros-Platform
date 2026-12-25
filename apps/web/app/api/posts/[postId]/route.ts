export const dynamic = 'force-dynamic'

import { createClient } from '@/lib/supabase/server'
import { adminClient } from '@/lib/supabase/admin'
import { NextResponse } from 'next/server'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'

export async function DELETE(_request: Request, props: { params: Promise<{ postId: string }> }) {
  const params = await props.params;
  // posts.author_id FKs public.users(id).
  const profile = await resolveCurrentUser(await createClient())
  if (!profile) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Fetch post to check ownership
  const { data: post } = await adminClient
    .from('posts')
    .select('author_id')
    .eq('id', params.postId)
    .single()

  if (!post) return NextResponse.json({ error: 'Post not found' }, { status: 404 })

  if (post.author_id !== profile.id && profile.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { error } = await adminClient.from('posts').delete().eq('id', params.postId)
  if (error) return NextResponse.json({ error: 'Delete failed' }, { status: 500 })

  return new NextResponse(null, { status: 204 })
}
