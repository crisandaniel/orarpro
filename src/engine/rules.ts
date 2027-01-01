// Registrul de condiții și de reguli. Ca să adaugi ceva nou, adaugi o intrare aici;
// cele existente rămân neatinse.

import { dayOf, holidayName, isDate, isTime, isWeekend, timesOverlap } from './calendar'
import type { Day, Rule, Slot, When } from './types'

export interface Moment {
  date: string
  slot: Pick<Slot, 'start' | 'end'>
}

interface ConditionDef<V> {
  matches: (value: V, at: Moment) => boolean
  isValid: (value: unknown) => boolean
  describe: (value: V) => string
}

export const DAY_LABELS: Record<Day, string> = {
  mon: 'luni', tue: 'marți', wed: 'miercuri', thu: 'joi', fri: 'vineri', sat: 'sâmbătă', sun: 'duminică',
}

const CONDITIONS: { [K in keyof Required<When>]: ConditionDef<NonNullable<When[K]>> } = {
  weekend: {
    matches: (_, at) => isWeekend(at.date),
    isValid: (v) => v === true,
    describe: () => 'în weekend',
  },
  holiday: {
    matches: (_, at) => holidayName(at.date) !== undefined,
    isValid: (v) => v === true,
    describe: () => 'de sărbători legale',
  },
  day: {
    matches: (day, at) => dayOf(at.date) === day,
    isValid: (v) => typeof v === 'string' && Object.hasOwn(DAY_LABELS, v),
    describe: (day) => DAY_LABELS[day],
  },
  date: {
    matches: (date, at) => at.date === date,
    isValid: isDate,
    describe: (date) => `pe ${date.split('-').reverse().join('.')}`,
  },
  time: {
    matches: (time, at) => timesOverlap(time, { from: at.slot.start, to: at.slot.end }),
    isValid: (v) => {
      const t = v as { from?: unknown; to?: unknown } | null
      return typeof t === 'object' && t !== null && isTime(t.from) && isTime(t.to) && t.from !== t.to
    },
    describe: (time) => `între ${time.from} și ${time.to}`,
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
    describe: (rule) => `Nu ${entries(rule.when).map(({ def, value }) => def.describe(value)).join(', ')}`,
  },
}

export const blocks = (rule: Rule, at: Moment) => RULES[rule.type].blocks(rule, at)
export const describeRule = (rule: Rule) => RULES[rule.type].describe(rule)

/** Întoarce mesajul de eroare, sau null dacă regula e validă. */
export function ruleError(rule: unknown): string | null {
  const r = rule as Partial<Rule> | null
  if (typeof r !== 'object' || r === null || typeof r.id !== 'string') return 'regulă fără id'
  if (!Object.hasOwn(RULES, String(r.type))) return `tip de regulă necunoscut: ${String(r.type)}`
  if (typeof r.when !== 'object' || r.when === null) return 'regulă fără „when”'
  const conditions = Object.entries(r.when)
  // O regulă fără condiții ar bloca tot, aproape sigur din greșeală.
  if (conditions.length === 0) return 'regulă fără nicio condiție'
  for (const [key, value] of conditions) {
    if (!Object.hasOwn(CONDITIONS, key)) return `condiție necunoscută: ${key}`
    if (!CONDITIONS[key as keyof When].isValid(value)) return `valoare greșită la condiția „${key}”`
  }
  return null
}
