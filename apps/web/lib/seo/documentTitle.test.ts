import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { HOME_TITLE } from '@/lib/home/conversion'
import {
  MEDIA_HUB_DOCUMENT_TITLE,
  mediaStoryTitle,
} from '@/lib/media/brand'
import type { MediaStoryRecord } from '@/lib/media/storyRecord'
import { mediaStorySocialMetadata } from '@/lib/media/storyMeta'
import { publicPageMetadata } from '@/lib/seo/canonical'
import {
  DOCUMENT_TITLE_LIMIT,
  DOCUMENT_TITLE_SUFFIX,
  acceptedShortTitle,
  fitDocumentTitle,
  resolveDocumentTitle,
  truncateDocumentTitle,
} from './documentTitle'
import { SHORT_DOCUMENT_TITLES } from './shortDocumentTitles'

const PODCAST_SUFFIX = ' | The Evolved Pros Podcast'
const MEDIA_SUFFIX = ' | Evolved Pros Media'

type CrawlRow = {
  url: string
  title: string
  title_len: string
  h1_first: string
}

function loadCrawl(): CrawlRow[] {
  const here = dirname(fileURLToPath(import.meta.url))
  const csv = readFileSync(
    resolve(here, './fixtures/sitemap-crawl-2026-10-13.csv'),
    'utf8',
  )
  const parsed = Papa.parse<CrawlRow>(csv, { header: true, skipEmptyLines: true })
  if (parsed.errors.length > 0) {
    throw new Error(parsed.errors.map(error => error.message).join('; '))
  }
  return parsed.data
}

function pathname(url: string): string {
  const path = new URL(url).pathname.replace(/\/$/, '')
  return path === '' ? '/' : path
}

function isMediaStory(path: string): boolean {
  const parts = path.split('/').filter(Boolean)
  return parts[0] === 'media' && parts.length === 3
}

/**
 * Inputs the live pages pass into the title helper, recovered from the
 * 2026-10-13 crawl. Episode and article H1s are the stored headlines.
 * A crawled title that is exactly headline + the old suffix is the legacy
 * template (seo_title or the previous formatter). A crawled title that
 * differs from the H1 is the stored seo_title.
 */
function contentSlug(path: string): string | null {
  if (path.startsWith('/podcast/')) return path.slice('/podcast/'.length)
  if (!isMediaStory(path)) return null
  return path.split('/').filter(Boolean)[2] ?? null
}

/** Headline and seo_title the live page passes in, plus the content slug. */
function storyInput(row: CrawlRow): { headline: string; seoTitle?: string; slug: string } | null {
  const path = pathname(row.url)
  const slug = contentSlug(path)
  if (!slug) return null
  if (path.startsWith('/podcast/')) {
    const headline = row.title.endsWith(PODCAST_SUFFIX)
      ? row.title.slice(0, -PODCAST_SUFFIX.length)
      : row.h1_first
    return { headline, slug }
  }
  if (row.title.endsWith(MEDIA_SUFFIX)) {
    return { headline: row.title.slice(0, -MEDIA_SUFFIX.length), seoTitle: row.title, slug }
  }
  if (row.h1_first && row.h1_first !== row.title) {
    return { headline: row.h1_first, seoTitle: row.title, slug }
  }
  return { headline: row.h1_first || row.title, seoTitle: row.title, slug }
}

function computedTitle(row: CrawlRow): string {
  const path = pathname(row.url)
  if (path === '/') return HOME_TITLE
  if (path === '/media') return MEDIA_HUB_DOCUMENT_TITLE
  const input = storyInput(row)
  if (input) return fitDocumentTitle(input.headline, input.seoTitle, input.slug)
  return row.title
}

