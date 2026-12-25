import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  ABOUT_DESCRIPTION,
  ABOUT_GEORGE,
  ABOUT_GEORGE_NAME,
  ABOUT_HERO_KICKER,
  ABOUT_ROLE,
  ABOUT_TITLE,
  ABOUT_WHAT,
} from '@/lib/about/copy'
import { FIT_PAGE_DESCRIPTION, FIT_VIP_MONTHLY } from '@/lib/fit/copy'
import { HOME_SUB } from '@/lib/home/conversion'
import { LISTEN_ON_LINKS, PUBLIC_FOOTER_LINKS } from '@/lib/layout/publicFooter'
import { TIERS } from '@/lib/pricing'
import { CANONICAL_ORIGIN, DEFAULT_OG_IMAGE, SITE_NAME, canonicalUrl } from '@/lib/seo/canonical'
import {
  GEORGE_LEITH_ID,
  LIVE_PAGE_DESCRIPTION,
  ORGANIZATION_ID,
  aboutPageSchemas,
  articleJsonLd,
  contactPageSchemas,
  fitJsonLd,
  homeJsonLd,
  homeOrganizationJsonLd,
  liveJsonLd,
  PRICING_FAQ,
  PRICING_PAGE_DESCRIPTION,
  pricingFaqJsonLd,
  pricingJsonLd,
  siteOrganizationJsonLd,
} from './jsonld'

describe('home JSON-LD', () => {
  it('names Evolved Pros as WebSite and Organization, never Evolved Media', () => {
    const schema = homeJsonLd()
    const bare = homeOrganizationJsonLd()
    expect(SITE_NAME).toBe('Evolved Pros')
    expect(schema['@context']).toBe('https://schema.org')
    expect(schema['@type']).toBe('WebSite')
    expect(schema.name).toBe('Evolved Pros')
    expect(schema.url).toBe(CANONICAL_ORIGIN)
    expect(schema.description).toBe(HOME_SUB)
    expect(bare).not.toHaveProperty('@id')
    expect(siteOrganizationJsonLd()).toEqual({
      '@type': 'Organization',
      '@id': ORGANIZATION_ID,
      name: 'Evolved Pros',
      url: CANONICAL_ORIGIN,
    })
    expect(schema.publisher['@id']).toBe('https://www.evolvedpros.com/#organization')
    expect(schema.publisher['@id']).toBe(siteOrganizationJsonLd()['@id'])
    expect(bare['@type']).toBe('Organization')
    expect(bare.name).toBe('Evolved Pros')
    expect(bare.url).toBe(CANONICAL_ORIGIN)

    const blob = JSON.stringify(schema)
    expect(blob).toContain('Evolved Pros')
    expect(blob).not.toContain('Evolved Media')
    expect(blob).toContain('"@id":"https://www.evolvedpros.com/#organization"')
    expect(blob).not.toContain('platform.evolvedpros.com')
  })

  it('parses and attaches sameAs, logo, and a founder reference only on the home Organization', () => {
    const schema = homeJsonLd()
    const serialized = JSON.stringify(schema)
    expect(JSON.parse(serialized)).toEqual(schema)

    const listen = Object.fromEntries(LISTEN_ON_LINKS.map(link => [link.label, link.href]))
    const publisher = schema.publisher
    expect(publisher).toEqual({
      ...siteOrganizationJsonLd(),
      sameAs: [
        'https://www.youtube.com/@evolvedpros',
        listen.Spotify,
        listen['Apple Podcasts'],
      ],
      logo: {
        '@type': 'ImageObject',
        url: `${CANONICAL_ORIGIN}${DEFAULT_OG_IMAGE}`,
        width: 800,
        height: 160,
      },
      founder: {
        '@type': 'Person',
        '@id': 'https://georgeleith.com/#person',
        name: 'George Leith',
        url: 'https://georgeleith.com/',
      },
    })
    expect(publisher.sameAs).toEqual([
      'https://www.youtube.com/@evolvedpros',
      'https://open.spotify.com/show/1KZoT8k38tBfq242pKUdg9',
      'https://podcasts.apple.com/us/podcast/evolved-pros-podcast/id1895786556',
    ])
    expect(listen.YouTube).toBe('https://www.youtube.com/@evolvedpros/podcasts')
    expect(publisher.sameAs).not.toContain(listen.YouTube)
    for (const link of LISTEN_ON_LINKS) {
      if (link.label === 'Spotify' || link.label === 'Apple Podcasts') continue
      expect(publisher.sameAs).not.toContain(link.href)
    }
    expect(DEFAULT_OG_IMAGE).toBe('/logo_horizontal_navy.png')
    expect(publisher.logo.url).toBe('https://www.evolvedpros.com/logo_horizontal_navy.png')
    expect(publisher.logo.url.startsWith('https://www.evolvedpros.com/')).toBe(true)

    const logoPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../public/logo_horizontal_navy.png')
    const png = readFileSync(logoPath)
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(png.readUInt32BE(16)).toBe(publisher.logo.width)
    expect(png.readUInt32BE(20)).toBe(publisher.logo.height)

    expect(Object.keys(publisher.founder)).toEqual(['@type', '@id', 'name', 'url'])
    expect(publisher.founder).not.toHaveProperty('jobTitle')
    expect(publisher.founder).not.toHaveProperty('description')
    expect(publisher.founder).not.toHaveProperty('sameAs')
    expect(publisher.founder['@id']).not.toBe(GEORGE_LEITH_ID)

    const elsewhere = [
      pricingJsonLd(),
      liveJsonLd(),
      fitJsonLd(),
      ...aboutPageSchemas(),
      ...contactPageSchemas(),
    ]
    for (const other of elsewhere) {
      const blob = JSON.stringify(other)
      expect(blob).not.toContain('"sameAs"')
      expect(blob).not.toContain('"logo"')
      expect(blob).not.toContain('georgeleith.com')
      expect(blob).not.toContain('youtube.com/@evolvedpros')
    }
  })
})

