import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { marked } from 'marked'
import { describe, expect, it } from 'vitest'
import { sanitizeMediaHtml } from '@/lib/security/html'
import { demoteHtmlH1, stripLeadingTitle } from './storyBody'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '../../../..')
const migrationPath = resolve(repoRoot, 'supabase/migrations/113_media_gsc_internal_links.sql')

const LINKS = [
  {
    slug: 'prove-last-slice-google-search-spend',
    before: 'with money moving toward AI Max, Performance Max, YouTube and Demand Gen.',
    after:
      'with money moving toward [AI Max](/media/execution/ai-max-one-click-experiment-win-condition), Performance Max, YouTube and Demand Gen.',
    href: '/media/execution/ai-max-one-click-experiment-win-condition',
    anchor: 'AI Max',
  },
  {
    slug: 'prove-last-slice-google-search-spend',
    before: 'Digiday gives three reasons. AI Overviews answer more queries on the results page.',
    after:
      'Digiday gives three reasons. [AI Overviews](/media/strategy/geo-chatgpt-blind) answer more queries on the results page.',
    href: '/media/strategy/geo-chatgpt-blind',
    anchor: 'AI Overviews',
  },
  {
    slug: 'ai-overviews-80-percent-chatgpt-traffic-plan',
    before:
      'Search Engine Roundtable reported on Oct 26, 2026 that AI Overviews show for over 80% of Google searches',
    after:
      'Search Engine Roundtable reported on Oct 26, 2026 that [AI Overviews](/media/strategy/geo-chatgpt-blind) show for over 80% of Google searches',
    href: '/media/strategy/geo-chatgpt-blind',
    anchor: 'AI Overviews',
  },
  {
    slug: 'lush-owned-audience-no-paid-social',
    before: 'Marketing money went to the Lush app, brand collaborations, creators and in-person events.',
    after:
      'Marketing money went to the Lush app, brand collaborations, [creators](/media/strategy/ai-platforms-need-creators) and in-person events.',
    href: '/media/strategy/ai-platforms-need-creators',
    anchor: 'creators',
  },
  {
    slug: 'what-ai-agents-actually-automate',
    before: 'connects Business Profile, Google Ads, Merchant Center and YouTube.',
    after:
      'connects Business Profile, [Google Ads](/media/strategy/prove-last-slice-google-search-spend), Merchant Center and YouTube.',
    href: '/media/strategy/prove-last-slice-google-search-spend',
    anchor: 'Google Ads',
  },
  {
    slug: 'ai-tokens-materials-line',
    before: "subscriptions for tools like Claude, ChatGPT, and Google's AI suite",
    after:
      "subscriptions for tools like Claude, [ChatGPT](/media/strategy/geo-chatgpt-blind), and Google's AI suite",
    href: '/media/strategy/geo-chatgpt-blind',
    anchor: 'ChatGPT',
  },
] as const

async function renderBody(markdown: string, title: string): Promise<string> {
  const body = stripLeadingTitle(markdown, title)
  return demoteHtmlH1(sanitizeMediaHtml(await marked.parse(body)))
}

describe('GSC internal-linking pass', () => {
  const sql = readFileSync(migrationPath, 'utf8')

  it('persists exactly the six approved body replacements and no title or meta edits', () => {
    expect(sql).toContain('Apply manually only after George')
    expect(sql).not.toMatch(/\bseo_title\b/)
    expect(sql).not.toMatch(/\bseo_description\b/)
    expect(sql).not.toMatch(/\bexcerpt\b/)
    expect((sql.match(/^UPDATE public\.media_stories$/gm) ?? []).length).toBe(6)

    for (const link of LINKS) {
      expect(sql).toContain(link.slug)
      expect(sql).toContain(link.before)
      expect(sql).toContain(link.after)
      expect(link.after).toContain(`[${link.anchor}](${link.href})`)
      expect(link.before).not.toContain('[')
    }
  })

  it('renders each approved markdown link as a clickable article <a>', async () => {
    for (const link of LINKS) {
      const html = await renderBody(`Intro hook stays plain.\n\n${link.after}\n`, 'Unused title')
      expect(html).toContain(`<a href="${link.href}" rel="noopener noreferrer">${link.anchor}</a>`)
      expect(html).toContain('<p>Intro hook stays plain.</p>')
    }
  })

  it('leaves heading text, Short answer, and parenthetical citations unlinked', async () => {
    const markdown = [
      '# AI Overviews stay in the title',
      '',
      '**Short answer:** AI Overviews appear on over 80% of Google searches. (Search Engine Roundtable, Oct 26, 2026)',
      '',
      '## How often do AI Overviews show up now?',
      '',
      'Search Engine Roundtable reported on Oct 26, 2026 that [AI Overviews](/media/strategy/geo-chatgpt-blind) show for over 80% of Google searches, up from 50%. (Ahrefs, Oct 2, 2026)',
    ].join('\n')

    const html = await renderBody(markdown, 'AI Overviews stay in the title')
    expect(html).toContain('<h2>How often do AI Overviews show up now?</h2>')
    expect(html).not.toMatch(/<h[1-6][^>]*>[^<]*<a /)
    expect(html).toContain(
      '<strong>Short answer:</strong> AI Overviews appear on over 80% of Google searches. (Search Engine Roundtable, Oct 26, 2026)',
    )
    expect(html).toContain(
      '<a href="/media/strategy/geo-chatgpt-blind" rel="noopener noreferrer">AI Overviews</a>',
    )
    expect(html).toContain('(Ahrefs, Oct 2, 2026)')
    expect(html).not.toContain('<a href="/media/strategy/geo-chatgpt-blind" rel="noopener noreferrer">Ahrefs')
  })
})
