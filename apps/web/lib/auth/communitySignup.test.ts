import { describe, expect, it } from 'vitest'
import { communitySignupHref } from './communitySignup'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('communitySignupHref', () => {
  it('lands on /signup with community tier and placement', () => {
    expect(communitySignupHref('global_nav')).toBe('/signup?tier=community&source=global_nav')
    expect(communitySignupHref('article_cta', '/media/academy')).toBe(
      '/signup?tier=community&source=article_cta&redirect=%2Fmedia%2Facademy',
    )
  })
})

describe('/signup preserves query params onto /login', () => {
  it('keeps the existing 308 destination so extra params pass through', () => {
    const src = readFileSync(resolve(here, '../seo/appRedirects.mjs'), 'utf8')
    expect(src).toContain("{ source: '/signup', destination: '/login?mode=signup', permanent: true }")
  })
})