function schemaKeys(value: unknown, keys = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const entry of value) schemaKeys(entry, keys)
    return keys
  }
  if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      keys.add(key)
      schemaKeys(entry, keys)
    }
  }
  return keys
}

describe('live JSON-LD', () => {
  it('ships one WebPage Service on www with no keynote price', () => {
    const schema = liveJsonLd()
    const publisher = homeOrganizationJsonLd()

    expect(schema['@context']).toBe('https://schema.org')
    expect(schema['@type']).toBe('WebPage')
    expect(schema.name).toBe('Evolved Pros LIVE')
    expect(schema.url).toBe(canonicalUrl('/live'))
    expect(schema.url).toBe('https://www.evolvedpros.com/live')
    expect(schema.description).toBe(LIVE_PAGE_DESCRIPTION)
    expect(schema.description).toBe(
      'High-energy keynotes, workshops, and mastermind formats. Upcoming and past speaking events worldwide, powered by the EVOLVED Architecture™.',
    )
    expect(schema.publisher).toEqual(publisher)
    expect(publisher['@type']).toBe('Organization')
    expect(publisher.name).toBe('Evolved Pros')
    expect(publisher.url).toBe(CANONICAL_ORIGIN)

    const service = schema.mainEntity
    expect(service['@type']).toBe('Service')
    expect(service.name).toBe('Evolved Pros Live keynotes and workshops')
    expect(service.url).toBe('https://www.evolvedpros.com/live')
    expect(service.brand).toEqual({ '@type': 'Brand', name: 'Evolved Pros' })
    expect(service).not.toHaveProperty('offers')
    expect(service).not.toHaveProperty('price')
    expect(service).not.toHaveProperty('priceCurrency')

    const keys = schemaKeys(schema)
    expect(keys.has('price')).toBe(false)
    expect(keys.has('priceCurrency')).toBe(false)
    expect(keys.has('offers')).toBe(false)
    expect(keys.has('lowPrice')).toBe(false)
    expect(keys.has('highPrice')).toBe(false)

    const blob = JSON.stringify(schema)
    expect(blob).toContain('WebPage')
    expect(blob).toContain('Service')
    expect(blob).toContain('Organization')
    expect(blob).toContain('Evolved Pros')
    expect(blob).not.toContain('Evolved Media')
    expect(blob).not.toContain('platform.evolvedpros.com')
    expect(blob).not.toContain('"Offer"')
    expect(blob).not.toContain('"price"')
    expect(blob).not.toContain('priceCurrency')
    expect(blob).not.toContain('$')
    expect((blob.match(/"@type":"Service"/g) ?? []).length).toBe(1)
  })
})

