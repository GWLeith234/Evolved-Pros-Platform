/**
 * Public JSON-LD builders. Podcast routes keep their inline schemas.
 * Article pages build Article via articleJsonLd and keep BreadcrumbList
 * inline in MediaStoryDocument. Home ships WebSite + Organization;
 * /pricing ships the membership Service / Offer catalog plus a FAQPage
 * built from PRICING_FAQ; /live ships a WebPage plus a keynote/speaking
 * Service with no price; /fit ships one
 * VIP Product / Offer. Media listing pages use mediaCollectionJsonLd.ts
 * (CollectionPage). /about ships AboutPage + BreadcrumbList. /contact
 * ships ContactPage + BreadcrumbList. Both join the homepage publisher
 * by ORGANIZATION_ID.
 *
 * Brand lock: Evolved Pros. Never Evolved Media.
 *
 * homeOrganizationJsonLd() stays without @id. Pricing, live, fit, and
 * media collection publishers keep that shape. sameAs and the founder
 * Person node stay on the homepage Organization. /about keeps its own
 * founder bio. /contact keeps siteOrganizationJsonLd() with no sameAs
 * or logo.
 *
 * articleJsonLd reuses that Organization @id and the homepage logo.
 * An author named George Leith reuses the homepage founder Person
 * (@id and url). Any other byline is a name-only Person.
 */

import {
  ABOUT_DESCRIPTION,
  ABOUT_GEORGE,
  ABOUT_GEORGE_NAME,
  ABOUT_HERO_KICKER,
  ABOUT_PATH,
  ABOUT_ROLE,
  ABOUT_TITLE,
  ABOUT_WHAT,
} from '@/lib/about/copy'
import { FIT_PAGE_DESCRIPTION, FIT_PAGE_TITLE, FIT_VIP_MONTHLY } from '@/lib/fit/copy'
import { HOME_SUB } from '@/lib/home/conversion'
import { PUBLIC_FOOTER_LINKS } from '@/lib/layout/publicFooter'
import { TIERS, TIER_DISPLAY_NAMES } from '@/lib/pricing'
import { CANONICAL_ORIGIN, DEFAULT_OG_IMAGE, SITE_NAME, canonicalUrl } from '@/lib/seo/canonical'

/** Stable @id shared by the homepage, /about, and /contact Organization nodes. */
export const ORGANIZATION_ID = `${CANONICAL_ORIGIN}/#organization`

/** George Leith, defined on /about. */
export const GEORGE_LEITH_ID = `${canonicalUrl(ABOUT_PATH)}#george-leith`

/**
 * Official Evolved Pros profiles for the homepage Organization.sameAs.
 *
 * Apple Podcasts and Spotify match LISTEN_ON_LINKS in lib/layout/publicFooter.ts.
 * YouTube is the channel. The footer listen link is that channel's /podcasts
 * tab and is not a second profile. No X or LinkedIn company URL is hard-coded.
 */
const ORGANIZATION_SAME_AS = [
  'https://www.youtube.com/@evolvedpros',
  'https://open.spotify.com/show/1KZoT8k38tBfq242pKUdg9',
  'https://podcasts.apple.com/us/podcast/evolved-pros-podcast/id1895786556',
] as const

/** Pixel size of apps/web/public/logo_horizontal_navy.png (DEFAULT_OG_IMAGE). */
const ORGANIZATION_LOGO_WIDTH = 800
const ORGANIZATION_LOGO_HEIGHT = 160

export function homeOrganizationJsonLd() {
  return {
    '@type': 'Organization',
    name: SITE_NAME,
    url: CANONICAL_ORIGIN,
  }
}

/**
 * Organization identity with a stable @id. /contact uses this as-is.
 * /about adds description and its founder bio on the same @id.
 * The homepage publisher starts here and adds sameAs, logo, and founder.
 */
export function siteOrganizationJsonLd() {
  const org = homeOrganizationJsonLd()
  return {
    '@type': org['@type'],
    '@id': ORGANIZATION_ID,
    name: org.name,
    url: org.url,
  }
}

/**
 * Navy wordmark already served at /logo_horizontal_navy.png.
 * Absolute www URL. Light-background lockup (Google reads logos on white).
 */
