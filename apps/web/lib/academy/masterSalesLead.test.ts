import { describe, expect, it } from 'vitest'
import {
  isQualifiedLead,
  mssLeadNotifyRecipient,
  validateMssLead,
} from './masterSalesLead'

const GOOD = {
  name: 'Dana Whitfield',
  email: 'Dana@Northgate.Example ',
  company: 'Northgate Media',
  role_type: 'sales_leader',
  team_size: '2_10',
  note: 'Need help with pipeline reviews.',
  consent: true,
}

describe('validateMssLead', () => {
  it('accepts a complete opted-in lead and normalizes email', () => {
    const res = validateMssLead(GOOD)
    expect(res.kind).toBe('ok')
    if (res.kind !== 'ok') return
    expect(res.value.email).toBe('dana@northgate.example')
    expect(res.value.qualified).toBe(true)
    expect(res.value.consent).toBe(true)
  })

  it('rejects an unticked consent box', () => {
    const res = validateMssLead({ ...GOOD, consent: false })
    expect(res.kind).toBe('invalid')
  })

  it('rejects missing consent', () => {
    const res = validateMssLead({ ...GOOD, consent: undefined })
    expect(res.kind).toBe('invalid')
  })

  it('treats a filled honeypot as a bot', () => {
    expect(validateMssLead({ ...GOOD, website: 'https://spam.example' }).kind).toBe('bot')
  })

  it('marks sales leaders and agency owners with a team as qualified', () => {
    expect(isQualifiedLead(true, 'sales_leader', '11_50')).toBe(true)
    expect(isQualifiedLead(true, 'agency_owner', '51_plus')).toBe(true)
    expect(isQualifiedLead(true, 'individual_seller', '2_10')).toBe(false)
    expect(isQualifiedLead(true, 'sales_leader', 'solo')).toBe(false)
    expect(isQualifiedLead(false, 'sales_leader', '2_10')).toBe(false)
  })

  it('captures utm_content when passed', () => {
    const res = validateMssLead({ ...GOOD, utm_content: 'CL-201', utm_source: 'academy' })
    expect(res.kind).toBe('ok')
    if (res.kind !== 'ok') return
    expect(res.value.utm).toEqual({ utm_source: 'academy', utm_content: 'CL-201' })
  })

  it('defaults the notify recipient', () => {
    const prev = process.env.MSS_LEAD_NOTIFY_EMAIL
    delete process.env.MSS_LEAD_NOTIFY_EMAIL
    expect(mssLeadNotifyRecipient()).toBe('george@evolvedpros.com')
    if (prev === undefined) delete process.env.MSS_LEAD_NOTIFY_EMAIL
    else process.env.MSS_LEAD_NOTIFY_EMAIL = prev
  })
})
