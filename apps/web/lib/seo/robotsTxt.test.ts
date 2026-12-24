import { describe, expect, it } from 'vitest'
import { GET } from '@/app/robots.txt/route'

describe('robots.txt', () => {
  it('includes an explicit User-Agent: Claude-SearchBot block', async () => {
    const body = await GET().text()
    expect(body).toContain('User-Agent: Claude-SearchBot')

    const groups = body.split('\n\n').filter((block) => block.startsWith('User-Agent:'))
    const claudeSearch = groups.find((block) => block.startsWith('User-Agent: Claude-SearchBot\n'))
    expect(claudeSearch).toBeDefined()
    expect(claudeSearch).toContain('Allow: /')
    expect(claudeSearch).toContain('Content-Signal: search=yes, ai-input=yes, ai-train=no')
  })
})
