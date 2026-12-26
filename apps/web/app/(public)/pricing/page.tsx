import type { Metadata } from 'next'
import nextDynamic from 'next/dynamic'
import { resolveCurrentUser } from '@/lib/auth/resolveCurrentUser'
import { effectiveTier } from '@/lib/tier'
import { getMembershipPricing } from '@/lib/commerce/catalogue'
import { tierPlanName } from '@/lib/academy/gating'
import { PILLAR_NAMES } from '@/lib/academy/types'
import { publicPageMetadata } from '@/lib/seo/canonical'
import { PRICING_FAQ, pricingFaqJsonLd, pricingJsonLd } from '@/lib/seo/jsonld'
import { PRICING_META_DESCRIPTION } from '@/lib/seo/metaDescription'
import { MUST_CITE_PRICING_DIFFERENTIATOR } from '@/lib/seo/mustCite'
import { PricingTierCards } from './PricingTierCards'
import { ViewPricingTracker } from '@/components/analytics/ViewPricingTracker'
import { PurchaseTracker } from '@/components/analytics/PurchaseTracker'
import { Suspense } from 'react'

const RedeemCodeForm = nextDynamic(
  () => import('./RedeemCodeForm').then(m => m.RedeemCodeForm),
  {
    loading: () => (
      <div
        className="rounded-xl p-6"
        style={{
          backgroundColor: '#111926',
          border: '1px solid rgba(245,240,232,0.08)',
          minHeight: 168,
        }}
        aria-hidden
      />
    ),
  },
)

export const metadata: Metadata = publicPageMetadata('/pricing', {
  title: 'Pricing: Community, VIP & Evolved Pros 99 | Evolved Pros',
  description: PRICING_META_DESCRIPTION,
})

// Amounts are read live from the products + prices catalogue at request time
// (single source of truth), so a price edit reflects without a redeploy.
export const dynamic = 'force-dynamic'

// ── Comparison table ─────────────────────────────────────────────────────────────

// 'yes' is a tick, 'no' an empty circle labelled "Not included", and a
// percentage prints as gold text.
type TierSymbol = 'yes' | 'no' | `${number}%`
interface ComparisonRow {
  label: string
  community: TierSymbol
  vip: TierSymbol
  pro: TierSymbol
}

// Mirrors the live tier cards in PricingTierCards.tsx, row for row. George,
// Dec 8 2026: "Cards win, rebuild the table to match". Prices are $99 (VIP)
// and $849 (The Evolved Pros 99). Do not add a row the cards do not make.
const COMPARISON: ComparisonRow[] = [
  { label: 'Community feed',                       community: 'yes', vip: 'yes', pro: 'yes' },
  { label: 'Events, podcast & media',              community: 'yes', vip: 'yes', pro: 'yes' },
  { label: 'Habits & Own the Day',                 community: 'yes', vip: 'yes', pro: 'yes' },
  { label: 'Academy preview: first Foundation lesson playable, plus Master Sales Series Module 1 (11 free audio lessons)', community: 'yes', vip: 'yes', pro: 'yes' },
  { label: 'Pillar Assessment (all 6 scores)',     community: 'yes', vip: 'yes', pro: 'yes' },
  { label: 'Member directory',                     community: 'yes', vip: 'yes', pro: 'yes' },
  { label: 'Full Academy, all six pillars',        community: 'no',  vip: 'yes', pro: 'yes' },
  { label: 'Full Fit library',                     community: 'no',  vip: 'yes', pro: 'yes' },
  { label: 'Assessment breakdown + pillar plan',   community: 'no',  vip: 'yes', pro: 'yes' },
  { label: 'Weekly Mastermind sessions',           community: 'no',  vip: 'yes', pro: 'yes' },
  { label: 'Bi-weekly 90-minute mastermind with George', community: 'no', vip: 'no', pro: 'yes' },
  { label: 'Directory visible to all, direct member access', community: 'no', vip: 'no', pro: 'yes' },
  { label: 'One of only 99 seats',                 community: 'no',  vip: 'no',  pro: 'yes' },
  { label: 'LIVE events discount',                 community: 'no',  vip: '10%', pro: '20%' },
]

function SymbolCell({ value }: { value: TierSymbol }) {
  if (value === 'yes') return <span style={{ color: '#0ABFA3', fontWeight: 700 }}>&#10003;</span>
  if (value === 'no') return <span aria-label="Not included" style={{ color: 'rgba(245,240,232,0.2)' }}>&#9675;</span>
  return <span style={{ color: '#C9A84C', fontWeight: 600, fontSize: 11 }}>{value} off</span>
}