describe('fitDocumentTitle', () => {
  it('keeps a short brand suffix when the headline fits', () => {
    expect(fitDocumentTitle('Leading a Digital Evolution at Salem Media')).toBe(
      `Leading a Digital Evolution at Salem Media${DOCUMENT_TITLE_SUFFIX}`,
    )
    expect(mediaStoryTitle('Close the Gap')).toBe(`Close the Gap${DOCUMENT_TITLE_SUFFIX}`)
  })

  it('drops the suffix when the headline alone already fills the limit', () => {
    const headline = 'CTV for Multilocation Brands: Measure Lift Before You Scale'
    expect(headline.length).toBeLessThanOrEqual(DOCUMENT_TITLE_LIMIT)
    expect(fitDocumentTitle(headline)).toBe(headline)
    expect(`${headline}${DOCUMENT_TITLE_SUFFIX}`.length).toBeGreaterThan(DOCUMENT_TITLE_LIMIT)
  })

  it('uses a distinct seo title only when the headline itself exceeds 60', () => {
    const headline = 'A'.repeat(70)
    expect(fitDocumentTitle(headline, 'Desk note on the quota')).toBe('Desk note on the quota')
  })

  it('ignores a legacy suffixed seo title and a mid-word chop of the headline', () => {
    const headline = 'Put AI Tokens on the Materials Line Before You Rewrite the MSA'
    const chop = 'Put AI Tokens on the Materials Line Before You Rewrite the M'
    expect(chop.length).toBe(DOCUMENT_TITLE_LIMIT)
    expect(headline.startsWith(chop)).toBe(true)
    const cut = resolveDocumentTitle(headline, `${headline}${MEDIA_SUFFIX}`)
    expect(cut.truncated).toBe(true)
    expect(cut.title).toBe('Put AI Tokens on the Materials Line Before You Rewrite')
    expect(fitDocumentTitle(headline, chop)).toBe(cut.title)
  })

  it('finishes the quota and burnout document titles instead of cutting mid-phrase', () => {
    const quotaHeadline =
      "Sales Quota: What It Is, How It's Set, and What to Do When It's Unrealistic"
    const burnoutHeadline =
      'Sales Burnout: Signs, Causes, and How to Recover Without Quitting Sales'
    const quotaCut = "Sales Quota: What It Is, How It's Set, and What to Do When"
    const burnoutCut = 'Sales Burnout: Signs, Causes, and How to Recover Without'
    const quotaTitle = "Sales Quota: What It Is, How It's Set, When Unrealistic"
    const burnoutTitle = 'Sales Burnout: Signs, Causes, and How to Recover'

    expect(truncateDocumentTitle(quotaHeadline)).toBe(quotaCut)
    expect(truncateDocumentTitle(burnoutHeadline)).toBe(burnoutCut)
    expect(quotaCut.length).toBe(58)
    expect(burnoutCut.length).toBe(56)

    const quota = resolveDocumentTitle(
      quotaHeadline,
      quotaCut,
      'sales-quota-unrealistic-what-to-do',
    )
    const burnout = resolveDocumentTitle(
      burnoutHeadline,
      burnoutCut,
      'sales-burnout-recover-without-quitting',
    )
    expect(quota.truncated).toBe(false)
    expect(burnout.truncated).toBe(false)
    expect(quota.title).toBe(quotaTitle)
    expect(burnout.title).toBe(burnoutTitle)
    expect(quota.title.length).toBe(55)
    expect(burnout.title.length).toBe(48)
    expect(quota.title).not.toMatch(/\b(When|Without|And|To|Of|For|With|How|What|Why)$/)
    expect(burnout.title).not.toMatch(/\b(When|Without|And|To|Of|For|With|How|What|Why)$/)
  })

  it('uses a hand-written short title instead of cutting a known slug', () => {
    const headline = 'Put AI Tokens on the Materials Line Before You Rewrite the MSA'
    const resolved = resolveDocumentTitle(headline, headline.slice(0, 60), 'ai-tokens-materials-line')
    expect(resolved.truncated).toBe(false)
    expect(resolved.title).toBe('Put AI Tokens on the Materials Line Before the MSA')
    expect(resolved.title.endsWith('.')).toBe(false)
  })

  it('rewrites the Lush document title without cutting the stored headline', () => {
    const headline = 'Lush quit paid social five years ago and kept growing. Count what you own.'
    const title = 'Lush Quit Social Media and Kept Growing: Owned Audience Play'
    const wordCut = truncateDocumentTitle(headline)
    expect(headline.length).toBeGreaterThan(DOCUMENT_TITLE_LIMIT)
    expect(title.length).toBe(60)
    expect(`${title}${DOCUMENT_TITLE_SUFFIX}`.length).toBe(75)
    expect(`${title}${DOCUMENT_TITLE_SUFFIX}`.length).toBeGreaterThan(DOCUMENT_TITLE_LIMIT)
    expect(wordCut).toBe('Lush quit paid social five years ago and kept growing.')
    expect(wordCut).not.toBe(title)

    const resolved = resolveDocumentTitle(headline, wordCut, 'lush-owned-audience-no-paid-social')
    expect(resolved.truncated).toBe(false)
    expect(resolved.title).toBe(title)
    expect(resolved.title).not.toBe(headline)
    expect(resolved.title).not.toBe(wordCut)
    expect(resolved.title).not.toContain('| Evolved Pros')
    expect(fitDocumentTitle(headline, null, 'lush-owned-audience-no-paid-social')).toBe(title)
    expect(mediaStoryTitle(headline, null, 'lush-owned-audience-no-paid-social')).toBe(title)
    expect(mediaStoryTitle(headline, wordCut, 'lush-owned-audience-no-paid-social')).toBe(title)
  })

  it('rewrites the AI Overviews document title instead of cutting the headline', () => {
    const headline =
      "AI Overviews now sit on 80% of Google searches. In one 100-site study, ChatGPT sent under 1% of Google's traffic. Plan for both."
    const title = 'AI Overviews on 80% of Searches: Plan for Google + ChatGPT'
    const wordCut = truncateDocumentTitle(headline)
    expect(headline.length).toBe(128)
    expect(title.length).toBe(58)
    expect(`${title}${DOCUMENT_TITLE_SUFFIX}`.length).toBeGreaterThan(DOCUMENT_TITLE_LIMIT)
    expect(wordCut).toBe('AI Overviews now sit on 80% of Google searches. In one')
    expect(wordCut).not.toMatch(/[.!?]$/)
    const resolved = resolveDocumentTitle(
      headline,
      wordCut,
      'ai-overviews-80-percent-chatgpt-traffic-plan',
    )
    expect(resolved.truncated).toBe(false)
    expect(resolved.title).toBe(title)
    expect(resolved.title).not.toBe(headline)
    expect(resolved.title).not.toBe(wordCut)
    expect(fitDocumentTitle(headline, null, 'ai-overviews-80-percent-chatgpt-traffic-plan')).toBe(title)
    expect(mediaStoryTitle(headline, null, 'ai-overviews-80-percent-chatgpt-traffic-plan')).toBe(title)
  })

  it('rewrites the Google Ads review summaries title instead of cutting the headline', () => {
    const headline =
      'Google is writing AI review summaries into your Search ads. Who on your team signs off on what they say?'
    const title = "Google Ads Review Summaries: AI Text You Can't Edit"
    const liveCut = 'Google is writing AI review summaries into your Search ads.'
    const wordCut = truncateDocumentTitle(headline)
    expect(headline.length).toBe(104)
    expect(title.length).toBe(51)
    expect(`${title}${DOCUMENT_TITLE_SUFFIX}`.length).toBe(66)
    expect(`${title}${DOCUMENT_TITLE_SUFFIX}`.length).toBeGreaterThan(DOCUMENT_TITLE_LIMIT)
    expect(wordCut).toBe(liveCut)
    expect(wordCut).not.toBe(title)

    const resolved = resolveDocumentTitle(
      headline,
      liveCut,
      'google-ads-ai-review-summaries-owner',
    )
    expect(resolved.truncated).toBe(false)
    expect(resolved.title).toBe(title)
    expect(resolved.title).not.toBe(headline)
    expect(resolved.title).not.toBe(liveCut)
    expect(fitDocumentTitle(headline, null, 'google-ads-ai-review-summaries-owner')).toBe(title)
    expect(mediaStoryTitle(headline, null, 'google-ads-ai-review-summaries-owner')).toBe(title)
    expect(mediaStoryTitle(headline, liveCut, 'google-ads-ai-review-summaries-owner')).toBe(title)
  })

  it('rewrites the AI agents document title while the stored headline still fits', () => {
    const headline = "What AI Agents Actually Automate (and What They Don't)"
    const title = 'Google Business Home AI Agent: What It Automates & What Not'
    const fallback = 'Google Business Home AI: What Agents Really Automate'
    expect(headline.length).toBe(54)
    expect(headline.length).toBeLessThanOrEqual(DOCUMENT_TITLE_LIMIT)
    expect(title.length).toBe(59)
    expect(`${title}${DOCUMENT_TITLE_SUFFIX}`.length).toBeGreaterThan(DOCUMENT_TITLE_LIMIT)
    expect(fitDocumentTitle(headline)).toBe(headline)
    const resolved = resolveDocumentTitle(headline, headline, 'what-ai-agents-actually-automate')
    expect(resolved.truncated).toBe(false)
    expect(resolved.title).toBe(title)
    expect(resolved.title).not.toBe(headline)
    expect(resolved.title).not.toBe(fallback)
    expect(fitDocumentTitle(headline, null, 'what-ai-agents-actually-automate')).toBe(title)
    expect(mediaStoryTitle(headline, headline, 'what-ai-agents-actually-automate')).toBe(title)
  })

  it('adds the brand suffix to a short title only when the pair fits', () => {
    const juan = 'Juan Fernandez: From Managed to Modern'
    expect(juan.length).toBe(38)
    expect(`${juan}${DOCUMENT_TITLE_SUFFIX}`.length).toBe(53)
    expect(fitDocumentTitle(
      'From Managed to Modern: Evolving the MSP Channel with Juan Fernandez',
      null,
      'evolved-pros-podcast-ep-010-juan-fernandez',
    )).toBe(`${juan}${DOCUMENT_TITLE_SUFFIX}`)
    const pilot = 'Evolved Pros Podcast Pilot Episode with George Leith'
    const pilotHeadline = 'Evolved Pros Pilot Episode'
    expect(pilot.length).toBe(52)
    expect(`${pilot}${DOCUMENT_TITLE_SUFFIX}`.length).toBeGreaterThan(DOCUMENT_TITLE_LIMIT)
    expect(fitDocumentTitle(pilotHeadline)).toBe(`${pilotHeadline}${DOCUMENT_TITLE_SUFFIX}`)
    expect(fitDocumentTitle(pilotHeadline, null, 'evolved-pros-pilot-episode')).toBe(pilot)
    expect(fitDocumentTitle(
      'Seeing Around Corners: Product Vision and Where the World Goes Next with Gib Olander',
      null,
      'seeing-around-corners-gib-olander',
    )).toBe('Seeing Around Corners: Product Vision with Gib Olander')
  })

  it('ignores a hand-written title that is over 60 characters', () => {
    expect(acceptedShortTitle('A'.repeat(DOCUMENT_TITLE_LIMIT + 1))).toBeNull()
    expect(acceptedShortTitle('A'.repeat(DOCUMENT_TITLE_LIMIT))).toBe('A'.repeat(DOCUMENT_TITLE_LIMIT))
  })

  it('cuts on a word boundary and drops a dangling tail word', () => {
    expect(truncateDocumentTitle(
      'Betting on Yourself: Resilience and Reinvention with Heather Monahan',
    )).toBe('Betting on Yourself: Resilience and Reinvention')
    expect(truncateDocumentTitle(
      'The 72-Hour Water Fast: Five Benefits Worth Understanding (and the Fine Print)',
    )).toBe('The 72-Hour Water Fast: Five Benefits Worth Understanding')
  })

  it('finishes seven mid-sentence media titles without adding the brand suffix', () => {
    for (const article of MID_SENTENCE_MEDIA_TITLES) {
      expect(article.title.length, article.slug).toBe(article.chars)
      expect(article.title.length, article.slug).toBeLessThanOrEqual(DOCUMENT_TITLE_LIMIT)
      expect(`${article.title}${DOCUMENT_TITLE_SUFFIX}`.length, article.slug).toBeGreaterThan(
        DOCUMENT_TITLE_LIMIT,
      )
      expect(truncateDocumentTitle(article.headline), article.slug).toBe(article.liveCut)
      expect(article.liveCut, article.slug).not.toBe(article.title)
      expect(article.headline.startsWith(article.liveCut), article.slug).toBe(true)

      const fromStoredCut = resolveDocumentTitle(article.headline, article.liveCut, article.slug)
      const fromEmptySeo = resolveDocumentTitle(article.headline, null, article.slug)
      expect(fromStoredCut, article.slug).toEqual({ title: article.title, truncated: false })
      expect(fromEmptySeo, article.slug).toEqual({ title: article.title, truncated: false })
      expect(fitDocumentTitle(article.headline, article.liveCut, article.slug), article.slug).toBe(
        article.title,
      )
      expect(mediaStoryTitle(article.headline, null, article.slug), article.slug).toBe(article.title)
      expect(mediaStoryTitle(article.headline, null, article.slug), article.slug).not.toBe(
        article.headline,
      )
    }
  })

  it('writes those seven titles to title, og:title, and twitter:title', () => {
    for (const [index, article] of MID_SENTENCE_MEDIA_TITLES.entries()) {
      const story = midSentenceStory(article, index)
      expect(story.title, article.slug).toBe(article.headline)
      const social = mediaStorySocialMetadata(story)
      expect(social.title, article.slug).toBe(article.title)
      expect(social.openGraph?.title, article.slug).toBe(article.title)
      expect((social.twitter as { title?: string }).title, article.slug).toBe(article.title)

      const path = `/media/${article.pillar}/${article.slug}`
      const meta = publicPageMetadata(path, social)
      expect(meta.title, path).toBe(article.title)
      expect(meta.openGraph?.title, path).toBe(article.title)
      expect((meta.twitter as { title?: string }).title, path).toBe(article.title)
      expect(meta.alternates?.canonical, path).toBe(`https://www.evolvedpros.com${path}`)
      expect(meta.openGraph?.url, path).toBe(`https://www.evolvedpros.com${path}`)
    }
  })
})