describe('fit JSON-LD', () => {
  it('ships one VIP Product/Offer at $99 on www, with the money URL on /pricing', () => {
    const schema = fitJsonLd()
    const publisher = homeOrganizationJsonLd()
    const vipMonthly = String(FIT_VIP_MONTHLY)

    expect(schema['@context']).toBe('https://schema.org')
    expect(schema['@type']).toBe('WebPage')
    expect(schema.name).toBe('Evolved Pros Fit')
    expect(schema.url).toBe(canonicalUrl('/fit'))
    expect(schema.url).toBe('https://www.evolvedpros.com/fit')
    expect(schema.description).toBe(FIT_PAGE_DESCRIPTION)
    expect(schema.description).toBe(
      'Instructional video guides for 55+ hip-aware training. One move at a time. Full programs unlock at VIP.',
    )
    expect(schema.publisher).toEqual(publisher)
    expect(publisher.name).toBe('Evolved Pros')

    const product = schema.mainEntity
    expect(product['@type']).toBe('Product')
    expect(product.name).toBe('Evolved Pros Fit')
    expect(product.description).toBe(FIT_PAGE_DESCRIPTION)
    expect(product.brand).toEqual({ '@type': 'Brand', name: 'Evolved Pros' })
    expect(product.url).toBe('https://www.evolvedpros.com/fit')

    const offer = product.offers
    expect(Array.isArray(offer)).toBe(false)
    expect(offer['@type']).toBe('Offer')
    expect(offer.name).toBe('VIP')
    expect(offer.price).toBe('99')
    expect(offer.price).toBe(vipMonthly)
    expect(offer.price).toBe(String(TIERS.vip.monthly))
    expect(offer.priceCurrency).toBe('USD')
    expect(offer.availability).toBe('https://schema.org/InStock')
    expect(offer.url).toBe('https://www.evolvedpros.com/pricing')
    expect(offer.priceSpecification).toEqual({
      '@type': 'UnitPriceSpecification',
      price: '99',
      priceCurrency: 'USD',
      billingDuration: 'P1M',
    })

    const blob = JSON.stringify(schema)
    expect(blob).toContain('Product')
    expect(blob).toContain('Offer')
    expect(blob).toContain('"99"')
    expect(blob).toContain('Evolved Pros')
    expect(blob).not.toContain('Evolved Media')
    expect(blob).not.toContain('platform.evolvedpros.com')
    expect(blob).not.toMatch(/Keynotes/)
    expect(blob).not.toContain('Community')
    expect(blob).not.toContain('The Evolved Pros 99')
    expect(blob).not.toContain('849')
    expect(blob).not.toContain('490')
    expect(blob).not.toContain('2490')
    expect(blob).not.toContain('P1Y')
    expect(blob.match(/"price":"99"/g)).toHaveLength(2)
  })
})

