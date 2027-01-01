// Module 1: who is available and when. No solver, only rules.

import { dateRange } from './calendar'
import { blocks, describeRule } from './rules'
import { pathTo, subtreeIds } from './tree'
import type { Resource, Rule, Slot, TreeNode, Workspace } from './types'

export interface Denial {
  ruleId: string
  source: { kind: 'node' | 'slot' | 'resource'; id: string; name: string }
  text: string
}

/** Every rule that blocks a node, or a resource on it, in a slot on a date. From the top down. */
export function denialsFor(path: TreeNode[], slot: Slot, date: string, resource?: Resource): Denial[] {
  const sources: { source: Denial['source']; rules: Rule[] }[] = [
    ...path.map((n) => ({ source: { kind: 'node' as const, id: n.id, name: n.name }, rules: n.rules })),
    { source: { kind: 'slot', id: slot.id, name: slot.name }, rules: slot.rules },
  ]
  if (resource) sources.push({ source: { kind: 'resource', id: resource.id, name: resource.name }, rules: resource.rules })
  return sources.flatMap(({ source, rules }) =>
    rules
      .filter((rule) => blocks(rule, { date, slot }))
      .map((rule) => ({ ruleId: rule.id, source, text: describeRule(rule) })),
  )
}

export interface SlotAvailability {
  slot: Slot
  /** Empty = available. Otherwise, every blocking rule, from the top down. */
  denials: Denial[]
}

export interface ResourceAvailability {
  resource: Resource
  days: { date: string; slots: SlotAvailability[] }[]
}

/** Availability of every resource under a node, in tree order. A single deny is enough to block. */
export function availability(ws: Workspace, nodeId: string): ResourceAvailability[] {
  const resources = [...subtreeIds(ws, nodeId)].flatMap((id) => ws.resources.filter((r) => r.nodeId === id))
  const dates = dateRange(ws.calendar.start, ws.calendar.end)

  return resources.map((resource) => {
    const path = pathTo(ws, resource.nodeId)
    const slots = path
      .flatMap((node) => ws.slots.filter((s) => s.nodeId === node.id))
      .sort((a, b) => a.start.localeCompare(b.start))

    return {
      resource,
      days: dates.map((date) => ({
        date,
        slots: slots.map((slot) => ({ slot, denials: denialsFor(path, slot, date, resource) })),
      })),
    }
  })
}
