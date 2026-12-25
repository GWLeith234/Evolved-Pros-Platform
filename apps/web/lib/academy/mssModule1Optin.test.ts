import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  MSS_MODULE1_OPTIN_PATH,
  validateMssModule1Optin,
} from './mssModule1Optin'

const here = dirname(fileURLToPath(import.meta.url))
const read = (rel: string) => readFileSync(resolve(here, rel), 'utf8')

describe('validateMssModule1Optin', () => {
  it('accepts first name and email', () => {
    const result = validateMssModule1Optin({
      first_name: 'Ada',
      email: 'Ada@Example.com',
      utm_source: 'google',
    })
    expect(result).toEqual({
      kind: 'ok',
      value: {
        firstName: 'Ada',
        email: 'ada@example.com',
        utm: { utm_source: 'google' },
      },
    })
  })

  it('treats a filled honeypot as a bot', () => {
    expect(validateMssModule1Optin({ first_name: 'Ada', email: 'ada@example.com', website: 'http://spam' })).toEqual({
      kind: 'bot',
    })
  })

  it('rejects a missing name or bad email', () => {
    expect(validateMssModule1Optin({ email: 'ada@example.com' }).kind).toBe('invalid')
    expect(validateMssModule1Optin({ first_name: 'Ada', email: 'not-an-email' }).kind).toBe('invalid')
  })
})

describe('POST /api/academy/mss-optin wiring', () => {
  const route = read('../../app/api/academy/mss-optin/route.ts')

  it('inserts mss_lead_optins, creates a user, and sends a magic link to Module 1 Lesson 1', () => {
    expect(route).toContain("from('mss_lead_optins')")
    expect(route).toContain('createUser')
    expect(route).toContain("type: 'magiclink'")
    expect(route).toContain('MSS_MODULE1_OPTIN_PATH')
    expect(MSS_MODULE1_OPTIN_PATH).toBe('/academy/master-sales-series/module-1/lesson-01')
    expect(route).toContain('createRateLimiter')
    expect(route).toContain("kind === 'bot'")
    expect(route).not.toContain('117_')
  })
})