/** Visible FAQ answer. /live and /contact stay the same characters as PRICING_FAQ. */
function PricingFaqAnswer({ answer }: { answer: string }) {
  const parts = answer.split(/(\/live|\/contact)/)
  return (
    <>
      {parts.map((part, index) =>
        part === '/live' || part === '/contact' ? (
          <a key={`${part}-${index}`} href={part} className="text-gold underline">
            {part}
          </a>
        ) : (
          <span key={`faq-${index}`}>{part}</span>
        ),
      )}
    </>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

/**
 * SPRINT TIER-1 — contextual headline.
 *
 * Locked Academy cards, the pillar lock panel, the assessment banner and the
 * events chips all link here with ?from=…&pillar=…&tier=…. Honouring those
 * params means a member who bounced off Mental Toughness lands on "Unlock
 * Mental Toughness with VIP" rather than a generic ladder.
 *
 * COPY ONLY. No checkout state is derived from these params — the CTA buttons
 * and SKUs below are identical whether or not they are present. Params come
 * from a URL a stranger can edit, so every value is validated against a known
 * set before it reaches the page.
 */
function contextualHero(searchParams: Record<string, string | string[] | undefined>): {
  eyebrow: string
  title: string
  sub: string
} {
  const one = (v: string | string[] | undefined): string =>
    (Array.isArray(v) ? v[0] : v ?? '').toLowerCase()

  const from = one(searchParams.from)
  const tierParam = one(searchParams.tier)
  const tier = tierParam === 'vip' || tierParam === 'pro' ? tierParam : null
  const planName = tier ? tierPlanName(tier) : null

  const pillarNum = Number.parseInt(one(searchParams.pillar), 10)
  const pillarName =
    Number.isInteger(pillarNum) && pillarNum >= 1 && pillarNum <= 6
      ? PILLAR_NAMES[pillarNum]
      : null

  const DEFAULT = {
    eyebrow: 'Pricing',
    title: 'Invest in your evolution.',
    sub: 'Everything but the curriculum is free. The Academy is what you upgrade for.',
  }

  if (from === 'academy' || from === 'assessment') {
    if (pillarName && planName) {
      return {
        eyebrow: from === 'assessment' ? 'Your weakest pillar' : 'The Academy',
        title: `Unlock ${pillarName} with ${planName}.`,
        sub:
          from === 'assessment'
            ? `${pillarName} scored lowest in your assessment. ${planName} opens it.`
            : `Pillar ${pillarNum} is part of ${planName}. Your progress in the open pillars carries over.`,
      }
    }
    if (planName) {
      return {
        eyebrow: 'The Academy',
        title: `Unlock the Academy with ${planName}.`,
        sub: 'Pillar 1 is free forever. The rest of the curriculum comes with a plan.',
      }
    }
  }

  if (from === 'events') {
    return {
      eyebrow: 'Events',
      title: planName ? `That session is ${planName}.` : 'Get into every session.',
      sub: 'Event discovery and registration are free. Masterminds come with a plan.',
    }
  }

  if (from === 'fit') {
    return {
      eyebrow: 'Instructional guides',
      title: 'Unlock the Fit library with VIP.',
      sub: 'Hip-aware video guides for 55+. Phone, iPad, or cast to TV. Full programs unlock at VIP.',
    }
  }

  return DEFAULT
}

interface PricingPageProps {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

export default async function PricingPage(props: PricingPageProps) {
  const searchParams = await props.searchParams;
  // Amounts sourced from the products + prices catalogue (single source of
  // truth). getMembershipPricing falls back to the canonical lib/pricing
  // constants per amount if the catalogue query fails or is empty.
  const { tiers } = await getMembershipPricing()
  const hero = contextualHero(searchParams ?? {})

  // SPRINT PRICE-1 — who is looking at this page?
  //
  // This page stays PUBLIC: resolveCurrentUser returns null for an anonymous
  // visitor and we render the logged-out state. It must never redirect. The
  // session is refreshed by middleware (/pricing is in SESSION_OPTIONAL_ROUTES
  // and in config.matcher), so a member with a stale access token still reads
  // as signed in rather than being shown a buy button for a plan they own.
  const profile = await resolveCurrentUser()
  const currentTier = profile
    ? effectiveTier(
        (profile as unknown as { tier?: string | null }).tier,
        (profile as unknown as { tier_status?: string | null }).tier_status,
      )
    : null
  // Header chrome lives in ./layout.tsx (TopNav + account menu when signed
  // in, Sign in when anonymous). Do not add a second SIGN IN control here.
  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(pricingJsonLd()) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(pricingFaqJsonLd()) }}
      />
      <div style={{ backgroundColor: '#0A0F18', minHeight: '100%' }}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
          {/* Hero */}
          <div className="text-center mb-16">
            <p className="font-condensed font-bold uppercase tracking-[0.2em] text-[10px] mb-3" style={{ color: '#C9A84C' }}>
              {hero.eyebrow}
            </p>
            <h1 className="font-display font-bold text-3xl sm:text-4xl mb-4" style={{ color: '#F5F0E8' }}>
              {hero.title}
            </h1>
            <p className="font-body text-sm max-w-lg mx-auto" style={{ color: 'rgba(245,240,232,0.5)' }}>
              {hero.sub}
            </p>
          </div>

          <section
            id="pricing-differentiator"
            className="max-w-3xl mx-auto mb-16 text-center"
          >
            <h2
              className="font-condensed font-bold uppercase tracking-[0.18em] text-[10px] mb-4"
              style={{ color: 'rgba(245,240,232,0.4)' }}
            >
              Why Evolved Pros
            </h2>
            <p className="font-body text-sm leading-relaxed" style={{ color: 'rgba(245,240,232,0.6)' }}>
              {MUST_CITE_PRICING_DIFFERENTIATOR.replace(/\s*Upgrade path:\s*https:\/\/www\.evolvedpros\.com\/pricing\s*$/u, '')}
            </p>
          </section>

          {/* Tier cards + monthly/annual toggle — amounts from the catalogue. */}
          <ViewPricingTracker />
          <Suspense fallback={null}>
            <PurchaseTracker />
          </Suspense>
          <PricingTierCards
            pricing={tiers}
            currentTier={currentTier}
          />

          {/* Have a code? — comp / access-code redemption (Friends of George). */}
          <div className="max-w-2xl mx-auto mb-20">
            <RedeemCodeForm />
          </div>

          {/* Comparison table */}
          <div className="mb-16">
            <h2 className="font-condensed font-bold uppercase tracking-[0.18em] text-[10px] text-center mb-8" style={{ color: 'rgba(245,240,232,0.4)' }}>
              Feature Comparison
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full max-w-3xl mx-auto" style={{ borderCollapse: 'separate', borderSpacing: 0 }}>
                <thead>
                  <tr>
                    <th className="text-left font-condensed font-bold uppercase tracking-[0.14em] text-[9px] pb-4 pr-4" style={{ color: 'rgba(245,240,232,0.3)' }}>
                      Feature
                    </th>
                    {['Community', 'VIP', 'The 99'].map(col => (
                      <th key={col} className="text-center font-condensed font-bold uppercase tracking-[0.14em] text-[9px] pb-4 px-4" style={{ color: 'rgba(245,240,232,0.5)' }}>
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map((row, i) => (
                    <tr key={row.label}>
                      <td
                        className="font-body text-[13px] py-3 pr-4"
                        style={{
                          color: 'rgba(245,240,232,0.6)',
                          borderTop: i === 0 ? 'none' : '1px solid rgba(245,240,232,0.06)',
                        }}
                      >
                        {row.label}
                      </td>
                      {(['community', 'vip', 'pro'] as const).map(col => (
                        <td
                          key={col}
                          className="text-center text-[15px] py-3 px-4"
                          style={{
                            borderTop: i === 0 ? 'none' : '1px solid rgba(245,240,232,0.06)',
                          }}
                        >
                          <SymbolCell value={row[col]} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Visible FAQ: same PRICING_FAQ source as FAQPage JSON-LD. */}
          <section id="pricing-faq" className="max-w-3xl mx-auto mb-16">
            <h2
              className="font-condensed font-bold uppercase tracking-[0.18em] text-[10px] text-center mb-8"
              style={{ color: 'var(--text-tertiary)' }}
            >
              Questions
            </h2>
            <dl className="m-0">
              {PRICING_FAQ.map((item, index) => (
                <div
                  key={item.question}
                  className="py-5"
                  style={{
                    borderTop: index === 0 ? 'none' : '1px solid var(--border-color)',
                  }}
                >
                  <dt
                    className="font-body text-[15px] font-semibold mb-2"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {item.question}
                  </dt>
                  <dd
                    className="font-body text-[13px] leading-relaxed m-0"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <PricingFaqAnswer answer={item.answer} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Footer CTA */}
          <div className="text-center">
            <p className="font-body text-sm mb-4" style={{ color: 'rgba(245,240,232,0.4)' }}>
              Questions? Reach out and we&rsquo;ll get back to you.
            </p>
            <a
              href="mailto:support@evolvedpros.com?subject=Pricing%20question%20-%20Evolved%20Pros"
              className="inline-block font-condensed font-bold uppercase tracking-[0.1em] text-[11px] px-5 py-2.5 rounded transition-opacity hover:opacity-80"
              style={{ color: '#C9A84C', border: '1px solid rgba(201,168,76,0.3)' }}
            >
              Contact support
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
