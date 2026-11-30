import { describe, expect, it, vi } from 'vitest'
import { pageStateFromPartnerStatus, readPartnerStatus } from './partnerStatusView'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('partner status view', () => {
  it('keeps a documented 404 as no partner even when the body names another state', () => {
    expect(pageStateFromPartnerStatus(404, { state: 'active' })).toBe('no-partner')
    expect(pageStateFromPartnerStatus(404, null)).toBe('no-partner')
  })

  it('treats a 500 as an error instead of the empty no-partner state', () => {
    expect(pageStateFromPartnerStatus(500, { state: 'no-partner' })).toBe('error')
    expect(pageStateFromPartnerStatus(500, null)).toBe('error')
  })

  it('treats other non-2xx statuses as an error', () => {
    expect(pageStateFromPartnerStatus(401, null)).toBe('error')
    expect(pageStateFromPartnerStatus(409, { state: 'active' })).toBe('error')
  })

  it('keeps a successful empty partnership as no partner', () => {
    expect(pageStateFromPartnerStatus(200, { state: 'no-partner' })).toBe('no-partner')
    expect(pageStateFromPartnerStatus(200, {})).toBe('no-partner')
    expect(pageStateFromPartnerStatus(200, null)).toBe('no-partner')
  })

  it('keeps the other successful partnership states', () => {
    expect(pageStateFromPartnerStatus(200, { state: 'pending-sent' })).toBe('pending-sent')
    expect(pageStateFromPartnerStatus(200, { state: 'pending-received' })).toBe('pending-received')
    expect(pageStateFromPartnerStatus(200, { state: 'active' })).toBe('active')
  })

  it('reads a 500 from the status endpoint as an error and ignores the body state', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(500, { error: 'Could not load your partner.', state: 'no-partner' }))
    const result = await readPartnerStatus('course-1', fetchImpl)
    expect(fetchImpl).toHaveBeenCalledWith('/api/accountability/status?course_id=course-1')
    expect(result.pageState).toBe('error')
  })

  it('reads a 404 from the status endpoint as no partner', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(404, { error: 'Pair not found' }))
    const result = await readPartnerStatus('course 1', fetchImpl)
    expect(fetchImpl).toHaveBeenCalledWith('/api/accountability/status?course_id=course%201')
    expect(result.pageState).toBe('no-partner')
  })

  it('reads a successful payload state', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { state: 'active', pair: { id: 'pair-1' } }))
    const result = await readPartnerStatus<{ state: string; pair: { id: string } }>('course-1', fetchImpl)
    expect(result.pageState).toBe('active')
    expect(result.body?.pair.id).toBe('pair-1')
  })

  it('treats a non-JSON error body as an error', async () => {
    const fetchImpl = vi.fn(async () => new Response('upstream exploded', { status: 502 }))
    const result = await readPartnerStatus('course-1', fetchImpl)
    expect(result.pageState).toBe('error')
    expect(result.body).toBeNull()
  })

  it('treats a network failure as an error', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('network down')
    })
    const result = await readPartnerStatus('course-1', fetchImpl)
    expect(result.pageState).toBe('error')
    expect(result.body).toBeNull()
  })
})