/**
 * Live H1s whose document title was the 60-character word-boundary cut.
 * Titles are complete thoughts. "Toward" replaces a trailing "For" on the
 * platform-agent title because a short title may not end on that word.
 */
const MID_SENTENCE_MEDIA_TITLES: ReadonlyArray<{
  slug: string
  pillar: 'strategy' | 'execution'
  headline: string
  liveCut: string
  title: string
  chars: number
}> = [
  {
    slug: 'whose-goal-platform-ai-agent',
    pillar: 'strategy',
    headline: "The platform's AI agent will run your budget. Ask whose goal it is working for.",
    liveCut: "The platform's AI agent will run your budget. Ask",
    title: 'Platform AI Agents: Ask Whose Goal They Work Toward',
    chars: 51,
  },
  {
    slug: 'ai-max-one-click-experiment-win-condition',
    pillar: 'execution',
    headline: 'Google will offer you a one-click AI Max test. Write the win condition before you click.',
    liveCut: 'Google will offer you a one-click AI Max test. Write',
    title: 'AI Max One-Click Test: Set the Win Condition First',
    chars: 50,
  },
  {
    slug: 'agency-ai-billing-sell-judgment',
    pillar: 'strategy',
    headline:
      'Agencies are rebuilding how they bill for AI. Make sure your AI product is more than a token bill with your logo on it.',
    liveCut: 'Agencies are rebuilding how they bill for AI. Make sure',
    title: 'Agency AI Billing: Sell the Judgment, Not the Tokens',
    chars: 52,
  },
  {
    slug: 'october-24-ranking-drop-rank-tracker-bad-data',
    pillar: 'strategy',
    headline: 'Rankings swung on October 24. Before you call the client, check whether the tracker got bad data.',
    liveCut: 'Rankings swung on October 24. Before you call the client',
    title: 'Oct 24 Ranking Swing: Check Your Rank Tracker First',
    chars: 51,
  },
  {
    slug: 'google-business-profile-performance-report-test-baselines',
    pillar: 'strategy',
    headline: 'Google is testing a rebuilt Business Profile report. Save your baselines before the numbers move.',
    liveCut: 'Google is testing a rebuilt Business Profile report. Save',
    title: 'New Google Business Profile Report: Save Baselines Now',
    chars: 54,
  },
  {
    slug: 'ai-readable-pages-author-date',
    pillar: 'strategy',
    headline: 'AI agents read your website differently. Show who wrote it and when it changed.',
    liveCut: 'AI agents read your website differently. Show who wrote it',
    title: 'AI Agents Read Your Site: Show Author and Updated Date',
    chars: 54,
  },
  {
    slug: 'prove-last-slice-google-search-spend',
    pillar: 'strategy',
    headline: 'Your client is about to question 10% to 20% of their Google budget. Prove it first.',
    liveCut: 'Your client is about to question 10% to 20% of their Google',
    title: "Prove the Last 10-20% of Your Client's Google Spend",
    chars: 51,
  },
]

