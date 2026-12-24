import { describe, expect, it } from 'vitest'
import {
  adminProfileFormFromLoaded,
  adminProfileFormFromMember,
  adminProfilePatchBody,
  type AdminProfileForm,
} from './adminProfilePatch'

const MEMBER = {
  displayName: 'Ada',
  fullName: 'Ada Lovelace',
  tier: 'pro',
  tierStatus: 'active',
  isComped: false,
  avatarUrl: 'https://cdn.example.com/ada.png',
}

function loaded(form: AdminProfileForm, website: string, linkedin = 'https://linkedin.com/in/ada'): AdminProfileForm {
  return adminProfileFormFromLoaded(form, {
    company: 'Analytical Engines',
    linkedin_url: linkedin,
    website_url: website,
    twitter_handle: 'ada',
    phone: '+1 555 0100',
    phone_visible: true,
    current_pillar: 'p2',
    goal_90day: 'Finish the notes',
    goal_visible: false,
    banner_url: 'https://cdn.example.com/banner.png',
  })
}

describe('adminProfilePatchBody', () => {
  it('sends nothing when the form still matches the loaded profile', () => {
    const baseline = loaded(adminProfileFormFromMember(MEMBER), 'example.com')
    expect(adminProfilePatchBody(baseline, { ...baseline })).toEqual({})
    expect(adminProfilePatchBody(baseline, { ...baseline, twitterHandle: '@ada' })).toEqual({})
  })

  it('sends a display name change and leaves an unchanged bare-domain website out', () => {
    const baseline = loaded(adminProfileFormFromMember(MEMBER), 'example.com')
    expect(adminProfilePatchBody(baseline, { ...baseline, displayName: 'A. Lovelace' })).toEqual({
      display_name: 'A. Lovelace',
    })
  })

  it('does not resend unchanged legacy urls that the profile API rejects', () => {
    for (const website of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'vbscript:msgbox(1)',
      'data:text/html,hello',
      'ftp://files.example.com/a',
      'not-a-url',
      'example.com/has space',
      '  javascript:alert(1)  ',
    ]) {
      const baseline = loaded(adminProfileFormFromMember(MEMBER), website, 'ftp://files.example.com/in')
      expect(adminProfilePatchBody(baseline, { ...baseline, fullName: 'Ada L.' }), website).toEqual({
        full_name: 'Ada L.',
      })
    }
  })

  it('sends a website the admin actually edited, including a clear', () => {
    const baseline = loaded(adminProfileFormFromMember(MEMBER), 'example.com')
    expect(adminProfilePatchBody(baseline, { ...baseline, websiteUrl: 'https://ada.example' })).toEqual({
      website_url: 'https://ada.example',
    })
    expect(adminProfilePatchBody(baseline, { ...baseline, websiteUrl: '' })).toEqual({
      website_url: null,
    })
    expect(adminProfilePatchBody(baseline, { ...baseline, linkedinUrl: '' })).toEqual({
      linkedin_url: null,
    })
  })

  it('sends tier or Friends of George only when that control changed', () => {
    const baseline = loaded(adminProfileFormFromMember(MEMBER), 'example.com')
    expect(adminProfilePatchBody(baseline, { ...baseline, tier: 'vip' })).toEqual({ tier: 'vip' })
    expect(adminProfilePatchBody(baseline, { ...baseline, friendsOfGeorge: true })).toEqual({
      friends_of_george: true,
    })
    expect(adminProfilePatchBody(baseline, { ...baseline, tierStatus: 'cancelled' })).toEqual({
      tier_status: 'cancelled',
    })
  })

  it('omits an unchanged image and includes a newly uploaded one', () => {
    const baseline = loaded(adminProfileFormFromMember(MEMBER), 'https://ada.example')
    expect(adminProfilePatchBody(baseline, { ...baseline, avatarUrl: '', bannerUrl: '' })).toEqual({})
    expect(adminProfilePatchBody(baseline, {
      ...baseline,
      avatarUrl: 'https://cdn.example.com/new.png',
      bannerUrl: 'https://cdn.example.com/new-banner.png',
    })).toEqual({
      avatar_url: 'https://cdn.example.com/new.png',
      banner_url: 'https://cdn.example.com/new-banner.png',
    })
  })

  it('keeps member-row edits when the professional profile arrives', () => {
    const initial = adminProfileFormFromMember({
      ...MEMBER,
      tier: null,
      tierStatus: null,
      avatarUrl: null,
    })
    expect(initial.tier).toBe('vip')
    expect(initial.tierStatus).toBe('active')
    expect(initial.avatarUrl).toBe('')
    const edited = { ...initial, displayName: 'A. Lovelace', friendsOfGeorge: true }
    const next = adminProfileFormFromLoaded(initial, {
      company: null,
      linkedin_url: null,
      website_url: 'example.com',
      twitter_handle: null,
      phone: null,
      phone_visible: null,
      current_pillar: null,
      goal_90day: null,
      goal_visible: null,
      banner_url: null,
    })
    expect(adminProfilePatchBody(next, { ...edited, websiteUrl: 'example.com' })).toEqual({
      display_name: 'A. Lovelace',
      friends_of_george: true,
    })
  })

  it('does not send professional fields before they have loaded', () => {
    const initial = adminProfileFormFromMember(MEMBER)
    expect(adminProfilePatchBody(initial, { ...initial, displayName: 'A. Lovelace' })).toEqual({
      display_name: 'A. Lovelace',
    })
  })
})
