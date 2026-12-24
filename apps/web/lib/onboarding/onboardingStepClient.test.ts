import { describe, expect, it } from 'vitest'
import { readFailedApiMessage, stepIndexAfterSave } from '@/lib/onboarding/onboardingStepClient'

describe('onboarding step client', () => {
  it('stays on the current step when the step save failed', () => {
    expect(stepIndexAfterSave(1, 4, 'Unauthorized')).toBe(1)
    expect(stepIndexAfterSave(1, 4, 'Could not save your progress.')).toBe(1)
    expect(stepIndexAfterSave(2, 4, 'Unauthorized')).toBe(2)
  })

  it('advances only after a successful step save', () => {
    expect(stepIndexAfterSave(1, 4, null)).toBe(2)
    expect(stepIndexAfterSave(4, 4, null)).toBe(4)
  })

  it('reads a failed step body and ignores a success', async () => {
    const failed = new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
    expect(await readFailedApiMessage(failed, 'Could not save your progress.')).toBe('Unauthorized')

    const empty = new Response('nope', { status: 500 })
    expect(await readFailedApiMessage(empty, 'Could not save your progress.')).toBe(
      'Could not save your progress.',
    )

    const ok = new Response(JSON.stringify({ ok: true }), { status: 200 })
    expect(await readFailedApiMessage(ok, 'Could not save your progress.')).toBeNull()
  })
})