function organizationLogoJsonLd() {
  return {
    '@type': 'ImageObject' as const,
    url: `${CANONICAL_ORIGIN}${DEFAULT_OG_IMAGE}`,
    width: ORGANIZATION_LOGO_WIDTH,
    height: ORGANIZATION_LOGO_HEIGHT,
  }
}

/**
 * Canonical Person on georgeleith.com. A reference only: no jobTitle,
 * description, or sameAs. /about keeps its own founder bio.
 */
function founderPersonJsonLd() {
  return {
    '@type': 'Person' as const,
    '@id': 'https://georgeleith.com/#person',
    name: 'George Leith',
    url: 'https://georgeleith.com/',
  }
}

/** WebSite + Organization for `/`. Publisher @id matches /about and /contact. */
export function homeJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: CANONICAL_ORIGIN,
    description: HOME_SUB,
    publisher: {
      ...siteOrganizationJsonLd(),
      sameAs: [...ORGANIZATION_SAME_AS],
      logo: organizationLogoJsonLd(),
      founder: founderPersonJsonLd(),
    },
  }
}

/**
 * Article author. George Leith is the homepage founder Person.
 * Any other byline stays name-only so it does not inherit that @id.
 */
export function articleAuthorJsonLd(name: string) {
  const founder = founderPersonJsonLd()
  if (name === founder.name) return founder
  return {
    '@type': 'Person' as const,
    name,
  }
}

/**
 * Article publisher. Same Organization @id and logo as the homepage.
 * sameAs and founder stay on the homepage node.
 */
export function articlePublisherJsonLd() {
  return {
    ...siteOrganizationJsonLd(),
    logo: organizationLogoJsonLd(),
  }
}

export type ArticleJsonLdInput = {
  headline: string
  description: string | null
  authorName: string
  datePublished: string | null
  dateModified: string | null
  url: string
  image: string
}

/** Article node for /media/<category>/<slug>. Breadcrumb stays on the page. */
export function articleJsonLd(input: ArticleJsonLdInput) {
  return {
    '@context': 'https://schema.org' as const,
    '@type': 'Article' as const,
    headline: input.headline,
    description: input.description,
    author: articleAuthorJsonLd(input.authorName),
    publisher: articlePublisherJsonLd(),
    datePublished: input.datePublished,
    dateModified: input.dateModified,
    url: input.url,
    image: input.image,
  }
}

const PRICING_URL = canonicalUrl('/pricing')
const LIVE_URL = canonicalUrl('/live')
const FIT_URL = canonicalUrl('/fit')

/**
 * Same sentence as the /live document description. The page CTA is
 * "Inquire about booking" and publishes no fee.
 */
export const LIVE_PAGE_DESCRIPTION =
  'High-energy keynotes, workshops, and mastermind formats. Upcoming and past speaking events worldwide, powered by the EVOLVED Architecture™.'

function membershipOffer(name: string, price: string, billingDuration: 'P1M' | 'P1Y') {
  return {
    '@type': 'Offer',
    name,
    url: PRICING_URL,
    price,
    priceCurrency: 'USD',
    availability: 'https://schema.org/InStock',
    priceSpecification: {
      '@type': 'UnitPriceSpecification',
      price,
      priceCurrency: 'USD',
      billingDuration,
    },
  }
}

function membershipService(
  name: string,
  description: string,
  offers: ReturnType<typeof membershipOffer> | ReturnType<typeof membershipOffer>[],
) {
  return {
    '@type': 'Service',
    serviceType: 'Membership',
    name,
    description,
    provider: homeOrganizationJsonLd(),
    url: PRICING_URL,
    offers,
  }
}

/**
 * WebPage + Service / Offer catalog for `/pricing`.
 *
 * Amounts come from the TIERS constants, so this cannot drift from the page:
 * Community Free / $0, VIP $99 /month, The Evolved Pros 99 $849 /month.
 *
 * SPRINT K — annual Offers are emitted ONLY when a tier actually has an annual
 * price. Annual is undecided, so today none are. This block used to publish
 * $490 and $2,490 as structured data, which is how dead prices end up in a
 * search result long after the page stops showing them. Keynotes stay off the
 * Offer list: the page says Inquire for fee and we do not invent a price.
 */
