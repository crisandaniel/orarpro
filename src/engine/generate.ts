// Module 4: fills the schedule. Uses only available people and never breaks a rule or a limit. Where nobody can
// work the place stays empty: a placeholder. There is always an answer, with as few placeholders as possible and,
// among those, as close to the ideal numbers as possible.
//
// What is already in the schedule is kept as it is, even if it has problems.

import { denialsFor } from './availability'
import { addDays, dateRange, mondayOf, slotSpan } from './calendar'
import { activeSlots, candidates, demandsIn } from './demand'
import { isLimit } from './rules'
import { pathTo } from './tree'
import type { Assignment, Demand, LimitRule, Resource, Workspace } from './types'

/** Solves a linear program in LP format. Returns the value of every variable. */
export type Solve = (lp: string) => Promise<{ values: Record<string, number>; optimal: boolean }>

export interface Generated {
  /** Only the new ones. */
  assignments: Assignment[]
  /** False if time ran out: the schedule is valid, but a better one may exist. */
  optimal: boolean
}

interface Shift {
  assignment: Assignment
  start: number
  end: number
  /** The 0/1 variable that decides it, or null for what is already in the schedule. */
  name: string | null
}

/** One constraint: the chosen shifts may add up to at most `max`. */
interface AtMost {
  terms: { shift: Shift; weight: number }[]
  max: number
}

export async function generate(ws: Workspace, orgId: string, solve: Solve): Promise<Generated> {
  const model = buildModel(ws, orgId)
  if (model.shifts.length === 0) return { assignments: [], optimal: true }
  const { values, optimal } = await solve(model.lp)
  return { assignments: model.shifts.filter((s) => values[s.name!] > 0.5).map((s) => s.assignment), optimal }
}

export function buildModel(ws: Workspace, orgId: string): { lp: string; shifts: Shift[] } {
  const demands = demandsIn(ws, orgId)
  const dates = dateRange(ws.calendar.start, ws.calendar.end)
  const toShift = (assignment: Assignment, name: string | null): Shift =>
    ({ assignment, name, ...slotSpan(assignment.date, ws.slots.find((s) => s.id === assignment.slotId)!) })

  const fixed = ws.assignments.map((a) => toShift(a, null))
  const shifts: Shift[] = []
  const lines: string[] = []
  const placeholders: string[] = []
  const belowIdeal: string[] = []
  const placesOf = (slotId: string, date: string) =>
    [...fixed, ...shifts].filter((s) => s.assignment.slotId === slotId && s.assignment.date === date)

  /** At least this many of these, or a penalty for each one missing. */
  function atLeast(count: number, chosen: Shift[], penalties: string[], prefix: string) {
    const missing = count - chosen.filter((s) => s.name === null).length
    if (missing <= 0) return
    const penalty = `${prefix}${penalties.length}`
    penalties.push(penalty)
    mostPenalties += missing
    lines.push(`${[...chosen.flatMap((s) => s.name ?? []), penalty].join(' + ')} >= ${missing}`)
  }

  let mostPenalties = 0
  function want({ min, ideal }: Demand, chosen: Shift[]) {
    atLeast(min, chosen, placeholders, 'p')
    atLeast(ideal, chosen, belowIdeal, 'i')
  }

  // 1. Who could take each place.
  for (const demand of demands.filter((d) => !d.shared)) {
    const people = candidates(ws, demand).map((resource) => ({ resource, path: pathTo(ws, resource.nodeId) }))
    for (const date of dates) {
      for (const slot of activeSlots(ws, demand, date)) {
        const here = fixed.filter((s) => s.assignment.demandId === demand.id && s.assignment.slotId === slot.id && s.assignment.date === date)
        const free = people
          .filter((p) => p.path.some((n) => n.id === slot.nodeId) && denialsFor(p.path, slot, date, p.resource).length === 0)
          .filter((p) => !here.some((s) => s.assignment.resourceId === p.resource.id))
          .map((p, i) => toShift({ demandId: demand.id, resourceId: p.resource.id, slotId: slot.id, date }, `x${shifts.length + i}`))
        shifts.push(...free)
        want(demand, [...here, ...free])
        // No more than the ideal.
        if (free.length > 0) lines.push(`${free.map((s) => s.name).join(' + ')} <= ${Math.max(0, demand.ideal - here.length)}`)
      }
    }
  }
  for (const demand of demands.filter((d) => d.shared)) {
    const people = new Set(candidates(ws, demand).map((r) => r.id))
    for (const date of dates) {
      for (const slot of activeSlots(ws, demand, date)) want(demand, placesOf(slot.id, date).filter((s) => people.has(s.assignment.resourceId)))
    }
  }

  // 2. What each person can take.
  const extra: string[] = []
  for (const resource of ws.resources) {
    const own = [...fixed, ...shifts].filter((s) => s.assignment.resourceId === resource.id)
    if (!own.some((s) => s.name)) continue
    const { constraints, workedDays } = personalRules(ws, resource, own)
    for (const { terms, max } of constraints) {
      const used = terms.filter((t) => t.shift.name === null).reduce((sum, t) => sum + t.weight, 0)
      const open = terms.filter((t) => t.shift.name !== null)
      // Something fixed may already be over the limit; then nothing more is added to it.
      if (open.length > 0) lines.push(`${open.map((t) => `${t.weight} ${t.shift.name}`).join(' + ')} <= ${Math.max(0, max - used)}`)
    }
    for (const line of workedDays(`d${resource.id.replace(/\W/g, '_')}_${extra.length}`, extra)) lines.push(line)
  }

  // One placeholder costs more than everything else together, so an ideal is never reached at the price of a minimum.
  const cost = [...placeholders.map((p) => `${mostPenalties + 1} ${p}`), ...belowIdeal]
  const names = [...shifts.map((s) => s.name!), ...extra]
  return {
    shifts,
    lp: [
      'Minimize', ` obj: ${cost.join(' + ') || `0 ${names[0]}`}`,
      'Subject To', ...lines.map((l, i) => ` c${i}: ${l}`),
      'Binary', ...names.map((n) => ` ${n}`),
      'End',
    ].join('\n'),
  }
}

