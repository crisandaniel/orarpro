// Calendar dates, computed in UTC so they don't depend on the time zone.

import type { Day } from './types'

const DAYS: Day[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const DAY_MS = 86_400_000

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`)
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const ms = toUtc(value)
  return !Number.isNaN(ms) && toIso(ms) === value
}

export const addDays = (date: string, days: number) => toIso(toUtc(date) + days * DAY_MS)

export const dayOf = (date: string): Day => DAYS[new Date(toUtc(date)).getUTCDay()]

export const isWeekend = (date: string) => ['sat', 'sun'].includes(dayOf(date))

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2027-01-04" -> "4 Jan" */
export const formatDate = (date: string) => `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`

export function dateRange(start: string, end: string): string[] {
  const out: string[] = []
  for (let ms = toUtc(start); ms <= toUtc(end); ms += DAY_MS) out.push(toIso(ms))
  return out
}

/** Orthodox Easter: Meeus' Julian algorithm, +13 days (valid 1900-2099). */
export function orthodoxEaster(year: number): string {
  const d = (19 * (year % 19) + 15) % 30
  const e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7
  const n = d + e + 114
  const julian = toIso(Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1))
  return addDays(julian, 13)
}

/** Public holidays in Romania, date -> name. */
export function romanianHolidays(year: number): Map<string, string> {
  const easter = orthodoxEaster(year)
  return new Map([
    [`${year}-01-01`, "New Year's Day"],
    [`${year}-01-02`, "New Year's Day"],
    [`${year}-01-06`, 'Epiphany'],
    [`${year}-01-07`, "St. John's Day"],
    [`${year}-01-24`, 'Unification Day'],
    [`${year}-05-01`, 'Labour Day'],
    [`${year}-06-01`, "Children's Day"],
    [`${year}-08-15`, 'Dormition of the Mother of God'],
    [`${year}-11-30`, "St. Andrew's Day"],
    [`${year}-12-01`, 'National Day'],
    [`${year}-12-25`, 'Christmas'],
    [`${year}-12-26`, 'Christmas'],
    [addDays(easter, -2), 'Good Friday'],
    [easter, 'Easter'],
    [addDays(easter, 1), 'Easter'],
    [addDays(easter, 49), 'Pentecost'],
    [addDays(easter, 50), 'Pentecost'],
  ])
}

export function holidayName(date: string): string | undefined {
  return romanianHolidays(Number(date.slice(0, 4))).get(date)
}

export const isTime = (value: unknown): value is string =>
  typeof value === 'string' && /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/.test(value)

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** Start and end of a slot on a date, in minutes on a single time line. Crossing midnight moves the end to the next day. */
export function slotSpan(date: string, slot: { start: string; end: string }): { start: number; end: number } {
  const day = (toUtc(date) / DAY_MS) * 1440
  const start = minutes(slot.start)
  const end = minutes(slot.end)
  return { start: day + start, end: day + (end <= start ? end + 1440 : end) }
}

/** The Monday of the week a date is in. */
export const mondayOf = (date: string) => addDays(date, -((new Date(toUtc(date)).getUTCDay() + 6) % 7))

/** Do two time ranges overlap? Also handles ranges that cross midnight. */
export function timesOverlap(a: { from: string; to: string }, b: { from: string; to: string }): boolean {
  const span = ({ from, to }: { from: string; to: string }) => {
    const start = minutes(from)
    const end = minutes(to)
    return [start, end <= start ? end + 1440 : end]
  }
  const [aStart, aEnd] = span(a)
  const [bStart, bEnd] = span(b)
  return [-1440, 0, 1440].some((shift) => aStart < bEnd + shift && bStart + shift < aEnd)
}