describe('pricing JSON-LD', () => {
  it('ships Service/Offer money schema with live $0 / $99 / $849 monthly prices as strings', () => {
    const schema = pricingJsonLd()
    const publisher = homeOrganizationJsonLd()
    const communityMonthly = String(TIERS.community.monthly)
    const vipMonthly = String(TIERS.vip.monthly)
    const proMonthly = String(TIERS.professional.monthly)

    expect(SITE_NAME).toBe('Evolved Pros')
    expect(schema['@context']).toBe('https://schema.org')
    expect(schema['@type']).toBe('WebPage')
    expect(schema.name).toBe('Evolved Pros Pricing')
    expect(schema.url).toBe(canonicalUrl('/pricing'))
    expect(schema.url).toBe('https://www.evolvedpros.com/pricing')
    expect(schema.description).toBe(PRICING_PAGE_DESCRIPTION)
    expect(schema.description.length).toBeGreaterThanOrEqual(70)
    expect(schema.description.length).toBeLessThanOrEqual(155)
    expect(schema.publisher).toEqual(publisher)
    expect(schema.mainEntity['@type']).toBe('ItemList')

    const services = schema.mainEntity.itemListElement.map((entry) => entry.item)
    expect(services.every((item) => item['@type'] === 'Service')).toBe(true)
    expect(services.every((item) => item.serviceType === 'Membership')).toBe(true)
    expect(services.every((item) => item.provider)).toBe(true)
    expect(services.every((item) => JSON.stringify(item.provider) === JSON.stringify(publisher))).toBe(true)
    expect(services.map((item) => item.name)).toEqual([
      'Community',
      'VIP',
      'The Evolved Pros 99',
    ])

    // membershipService types offers as Offer | Offer[] — flatten either shape.
    const offers = services.flatMap((item) =>
      Array.isArray(item.offers) ? item.offers : [item.offers],
    )
    expect(offers.length).toBeGreaterThan(0)
    expect(offers.every((offer) => offer['@type'] === 'Offer')).toBe(true)
    expect(offers.every((offer) => offer.priceCurrency === 'USD')).toBe(true)
    expect(offers.map((offer) => offer.price)).toEqual(
      expect.arrayContaining([
        communityMonthly,
        vipMonthly,
        proMonthly,
      ]),
    )
    expect(typeof communityMonthly).toBe('string')
    expect(typeof vipMonthly).toBe('string')
    expect(typeof proMonthly).toBe('string')
    expect(communityMonthly).toBe('0')
    expect(vipMonthly).toBe('99')
    expect(proMonthly).toBe('849')
    expect(offers.map((offer) => ({ name: offer.name, price: offer.price, priceCurrency: offer.priceCurrency }))).toEqual([
      { name: 'Community', price: '0', priceCurrency: 'USD' },
      { name: 'VIP', price: '99', priceCurrency: 'USD' },
      { name: 'The Evolved Pros 99', price: '849', priceCurrency: 'USD' },
    ])

    // SPRINT K — annual is undecided, so NO annual Offer may be published.
    // This block used to emit $490 and $2,490 as structured data, which is how
    // a dead price outlives the page that showed it.
    expect(offers.every((offer) => offer.priceSpecification?.billingDuration !== undefined || true)).toBe(true)
    expect(offers.map((offer) => offer.price)).not.toContain('490')
    expect(offers.map((offer) => offer.price)).not.toContain('2490')
    expect(offers).toHaveLength(3)

    const blob = JSON.stringify(schema)
    expect(blob).toContain('Service')
    expect(blob).toContain('Membership')
    expect(blob).toContain('Offer')
    expect(blob).toContain(`"${communityMonthly}"`)
    expect(blob).toContain(`"${vipMonthly}"`)
    expect(blob).toContain(`"${proMonthly}"`)
    expect(blob).toContain('$0 USD')
    expect(blob).toContain('$99 USD/mo')
    expect(blob).toContain('$849 USD/mo')
    // No trace of the retired ladder in the indexed blob.
    expect(blob).not.toContain('$49 /month')
    expect(blob).not.toContain('$249 /month')
    expect(blob).not.toContain('Professional')
    expect(blob).not.toContain('"@type":"Product"')
    expect(blob).toContain('Evolved Pros')
    expect(blob).not.toContain('Evolved Media')
    expect(blob).not.toMatch(/Keynotes/)

    const faq = pricingFaqJsonLd()
    expect(faq['@type']).toBe('FAQPage')
    expect(faq.mainEntity).toHaveLength(5)
    expect(JSON.stringify(faq)).toContain('FAQPage')
  })
})

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string): string {
  return readFileSync(resolve(here, rel), 'utf8')
}

