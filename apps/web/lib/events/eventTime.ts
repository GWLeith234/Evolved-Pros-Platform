/**
 * Event date/time formatting for /events.
 *
 * America/Regina is CST year-round (no daylight saving). Labels always
 * include the explicit CST zone so a UTC pin is no longer shown.
 */

export const EVENT_DISPLAY_TIME_ZONE = 'America/Regina'
export const EVENT_DISPLAY_ZONE_LABEL = 'CST'

export function formatEventDateCst(iso: string): {
  day: number
  month: string
  time: string
  full: string
} {
  const d = new Date(iso)
  const dayPart = d.toLocaleDateString('en-US', {
    day: 'numeric',
    timeZone: EVENT_DISPLAY_TIME_ZONE,
  })
  return {
    day: Number(dayPart),
    month: d
      .toLocaleDateString('en-US', { month: 'short', timeZone: EVENT_DISPLAY_TIME_ZONE })
      .toUpperCase(),
    time: `${d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: EVENT_DISPLAY_TIME_ZONE,
    })} ${EVENT_DISPLAY_ZONE_LABEL}`,
    full: d.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: EVENT_DISPLAY_TIME_ZONE,
    }),
  }
}

export function formatEventWhenLabelCst(iso: string): string {
  const d = new Date(iso)
  const datePart = d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: EVENT_DISPLAY_TIME_ZONE,
  })
  const timePart = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: EVENT_DISPLAY_TIME_ZONE,
  })
  return `${datePart} · ${timePart} ${EVENT_DISPLAY_ZONE_LABEL}`.toUpperCase()
}

export function formatEventDateBadgeCst(iso: string): {
  month: string
  day: string
  time: string
  year: string
} {
  const d = new Date(iso)
  return {
    month: d
      .toLocaleDateString('en-US', { month: 'short', timeZone: EVENT_DISPLAY_TIME_ZONE })
      .toUpperCase(),
    day: d.toLocaleDateString('en-US', { day: 'numeric', timeZone: EVENT_DISPLAY_TIME_ZONE }),
    year: d.toLocaleDateString('en-US', { year: 'numeric', timeZone: EVENT_DISPLAY_TIME_ZONE }),
    time: `${d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: EVENT_DISPLAY_TIME_ZONE,
    })} ${EVENT_DISPLAY_ZONE_LABEL}`,
  }
}