/** An annual Offer, or nothing at all when the tier has no annual price. */
function annualOffers(name: string, annual: number | null) {
  return typeof annual === 'number' && annual > 0
    ? [membershipOffer(`${name} annual`, String(annual), 'P1Y')]
    : []
}

/**
 * Document description and WebPage JSON-LD for /pricing.
 * Uses the tier names already on the cards, including The Evolved Pros 99.
 */
export const PRICING_PAGE_DESCRIPTION =
  'Community, VIP, The Evolved Pros 99, and Keynote tiers for high performers.'

export function pricingJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `${SITE_NAME} Pricing`,
    url: PRICING_URL,
    description: PRICING_PAGE_DESCRIPTION,
    publisher: homeOrganizationJsonLd(),
    mainEntity: {
      '@type': 'ItemList',
      name: `${SITE_NAME} membership offers`,
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          item: membershipService('Community', '$0 USD', [
            membershipOffer('Community', String(TIERS.community.monthly), 'P1M'),
          ]),
        },
        {
          '@type': 'ListItem',
          position: 2,
          item: membershipService('VIP', `$${TIERS.vip.monthly} USD/mo`, [
            membershipOffer('VIP', String(TIERS.vip.monthly), 'P1M'),
            ...annualOffers('VIP', TIERS.vip.annual),
          ]),
        },
        {
          '@type': 'ListItem',
          position: 3,
          item: membershipService(
            TIER_DISPLAY_NAMES.professional,
            `$${TIERS.professional.monthly} USD/mo`,
            [
              membershipOffer(
                TIER_DISPLAY_NAMES.professional,
                String(TIERS.professional.monthly),
                'P1M',
              ),
              ...annualOffers(TIER_DISPLAY_NAMES.professional, TIERS.professional.annual),
            ],
          ),
        },
      ],
    },
  }
}

/**
 * Visible /pricing FAQ. The page and pricingFaqJsonLd() both read this
 * list so the on-page answers and the FAQPage JSON-LD cannot drift.
 * Q5 stays plain text here; the page wraps /live and /contact as links.
 */
export const PRICING_FAQ = [
  {
    question: 'What is included in the free Community tier?',
    answer:
      '$0 USD access to the Evolved Pros community, Media desk, and daily operating principles. The Academy curriculum and coaching tiers are what you upgrade for.',
  },
  {
    question: 'What is the difference between VIP ($99 USD/mo) and The Evolved Pros 99 ($849 USD/mo)?',
    answer:
      'VIP unlocks the Evolved Pros Academy curriculum and structured member accountability; The Evolved Pros 99 adds direct high-level executive cohort access and live mastermind sessions.',
  },
  {
    question: 'When is Evolved Pros NOT the right fit?',
    answer:
      'Do not join if you want done-for-you lead generation, an agency to run your ads, or passive courses without weekly execution and peer accountability. Evolved Pros is built for sales pros and operators who want a daily operating system.',
  },
  {
    question: 'Can I upgrade, downgrade, or cancel my membership?',
    answer:
      'Memberships bill monthly with self-serve upgrade/cancellation from account settings; Community stays free.',
  },
  {
    question: 'How do I book George Leith for a keynote or workshop?',
    answer:
      'Keynote and workshop inquiries are handled separately through /live and /contact.',
  },
] as const

/**
 * FAQPage for `/pricing`. Question and Answer text is PRICING_FAQ verbatim.
 * publisher and about join the homepage Organization by ORGANIZATION_ID.
 */
export function pricingFaqJsonLd() {
  return {
    '@context': 'https://schema.org' as const,
    '@type': 'FAQPage' as const,
    url: PRICING_URL,
    publisher: { '@id': ORGANIZATION_ID },
    about: { '@id': ORGANIZATION_ID },
    mainEntity: PRICING_FAQ.map((item) => ({
      '@type': 'Question' as const,
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer' as const,
        text: item.answer,
      },
    })),
  }
}

/**
 * WebPage + Service for `/live`.
 *
 * Keynotes sell on this URL. The CTA is "Inquire about booking" and the
 * page publishes no fee, so this schema has no Offer, price, or priceCurrency.
 */
export function liveJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `${SITE_NAME} LIVE`,
    url: LIVE_URL,
    description: LIVE_PAGE_DESCRIPTION,
    publisher: homeOrganizationJsonLd(),
    mainEntity: {
      '@type': 'Service',
      name: `${SITE_NAME} Live keynotes and workshops`,
      url: LIVE_URL,
      brand: { '@type': 'Brand', name: SITE_NAME },
    },
  }
}