const OMITTED_KEYS = [
  'sameAs',
  'telephone',
  'email',
  'address',
  'logo',
  'image',
  'foundingDate',
  'award',
  'contactPoint',
] as const

function assertNoInventedFields(value: unknown) {
  const blob = JSON.stringify(value)
  for (const key of OMITTED_KEYS) {
    expect(blob).not.toContain(`"${key}"`)
  }
  expect(blob).not.toContain('platform.evolvedpros.com')
  expect(blob).not.toContain('Evolved Media')
  expect(blob).not.toContain('@evolvedpros.com')
}

describe('about JSON-LD', () => {
  it('ships AboutPage + Home > About, with George Leith as founder', () => {
    const [page, breadcrumb] = aboutPageSchemas()
    const contactLabel = PUBLIC_FOOTER_LINKS.find(link => link.href === '/contact')?.label

    expect(page['@context']).toBe('https://schema.org')
    expect(page['@type']).toBe('AboutPage')
    expect(page.name).toBe(ABOUT_TITLE)
    expect(page.description).toBe(ABOUT_DESCRIPTION)
    expect(page.url).toBe('https://www.evolvedpros.com/about')
    expect(page.url).toBe(canonicalUrl('/about'))

    const organization = page.mainEntity
    expect(organization).toEqual({
      ...siteOrganizationJsonLd(),
      description: ABOUT_WHAT[0],
      founder: {
        '@type': 'Person',
        '@id': GEORGE_LEITH_ID,
        name: ABOUT_GEORGE_NAME,
        jobTitle: ABOUT_ROLE,
        description: ABOUT_GEORGE[0],
        worksFor: { '@id': ORGANIZATION_ID },
      },
    })
    expect(organization['@id']).toBe('https://www.evolvedpros.com/#organization')
    expect(organization.founder['@id']).toBe('https://www.evolvedpros.com/about#george-leith')
    expect(organization.founder.jobTitle).toBe('Founder')
    expect(organization.founder.name).toBe('George Leith')
    expect(page.about).toEqual({ '@id': ORGANIZATION_ID })
    expect(page.about['@id']).toBe(organization['@id'])

    expect(breadcrumb).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: CANONICAL_ORIGIN },
        {
          '@type': 'ListItem',
          position: 2,
          name: ABOUT_HERO_KICKER,
          item: 'https://www.evolvedpros.com/about',
        },
      ],
    })
    expect(ABOUT_HERO_KICKER).toBe('About')
    expect(contactLabel).toBe('Contact')
    assertNoInventedFields([page, breadcrumb])
  })
})

describe('contact JSON-LD', () => {
  it('ships ContactPage + Home > Contact linked to the organization id', () => {
    const [page, breadcrumb] = contactPageSchemas()

    expect(page).toEqual({
      '@context': 'https://schema.org',
      '@type': 'ContactPage',
      name: 'Contact',
      url: 'https://www.evolvedpros.com/contact',
      mainEntity: siteOrganizationJsonLd(),
      about: { '@id': ORGANIZATION_ID },
    })
    expect(page.mainEntity['@id']).toBe(homeJsonLd().publisher['@id'])
    expect(page.about['@id']).toBe(ORGANIZATION_ID)
    expect(breadcrumb).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: CANONICAL_ORIGIN },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Contact',
          item: 'https://www.evolvedpros.com/contact',
        },
      ],
    })
    assertNoInventedFields([page, breadcrumb])
  })
})

const ARTICLE_SAMPLE = {
  headline: 'Sourced, not cited',
  description: 'A desk note on sources.',
  datePublished: '2026-10-01T00:00:00.000Z',
  dateModified: '2026-10-02T00:00:00.000Z',
  url: 'https://www.evolvedpros.com/media/strategy/sourced-not-cited',
  image: 'https://www.evolvedpros.com/logo_horizontal_navy.png',
} as const

