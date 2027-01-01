// Date calendaristice, calculate în UTC ca să nu depindă de fusul orar.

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

export function dateRange(start: string, end: string): string[] {
  const out: string[] = []
  for (let ms = toUtc(start); ms <= toUtc(end); ms += DAY_MS) out.push(toIso(ms))
  return out
}

/** Paștele ortodox: algoritmul Meeus pentru calendarul iulian, +13 zile (valabil 1900-2099). */
export function orthodoxEaster(year: number): string {
  const d = (19 * (year % 19) + 15) % 30
  const e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7
  const n = d + e + 114
  const julian = toIso(Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1))
  return addDays(julian, 13)
}

/** Sărbătorile legale din România, dată -> nume. */
export function romanianHolidays(year: number): Map<string, string> {
  const easter = orthodoxEaster(year)
  return new Map([
    [`${year}-01-01`, 'Anul Nou'],
    [`${year}-01-02`, 'Anul Nou'],
    [`${year}-01-06`, 'Boboteaza'],
    [`${year}-01-07`, 'Sfântul Ioan'],
    [`${year}-01-24`, 'Ziua Unirii'],
    [`${year}-05-01`, 'Ziua Muncii'],
    [`${year}-06-01`, 'Ziua Copilului'],
    [`${year}-08-15`, 'Adormirea Maicii Domnului'],
    [`${year}-11-30`, 'Sfântul Andrei'],
    [`${year}-12-01`, 'Ziua Națională'],
    [`${year}-12-25`, 'Crăciunul'],
    [`${year}-12-26`, 'Crăciunul'],
    [addDays(easter, -2), 'Vinerea Mare'],
    [easter, 'Paștele'],
    [addDays(easter, 1), 'Paștele'],
    [addDays(easter, 49), 'Rusaliile'],
    [addDays(easter, 50), 'Rusaliile'],
  ])
}

export function holidayName(date: string): string | undefined {
  return romanianHolidays(Number(date.slice(0, 4))).get(date)
}

export const isTime = (value: unknown): value is string =>
  typeof value === 'string' && /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/.test(value)

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** Se suprapun două intervale orare? Merge și pentru cele care trec de miezul nopții. */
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
