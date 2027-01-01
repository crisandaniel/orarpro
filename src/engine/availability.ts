// Modulul 1: cine e disponibil și când. Fără solver, doar reguli.

import { dateRange } from './calendar'
import { blocks, describeRule } from './rules'
import { pathTo, subtreeIds } from './tree'
import type { Resource, Rule, Slot, Workspace } from './types'

export interface Denial {
  ruleId: string
  source: { kind: 'node' | 'slot' | 'resource'; id: string; name: string }
  text: string
}

export interface SlotAvailability {
  slot: Slot
  /** Gol = disponibil. Altfel, toate regulile care blochează, de sus în jos. */
  denials: Denial[]
}

export interface ResourceAvailability {
  resource: Resource
  days: { date: string; slots: SlotAvailability[] }[]
}

/** Disponibilitatea tuturor resurselor de sub un nod. Un singur deny e de ajuns ca să blocheze. */
export function availability(ws: Workspace, nodeId: string): ResourceAvailability[] {
  const scope = subtreeIds(ws, nodeId)
  const dates = dateRange(ws.calendar.start, ws.calendar.end)

  return ws.resources.filter((r) => scope.has(r.nodeId)).map((resource) => {
    const path = pathTo(ws, resource.nodeId)
    const slots = path
      .flatMap((node) => ws.slots.filter((s) => s.nodeId === node.id))
      .sort((a, b) => a.start.localeCompare(b.start))

    return {
      resource,
      days: dates.map((date) => ({
        date,
        slots: slots.map((slot) => {
          const sources: { source: Denial['source']; rules: Rule[] }[] = [
            ...path.map((n) => ({ source: { kind: 'node' as const, id: n.id, name: n.name }, rules: n.rules })),
            { source: { kind: 'slot', id: slot.id, name: slot.name }, rules: slot.rules },
            { source: { kind: 'resource', id: resource.id, name: resource.name }, rules: resource.rules },
          ]
          return {
            slot,
            denials: sources.flatMap(({ source, rules }) =>
              rules
                .filter((rule) => blocks(rule, { date, slot }))
                .map((rule) => ({ ruleId: rule.id, source, text: describeRule(rule) })),
            ),
          }
        }),
      })),
    }
  })
}
