// Module 3: who works when, and what is wrong with it. Nothing is forbidden here: every assignment is
// allowed and its problems are reported. The solver will have to produce schedules without any.

import { denialsFor } from './availability'
import { addDays, dateRange, formatDate, mondayOf, slotSpan } from './calendar'
import { activeSlots, candidates, demandsIn, statusOf, type Status } from './demand'
import { isLimit } from './rules'
import { orgNodes, pathTo } from './tree'
import type { Assignment, Demand, LimitRule, Resource, Slot, Workspace } from './types'

export const sameAssignment = (a: Assignment, b: Assignment) =>
  a.demandId === b.demandId && a.resourceId === b.resourceId && a.slotId === b.slotId && a.date === b.date

export interface ScheduleCell {
  slot: Slot
  assigned: Resource[]
  status: Status
}

export interface ScheduleRow {
  demand: Demand
  days: { date: string; slots: ScheduleCell[] }[]
}

/** Every demand of an organization, with the resources assigned to it. */
export function schedule(ws: Workspace, orgId: string): ScheduleRow[] {
  const demands = demandsIn(ws, orgId)
  const inOrg = new Set(demands.map((d) => d.id))
  return demands.map((demand) => {
    const matching = candidates(ws, demand)
    return {
      demand,
      days: dateRange(ws.calendar.start, ws.calendar.end).map((date) => ({
        date,
        slots: activeSlots(ws, demand, date).map((slot) => {
          const working = ws.assignments.filter((a) => a.slotId === slot.id && a.date === date)
          const ids = new Set(working
            .filter((a) => (demand.shared ? inOrg.has(a.demandId) : a.demandId === demand.id))
            .map((a) => a.resourceId))
          const assigned = (demand.shared ? matching : ws.resources).filter((r) => ids.has(r.id))
          return { slot, assigned, status: statusOf(demand, assigned.length) }
        }),
      })),
    }
  })
}

export interface Problem {
  kind: 'mismatch' | 'unavailable' | 'overlap' | LimitRule['type']
  resourceId: string
  text: string
  /** The assignments that cause it. */
  assignments: Assignment[]
}

interface Shift {
  assignment: Assignment
  slot: Slot
  start: number
  end: number
}

const hours = (minutes: number) => Math.round(minutes / 6) / 10
const label = ({ slot, assignment }: Shift) => `${slot.name} on ${formatDate(assignment.date)}`

function shiftsOf(ws: Workspace, resourceId: string, assignments: Assignment[]): Shift[] {
  return assignments
    .filter((a) => a.resourceId === resourceId)
    .map((assignment) => {
      const slot = ws.slots.find((s) => s.id === assignment.slotId)!
      return { assignment, slot, ...slotSpan(assignment.date, slot) }
    })
    .sort((a, b) => a.start - b.start || a.end - b.end)
}

/** One check per kind of limit. */
const LIMIT_CHECKS: Record<LimitRule['type'], (shifts: Shift[], limit: number) => { text: string; shifts: Shift[] }[]> = {
  max_hours_day: (shifts, limit) =>
    [...Map.groupBy(shifts, (s) => s.assignment.date)].flatMap(([date, day]) => {
      const total = hours(day.reduce((sum, s) => sum + s.end - s.start, 0))
      return total > limit ? [{ text: `${total} h on ${formatDate(date)}, at most ${limit}`, shifts: day }] : []
    }),

  max_hours_week: (shifts, limit) =>
    [...Map.groupBy(shifts, (s) => mondayOf(s.assignment.date))].flatMap(([monday, week]) => {
      const total = hours(week.reduce((sum, s) => sum + s.end - s.start, 0))
      return total > limit ? [{ text: `${total} h in the week of ${formatDate(monday)}, at most ${limit}`, shifts: week }] : []
    }),

  // Breaks within a day are not rest, so only the last shift of a day and the first of a later one count.
  min_rest: (shifts, limit) => {
    const days = [...Map.groupBy(shifts, (s) => s.assignment.date).values()]
    return days.slice(1).flatMap((day, i) => {
      const last = days[i].reduce((a, b) => (b.end > a.end ? b : a))
      const rest = hours(day[0].start - last.end)
      // A negative rest is an overlap, reported on its own.
      return rest >= 0 && rest < limit ? [{ text: `${rest} h rest between ${label(last)} and ${label(day[0])}, at least ${limit}`, shifts: [last, day[0]] }] : []
    })
  },

  max_days_in_row: (shifts, limit) => {
    const runs: string[][] = []
    for (const date of new Set(shifts.map((s) => s.assignment.date))) {
      const run = runs.at(-1)
      if (run && addDays(run.at(-1)!, 1) === date) run.push(date)
      else runs.push([date])
    }
    return runs.filter((run) => run.length > limit).map((run) => ({
      text: `${run.length} days in a row from ${formatDate(run[0])}, at most ${limit}`,
      shifts: shifts.filter((s) => run.includes(s.assignment.date)),
    }))
  },
}

