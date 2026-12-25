/** The next moment the streak day changes: the server counts UTC calendar days. */
export function nextStreakDayChange(now: number): Date {
  const date = new Date(now)
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1))
}

/** That moment as a local hour with the zone name ("19:00 GMT-5"), so nobody converts from UTC. */
export function formatStreakDayChange(now: number, language: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short', ...(timeZone ? { timeZone } : {}) })
    .format(nextStreakDayChange(now))
}