function midSentenceStory(
  article: (typeof MID_SENTENCE_MEDIA_TITLES)[number],
  index: number,
): MediaStoryRecord {
  return {
    id: `11111111-1111-4111-8111-11111111111${index}`,
    title: article.headline,
    slug: article.slug,
    excerpt: 'Stored dek. This test does not rewrite descriptions.',
    body: 'A later paragraph that must not become the document title.',
    pillar: article.pillar,
    story_type: 'article',
    source_url: null,
    source_name: null,
    featured_image_url: null,
    author: 'George Leith',
    seo_title: article.liveCut,
    seo_description: 'Stored dek. This test does not rewrite descriptions.',
    tags: [],
    is_published: true,
    published_at: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-01T00:00:00.000Z',
    created_at: '2026-11-01T00:00:00.000Z',
  }
}

describe('sitemap document titles', () => {
  const rows = loadCrawl()

  it('parses the 82 crawled titles at the recorded lengths', () => {
    expect(rows).toHaveLength(82)
    for (const row of rows) {
      expect(row.title.length, row.url).toBe(Number(row.title_len))
    }
  })

  it('fits every sitemap document title in 60 characters', () => {
    const computed = rows.map(row => {
      const title = computedTitle(row)
      return {
        url: row.url,
        before: row.title,
        beforeLen: row.title.length,
        after: title,
        afterLen: title.length,
      }
    })
    const overBefore = computed.filter(row => row.beforeLen > DOCUMENT_TITLE_LIMIT)
    const overAfter = computed.filter(row => row.afterLen > DOCUMENT_TITLE_LIMIT)
    expect(overBefore).toHaveLength(39)
    expect(overAfter).toEqual([])

    for (const row of computed) {
      expect(row.afterLen, row.url).toBeLessThanOrEqual(DOCUMENT_TITLE_LIMIT)
      expect(row.after.length, row.url).toBeGreaterThan(0)
    }
  })

  it('fails when a sitemap title would need a word-boundary cut', () => {
    const cuts = rows.flatMap(row => {
      const input = storyInput(row)
      if (!input) return []
      const resolved = resolveDocumentTitle(input.headline, input.seoTitle, input.slug)
      if (!resolved.truncated) return []
      return [`${pathname(row.url)} needs a SHORT_DOCUMENT_TITLES entry for ${input.slug}`]
    })
    expect(
      cuts,
      'Add a complete short title of 60 characters or less. Word-boundary cuts fail CI.',
    ).toEqual([])
  })

  it('keeps every hand-written short title complete and within 60 characters', () => {
    const danglingTail = /\b(a|an|the|and|or|but|for|with|of|to|into|on|in)$/i
    for (const [slug, title] of Object.entries(SHORT_DOCUMENT_TITLES)) {
      expect(title.length, slug).toBeGreaterThan(0)
      expect(title.length, slug).toBeLessThanOrEqual(DOCUMENT_TITLE_LIMIT)
      expect(title, slug).toBe(title.replace(/\s+/g, ' ').trim())
      expect(title.endsWith('.'), slug).toBe(false)
      expect(title, slug).not.toMatch(danglingTail)
      expect(acceptedShortTitle(title), slug).toBe(title)
    }
  })

  it('does not retitle the October crawl, which predates these seven slugs', () => {
    const slugs = new Set(MID_SENTENCE_MEDIA_TITLES.map(article => article.slug))
    const hit = rows.flatMap(row => {
      const input = storyInput(row)
      return input && slugs.has(input.slug) ? [row.url] : []
    })
    expect(hit).toEqual([])
  })

  it('keeps the guest name in every hand-written podcast title', () => {
    for (const row of rows) {
      const path = pathname(row.url)
      if (!path.startsWith('/podcast/')) continue
      const input = storyInput(row)
      if (!input) continue
      const manual = SHORT_DOCUMENT_TITLES[input.slug]
      if (!manual) continue
      const marker = ' with '
      const at = input.headline.lastIndexOf(marker)
      if (at < 0) {
        expect(input.slug).toBe('evolved-pros-pilot-episode')
        expect(manual).toBe('Evolved Pros Podcast Pilot Episode with George Leith')
        continue
      }
      const guest = input.headline.slice(at + marker.length).replace(/\.+$/u, '')
      expect(manual, input.slug).toContain(guest)
    }
  })
})