/** Everything wrong with the work of one resource, given a list of assignments. */
export function problemsOf(ws: Workspace, resource: Resource, assignments = ws.assignments): Problem[] {
  const shifts = shiftsOf(ws, resource.id, assignments)
  const path = pathTo(ws, resource.nodeId)
  const problems: Problem[] = []
  const report = (kind: Problem['kind'], text: string, involved: Shift[]) =>
    problems.push({ kind, resourceId: resource.id, text, assignments: involved.map((s) => s.assignment) })

  for (const shift of shifts) {
    const { assignment: { demandId, date }, slot } = shift
    const demand = ws.demands.find((d) => d.id === demandId)!
    if (!activeSlots(ws, demand, date).some((s) => s.id === slot.id)) report('mismatch', `Nothing is needed any more for ${label(shift)}`, [shift])
    else if (!candidates(ws, demand).some((r) => r.id === resource.id)) report('mismatch', `Does not match what is needed for ${label(shift)}`, [shift])
    for (const denial of denialsFor(path, slot, date, resource)) {
      report('unavailable', `Unavailable for ${label(shift)}: ${denial.text}`, [shift])
    }
  }

  shifts.forEach((a, i) => shifts.slice(i + 1).filter((b) => b.start < a.end).forEach((b) =>
    report('overlap', `In two places at once: ${label(a)} and ${label(b)}`, [a, b])))

  // All the limits on the way down apply, so the strictest one wins.
  for (const rule of [...path.flatMap((n) => n.rules), ...resource.rules].filter(isLimit)) {
    if (rule.typeId !== undefined && rule.typeId !== resource.typeId) continue
    for (const { text, shifts } of LIMIT_CHECKS[rule.type](shiftsOf(ws, resource.id, assignments), rule.value)) report(rule.type, text, shifts)
  }
  return problems
}

/** The problems of every resource in an organization. */
export function problems(ws: Workspace, orgId: string): Problem[] {
  const nodes = new Set(orgNodes(ws, orgId).map((n) => n.id))
  return ws.resources.filter((r) => nodes.has(r.nodeId)).flatMap((r) => problemsOf(ws, r))
}

/** The problems an assignment would add. */
export function problemsAdded(ws: Workspace, assignment: Assignment): Problem[] {
  const resource = ws.resources.find((r) => r.id === assignment.resourceId)!
  const before = new Set(problemsOf(ws, resource).map((p) => p.text))
  return problemsOf(ws, resource, [...ws.assignments, assignment]).filter((p) => !before.has(p.text))
}

/** Hours assigned to a resource between two dates, both included. */
export const hoursBetween = (ws: Workspace, resourceId: string, from: string, to: string): number =>
  hours(shiftsOf(ws, resourceId, ws.assignments)
    .filter((s) => from <= s.assignment.date && s.assignment.date <= to)
    .reduce((sum, s) => sum + s.end - s.start, 0))

/** Hours assigned to a resource in the week of a date. */
export const hoursInWeek = (ws: Workspace, resourceId: string, date: string) =>
  hoursBetween(ws, resourceId, mondayOf(date), addDays(mondayOf(date), 6))
