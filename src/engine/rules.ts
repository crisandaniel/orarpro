// Registry of conditions and rules. To add something new, add an entry here;
// the existing ones stay untouched.

import { dayOf, formatDate, holidayName, isDate, isTime, isWeekend, timesOverlap } from './calendar'
import type { Day, Rule, Slot, When } from './types'

export interface Moment {
  date: string
  slot: Pick<Slot, 'start' | 'end'>
}

export const WEEK: Day[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

interface ConditionDef<V> {
  matches: (value: V, at: Moment) => boolean
  isValid: (value: unknown) => boolean
  describe: (value: V) => string
}

export const DAY_LABELS: Record<Day, string> = {
  mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday',
}

/** ['mon', 'fri'] -> "Mondays and Fridays", always in week order. */
export function formatDays(days: Day[]): string {
  const names = WEEK.filter((d) => days.includes(d)).map((d) => `${DAY_LABELS[d]}s`)
  return names.length < 2 ? names.join() : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

const isDayList = (v: unknown) =>
  Array.isArray(v) && v.length > 0 && new Set(v).size === v.length && v.every((d) => WEEK.includes(d))

const CONDITIONS: { [K in keyof Required<When>]: ConditionDef<NonNullable<When[K]>> } = {
  weekend: {
    matches: (_, at) => isWeekend(at.date),
    isValid: (v) => v === true,
    describe: () => 'on weekends',
  },
  holiday: {
    matches: (_, at) => holidayName(at.date) !== undefined,
    isValid: (v) => v === true,
    describe: () => 'on public holidays',
  },
  day: {
    matches: (day, at) => dayOf(at.date) === day,
    isValid: (v) => typeof v === 'string' && Object.hasOwn(DAY_LABELS, v),
    describe: (day) => `on ${DAY_LABELS[day]}s`,
  },
  days: {
    matches: (days, at) => days.includes(dayOf(at.date)),
    isValid: isDayList,
    describe: (days) => `on ${formatDays(days)}`,
  },
  date: {
    matches: (date, at) => at.date === date,
    isValid: isDate,
    describe: (date) => `on ${formatDate(date)} ${date.slice(0, 4)}`,
  },
  dates: {
    matches: ({ from, to }, at) => from <= at.date && at.date <= to,
    isValid: (v) => {
      const d = v as { from?: unknown; to?: unknown } | null
      return typeof d === 'object' && d !== null && isDate(d.from) && isDate(d.to) && d.from <= d.to
    },
    describe: ({ from, to }) => `from ${formatDate(from)} ${from.slice(0, 4)} to ${formatDate(to)} ${to.slice(0, 4)}`,
  },
  time: {
    matches: (time, at) => timesOverlap(time, { from: at.slot.start, to: at.slot.end }),
    isValid: (v) => {
      const t = v as { from?: unknown; to?: unknown } | null
      return typeof t === 'object' && t !== null && isTime(t.from) && isTime(t.to) && t.from !== t.to
    },
    describe: (time) => `between ${time.from} and ${time.to}`,
  },
}

const entries = (when: When) =>
  Object.entries(when).map(([key, value]) => ({
    def: CONDITIONS[key as keyof When] as ConditionDef<unknown>,
    value: value as unknown,
  }))

const RULES: Record<Rule['type'], { blocks: (rule: Rule, at: Moment) => boolean; describe: (rule: Rule) => string }> = {
  deny: {
    blocks: (rule, at) => entries(rule.when).every(({ def, value }) => def.matches(value, at)),
    describe: (rule) => `Not ${entries(rule.when).map(({ def, value }) => def.describe(value)).join(', ')}`,
  },
}

export const blocks = (rule: Rule, at: Moment) => RULES[rule.type].blocks(rule, at)
export const describeRule = (rule: Rule) => RULES[rule.type].describe(rule)

/** Returns the error message, or null if the rule is valid. */
export function ruleError(rule: unknown): string | null {
  const r = rule as Partial<Rule> | null
  if (typeof r !== 'object' || r === null || typeof r.id !== 'string') return 'rule without an id'
  if (!Object.hasOwn(RULES, String(r.type))) return `unknown rule type: ${String(r.type)}`
  if (typeof r.when !== 'object' || r.when === null) return 'rule without "when"'
  const conditions = Object.entries(r.when)
  // A rule with no conditions would block everything, almost certainly by mistake.
  if (conditions.length === 0) return 'rule without any condition'
  for (const [key, value] of conditions) {
    if (!Object.hasOwn(CONDITIONS, key)) return `unknown condition: ${key}`
    if (!CONDITIONS[key as keyof When].isValid(value)) return `invalid value for condition "${key}"`
  }
  return null
}
