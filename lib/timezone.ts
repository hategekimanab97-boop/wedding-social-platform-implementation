function partsIn(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]))
  return p as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', string>
}

/** ISO instant -> "YYYY-MM-DDTHH:mm" wall time in the given zone (for datetime-local inputs). */
export function toZonedInput(iso: string | null, timeZone: string) {
  if (!iso) return ''
  const p = partsIn(new Date(iso), timeZone)
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

/** "YYYY-MM-DDTHH:mm" wall time in the given zone -> ISO instant. */
export function fromZonedInput(local: string, timeZone: string) {
  if (!local) return null
  const asUtc = new Date(`${local}:00Z`)
  const p = partsIn(asUtc, timeZone)
  const zonedAsUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
  const offset = zonedAsUtc - asUtc.getTime()
  return new Date(asUtc.getTime() - offset).toISOString()
}

export function timeZones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone')
  } catch {
    return ['UTC']
  }
}