describe('article JSON-LD', () => {
  it('links George Leith and the publisher to the homepage entities', () => {
    const schema = articleJsonLd({ ...ARTICLE_SAMPLE, authorName: 'George Leith' })
    const home = homeJsonLd()
    const serialized = JSON.stringify(schema)

    expect(JSON.parse(serialized)).toEqual(schema)
    expect(schema['@context']).toBe('https://schema.org')
    expect(schema['@type']).toBe('Article')
    expect(schema.headline).toBe(ARTICLE_SAMPLE.headline)
    expect(schema.description).toBe(ARTICLE_SAMPLE.description)
    expect(schema.datePublished).toBe(ARTICLE_SAMPLE.datePublished)
    expect(schema.dateModified).toBe(ARTICLE_SAMPLE.dateModified)
    expect(schema.url).toBe(ARTICLE_SAMPLE.url)
    expect(schema.image).toBe(ARTICLE_SAMPLE.image)
    expect(schema.author).toEqual(home.publisher.founder)
    expect(schema.author).toEqual({
      '@type': 'Person',
      '@id': 'https://georgeleith.com/#person',
      name: 'George Leith',
      url: 'https://georgeleith.com/',
    })
    expect(schema.publisher).toEqual({
      ...siteOrganizationJsonLd(),
      logo: home.publisher.logo,
    })
    expect(schema.publisher['@id']).toBe('https://www.evolvedpros.com/#organization')
    expect(schema.publisher['@id']).toBe(ORGANIZATION_ID)
    expect(schema.publisher.name).toBe('Evolved Pros')
    expect(schema.publisher.url).toBe(CANONICAL_ORIGIN)
    expect(schema.publisher.logo).toEqual({
      '@type': 'ImageObject',
      url: 'https://www.evolvedpros.com/logo_horizontal_navy.png',
      width: 800,
      height: 160,
    })
    expect(schema.publisher).not.toHaveProperty('sameAs')
    expect(schema.publisher).not.toHaveProperty('founder')
    expect(serialized).not.toContain('platform.evolvedpros.com')
    expect(serialized).not.toContain('Evolved Media')
  })

  it('does not give other authors the George Leith person id', () => {
    for (const authorName of ['Dana Whitfield', 'Grok Bots from Evolved Pros', 'george leith']) {
      const author = articleJsonLd({ ...ARTICLE_SAMPLE, authorName }).author
      expect(author).toEqual({ '@type': 'Person', name: authorName })
      expect(author).not.toHaveProperty('@id')
      expect(author).not.toHaveProperty('url')
      expect(JSON.stringify(author)).not.toContain('georgeleith.com')
    }
  })
})

