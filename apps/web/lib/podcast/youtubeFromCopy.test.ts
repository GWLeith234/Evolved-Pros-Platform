import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/admin', () => ({ adminClient: {} }))

import { extractYouTubeIdFromText, parseYouTubeId } from './public'
import { plainTextFromHtml } from '@/lib/security/html'

describe('podcast YouTube id resolution', () => {
  it('parses a bare id, a watch URL, and a youtu.be URL', () => {
    expect(parseYouTubeId('1sDFDhRfm38')).toBe('1sDFDhRfm38')
    expect(parseYouTubeId('https://youtu.be/1sDFDhRfm38')).toBe('1sDFDhRfm38')
    expect(parseYouTubeId('https://www.youtube.com/watch?v=1sDFDhRfm38')).toBe('1sDFDhRfm38')
  })

  it('does not treat an empty youtube_id as a hit', () => {
    expect(parseYouTubeId('')).toBeNull()
    expect(parseYouTubeId('   ')).toBeNull()
  })

  it('extracts a YouTube id from RSS HTML description copy', () => {
    const html =
      '<p>Watch the video version on the Evolved Pros YouTube channel: https://youtu.be/1sDFDhRfm38</p>'
    expect(extractYouTubeIdFromText(html)).toBe('1sDFDhRfm38')
    expect(plainTextFromHtml(html)).not.toMatch(/<p>/)
    expect(plainTextFromHtml(html)).toContain('https://youtu.be/1sDFDhRfm38')
  })
})
