export type PartnerServerState = 'no-partner' | 'pending-sent' | 'pending-received' | 'active'
export type PartnerViewState = PartnerServerState | 'error'

export interface PartnerStatusBody {
  state?: string | null
}

const SERVER_STATES = new Set<PartnerServerState>([
  'no-partner',
  'pending-sent',
  'pending-received',
  'active',
])

function isServerState(value: string | null | undefined): value is PartnerServerState {
  return !!value && SERVER_STATES.has(value as PartnerServerState)
}

/** 404 is the documented not-found. Any other non-2xx is an error, not an empty partnership. */
export function pageStateFromPartnerStatus(
  status: number,
  body: PartnerStatusBody | null,
): PartnerViewState {
  if (status === 404) return 'no-partner'
  if (status < 200 || status >= 300) return 'error'
  const state = body?.state
  return isServerState(state) ? state : 'no-partner'
}

export async function readPartnerStatus<T extends PartnerStatusBody>(
  courseId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ pageState: PartnerViewState; body: T | null }> {
  try {
    const res = await fetchImpl(
      `/api/accountability/status?course_id=${encodeURIComponent(courseId)}`,
    )
    let body: T | null = null
    try {
      body = (await res.json()) as T
    } catch {
      body = null
    }
    return { pageState: pageStateFromPartnerStatus(res.status, body), body }
  } catch {
    return { pageState: 'error', body: null }
  }
}