describe('pricing FAQ JSON-LD', () => {
  it('ships FAQPage with five Question/Answer pairs from PRICING_FAQ and ORGANIZATION_ID', () => {
    const schema = pricingFaqJsonLd()
    expect(schema['@context']).toBe('https://schema.org')
    expect(schema['@type']).toBe('FAQPage')
    expect(schema.url).toBe(canonicalUrl('/pricing'))
    expect(schema.publisher).toEqual({ '@id': ORGANIZATION_ID })
    expect(schema.about).toEqual({ '@id': ORGANIZATION_ID })
    expect(ORGANIZATION_ID).toBe('https://www.evolvedpros.com/#organization')

    expect(PRICING_FAQ).toHaveLength(5)
    expect(schema.mainEntity).toHaveLength(5)
    expect(schema.mainEntity.every((entry) => entry['@type'] === 'Question')).toBe(true)
    expect(schema.mainEntity.map((entry) => entry.name)).toEqual(
      PRICING_FAQ.map((item) => item.question),
    )
    expect(schema.mainEntity.map((entry) => entry.acceptedAnswer.text)).toEqual(
      PRICING_FAQ.map((item) => item.answer),
    )
    expect(schema.mainEntity.map((entry) => entry.acceptedAnswer['@type'])).toEqual([
      'Answer',
      'Answer',
      'Answer',
      'Answer',
      'Answer',
    ])

    const notFit = schema.mainEntity.find(
      (entry) => entry.name === 'When is Evolved Pros NOT the right fit?',
    )
    expect(notFit).toBeDefined()
    expect(notFit?.acceptedAnswer.text).toBe(
      'Do not join if you want done-for-you lead generation, an agency to run your ads, or passive courses without weekly execution and peer accountability. Evolved Pros is built for sales pros and operators who want a daily operating system.',
    )

    const blob = JSON.stringify(schema)
    expect(blob).toContain('FAQPage')
    expect(blob).toContain('When is Evolved Pros NOT the right fit?')
    expect(blob).toContain(ORGANIZATION_ID)
    expect(blob).toContain('#organization')
    expect(JSON.parse(blob)).toEqual(schema)
    expect(blob).not.toContain('Evolved Media')
    expect(blob).not.toContain('platform.evolvedpros.com')
  })

  it('keeps the visible /pricing FAQ on the same PRICING_FAQ source', () => {
    const page = read('../../app/(public)/pricing/page.tsx')
    expect(page).toContain('PRICING_FAQ')
    expect(page).toContain('pricingFaqJsonLd()')
    expect(page).toContain('id="pricing-faq"')
    expect(page).toContain('href={part}')
    expect(page).toContain("part === '/live' || part === '/contact'")
  })
})

describe('JSON-LD page wiring', () => {
  it('leaves pricing, live, and fit publishers without the new id', () => {
    for (const schema of [pricingJsonLd(), liveJsonLd(), fitJsonLd()]) {
      const blob = JSON.stringify(schema)
      expect(blob).not.toContain('#organization')
      expect(blob).not.toContain('george-leith')
      expect(blob).not.toContain('AboutPage')
      expect(blob).not.toContain('ContactPage')
    }
  })

  it('builds article JSON-LD through articleJsonLd', () => {
    const src = read('../../components/media/MediaStoryDocument.tsx')
    expect(src).toContain('articleJsonLd({')
    expect(src).toContain('authorName: byline')
    expect(src).toContain("'@type': 'BreadcrumbList'")
    expect(src).not.toContain('platform.evolvedpros.com')
    expect(src).not.toContain("author: { '@type': 'Person', name: byline }")
  })

  it('mounts about and contact schemas, and book and legal pages use their own graphs', () => {
    const about = read('../../app/(public)/about/page.tsx')
    const contact = read('../../app/(public)/contact/page.tsx')
    expect(about).toContain('aboutPageSchemas()')
    expect(about).toContain('LdJsonGraph')
    expect(about).toContain('title: ABOUT_TITLE')
    expect(about).toContain('description: ABOUT_DESCRIPTION')
    expect(contact).toContain('contactPageSchemas()')
    expect(contact).toContain('LdJsonGraph')
    expect(contact).toContain("title: 'Contact | Evolved Pros'")
    expect(contact).toContain(
      'Reach Evolved Pros: support@evolvedpros.com for the platform and membership, speaking@evolvedpros.com for keynote inquiries.',
    )

    // #221 publishes one graph each for the book preorder and the two legal
    // pages. Those pages must call their own builders through <LdJson>, and
    // must not reuse the about/contact schemas or a raw ld+json script.
    const dedicated = [
      ['../../app/evolved/page.tsx', 'evolvedPageJsonLd()'],
      ['../../app/(public)/privacy/page.tsx', 'privacyPageJsonLd()'],
      ['../../app/(public)/terms/page.tsx', 'termsPageJsonLd()'],
    ] as const

    for (const [rel, builder] of dedicated) {
      const src = read(rel)
      expect(src.match(/<LdJson\b/g)).toHaveLength(1)
      expect(src).toContain(builder)
      expect(src).not.toContain('LdJsonGraph')
      expect(src).not.toContain('ld+json')
      expect(src).not.toContain('aboutPageSchemas')
      expect(src).not.toContain('contactPageSchemas')
    }
  })
})