/**
 * WebPage + one Product / Offer for `/fit`.
 *
 * The page shows VIP $99 (Upgrade to VIP). The offer price is that VIP
 * monthly amount. The offer URL is /pricing, where the money lives.
 * The WebPage and Product URLs stay on /fit. No other tiers. No Keynotes.
 */
export function fitJsonLd() {
  const price = String(FIT_VIP_MONTHLY)
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: FIT_PAGE_TITLE,
    url: FIT_URL,
    description: FIT_PAGE_DESCRIPTION,
    publisher: homeOrganizationJsonLd(),
    mainEntity: {
      '@type': 'Product',
      name: FIT_PAGE_TITLE,
      description: FIT_PAGE_DESCRIPTION,
      brand: { '@type': 'Brand', name: SITE_NAME },
      url: FIT_URL,
      offers: membershipOffer('VIP', price, 'P1M'),
    },
  }
}

/**
 * JSON-LD script body. Same JSON.stringify the article, home, pricing,
 * live, and fit routes use, with `<` escaped so a title cannot close the
 * script tag (`</script>` becomes `\u003c/script>`).
 */
export function jsonLdScriptHtml(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

type BreadcrumbCrumb = {
  name: string
  path: string
}

/**
 * Home > page. Same ListItem shape media listing pages emit:
 * position, name, and item as a www canonical URL.
 */
export function breadcrumbListJsonLd(crumbs: readonly BreadcrumbCrumb[]) {
  return {
    '@context': 'https://schema.org' as const,
    '@type': 'BreadcrumbList' as const,
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem' as const,
      position: index + 1,
      name: crumb.name,
      item: canonicalUrl(crumb.path),
    })),
  }
}

function footerLinkLabel(href: string): string {
  const label = PUBLIC_FOOTER_LINKS.find(link => link.href === href)?.label
  if (!label) throw new Error(`No public footer label for ${href}`)
  return label
}

/**
 * George Leith as published on /about: name, Founder, and the bio paragraph.
 * worksFor points at ORGANIZATION_ID so the person joins that node.
 */
function georgeLeithJsonLd() {
  return {
    '@type': 'Person' as const,
    '@id': GEORGE_LEITH_ID,
    name: ABOUT_GEORGE_NAME,
    jobTitle: ABOUT_ROLE,
    description: ABOUT_GEORGE[0],
    worksFor: { '@id': ORGANIZATION_ID },
  }
}

/**
 * AboutPage whose subject is the Evolved Pros Organization, plus the
 * founder Person on that same @id. Breadcrumb is Home > About.
 */
export function aboutPageSchemas() {
  const organization = {
    ...siteOrganizationJsonLd(),
    description: ABOUT_WHAT[0],
    founder: georgeLeithJsonLd(),
  }
  const page = {
    '@context': 'https://schema.org' as const,
    '@type': 'AboutPage' as const,
    name: ABOUT_TITLE,
    description: ABOUT_DESCRIPTION,
    url: canonicalUrl(ABOUT_PATH),
    mainEntity: organization,
    about: { '@id': ORGANIZATION_ID },
  }
  const breadcrumb = breadcrumbListJsonLd([
    { name: 'Home', path: '/' },
    { name: ABOUT_HERO_KICKER, path: ABOUT_PATH },
  ])
  return [page, breadcrumb] as const
}

/**
 * ContactPage linked to the same Organization @id as the homepage publisher.
 * No inboxes, phones, or addresses: those stay in the page HTML only.
 * Breadcrumb is Home > Contact.
 */
export function contactPageSchemas() {
  const page = {
    '@context': 'https://schema.org' as const,
    '@type': 'ContactPage' as const,
    name: footerLinkLabel('/contact'),
    url: canonicalUrl('/contact'),
    mainEntity: siteOrganizationJsonLd(),
    about: { '@id': ORGANIZATION_ID },
  }
  const breadcrumb = breadcrumbListJsonLd([
    { name: 'Home', path: '/' },
    { name: footerLinkLabel('/contact'), path: '/contact' },
  ])
  return [page, breadcrumb] as const
}