/** The same rules problemsOf() checks, written as constraints. */
function personalRules(ws: Workspace, resource: Resource, own: Shift[]) {
  const rules = [...pathTo(ws, resource.nodeId).flatMap((n) => n.rules), ...resource.rules]
    .filter(isLimit)
    .filter((r) => r.typeId === undefined || r.typeId === resource.typeId)
  const strictest = (type: LimitRule['type'], pick: (...values: number[]) => number) => {
    const values = rules.filter((r) => r.type === type).map((r) => r.value)
    return values.length > 0 ? pick(...values) : null
  }
  const perDay = strictest('max_hours_day', Math.min)
  const perWeek = strictest('max_hours_week', Math.min)
  const rest = strictest('min_rest', Math.max)
  const daysInRow = strictest('max_days_in_row', Math.min)

  const constraints: AtMost[] = []
  const length = (s: Shift) => s.end - s.start

  // Not in two places at once, and enough rest between two days.
  own.forEach((a, i) => own.slice(i + 1).forEach((b) => {
    const [first, second] = a.start <= b.start ? [a, b] : [b, a]
    const gap = second.start - first.end
    const tooClose = gap < 0 || (rest !== null && first.assignment.date !== second.assignment.date && gap < rest * 60)
    if (tooClose) constraints.push({ terms: [{ shift: a, weight: 1 }, { shift: b, weight: 1 }], max: 1 })
  }))

  const hoursPer = (limit: number | null, groupOf: (s: Shift) => string) => {
    if (limit === null) return
    for (const group of Map.groupBy(own, groupOf).values()) {
      constraints.push({ terms: group.map((shift) => ({ shift, weight: length(shift) })), max: Math.floor(limit * 60) })
    }
  }
  hoursPer(perDay, (s) => s.assignment.date)
  hoursPer(perWeek, (s) => mondayOf(s.assignment.date))

  /** Days in a row need a variable per day: 1 if the person works at all. */
  function workedDays(prefix: string, extra: string[]): string[] {
    if (daysInRow === null) return []
    const lines: string[] = []
    const byDate = Map.groupBy(own, (s) => s.assignment.date)
    const works = new Map<string, string | 1>()
    for (const [date, day] of byDate) {
      if (day.some((s) => s.name === null)) { works.set(date, 1); continue }
      const name = `${prefix}_${works.size}`
      extra.push(name)
      works.set(date, name)
      for (const s of day) lines.push(`${name} - ${s.name} >= 0`)
    }
    const limit = Math.floor(daysInRow)
    for (const date of byDate.keys()) {
      const window = Array.from({ length: limit + 1 }, (_, i) => works.get(addDays(date, i)))
      if (window.some((w) => w === undefined)) continue
      const open = window.filter((w) => typeof w === 'string')
      if (open.length > 0) lines.push(`${open.join(' + ')} <= ${Math.max(0, limit - (window.length - open.length))}`)
    }
    return lines
  }
  return { constraints, workedDays }
}
