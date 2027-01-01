// Module 2: what is needed, and whether enough resources are available. Each demand is checked on its own:
// one person may count for several demands, because nobody is assigned yet.

import { denialsFor } from './availability'
import { dateRange, dayOf } from './calendar'
import { orgNodes, pathTo, subtreeIds } from './tree'
import type { Demand, Resource, Slot, TreeNode, Workspace } from './types'

export interface SlotCoverage {
  slot: Slot
  /** Resources of the right kind that are free. */
  available: Resource[]
  status: 'short' | 'below-ideal' | 'ok'
}

export interface DemandCoverage {
  demand: Demand
  /** Only the slots where something is needed. */
  days: { date: string; slots: SlotCoverage[] }[]
}

/** The node a demand belongs to: its owner, or the place of the resource that owns it. */
export const placeOf = (ws: Workspace, { owner }: Pick<Demand, 'owner'>) =>
  owner.kind === 'node' ? owner.id : ws.resources.find((r) => r.id === owner.id)!.nodeId

const organizationOf = (ws: Workspace, nodeId: string): TreeNode => pathTo(ws, nodeId).findLast((n) => n.kind === 'org')!

/** The slots a demand can use: those of its place and the inherited ones. */
export function slotsFor(ws: Workspace, demand: Pick<Demand, 'owner'>): Slot[] {
  const path = new Set(pathTo(ws, placeOf(ws, demand)).map((n) => n.id))
  return ws.slots.filter((s) => path.has(s.nodeId)).sort((a, b) => a.start.localeCompare(b.start))
}

/** Every resource of the right kind, free or not. */
export function candidates(ws: Workspace, demand: Demand): Resource[] {
  const { owner, typeId, tags } = demand
  const scope = owner.kind === 'node'
    ? subtreeIds(ws, owner.id)
    : new Set(orgNodes(ws, organizationOf(ws, placeOf(ws, demand)).id).map((n) => n.id))
  return ws.resources.filter((r) =>
    r.typeId === typeId && r.id !== owner.id && scope.has(r.nodeId) &&
    Object.entries(tags).every(([key, accepted]) => r.tags[key].some((v) => accepted.includes(v))))
}

export const demandsIn = (ws: Workspace, orgId: string): Demand[] => {
  const nodes = new Set(orgNodes(ws, orgId).map((n) => n.id))
  return ws.demands.filter((d) => nodes.has(placeOf(ws, d)))
}

export function coverage(ws: Workspace, orgId: string): DemandCoverage[] {
  return demandsIn(ws, orgId).map((demand) => {
    const path = pathTo(ws, placeOf(ws, demand))
    const ownerResource = ws.resources.find((r) => demand.owner.kind === 'resource' && r.id === demand.owner.id)
    const slots = slotsFor(ws, demand).filter((s) => demand.slotIds.includes(s.id))
    const people = candidates(ws, demand).map((resource) => ({ resource, path: pathTo(ws, resource.nodeId) }))

    return {
      demand,
      days: dateRange(ws.calendar.start, ws.calendar.end).map((date) => ({
        date,
        slots: demand.days.length > 0 && !demand.days.includes(dayOf(date)) ? [] : slots
          // Closed, or the machine is stopped: nothing is needed.
          .filter((slot) => denialsFor(path, slot, date, ownerResource).length === 0)
          .map((slot) => {
            const available = people
              .filter((p) => p.path.some((n) => n.id === slot.nodeId) && denialsFor(p.path, slot, date, p.resource).length === 0)
              .map((p) => p.resource)
            const status = available.length < demand.min ? 'short' as const : available.length < demand.ideal ? 'below-ideal' as const : 'ok' as const
            return { slot, available, status }
          }),
      })),
    }
  })
}

/** Drops what points to things that were deleted: whole demands, or just the slots that are gone. */
export function cleanDemands(ws: Workspace): Workspace {
  const nodes = new Set(ws.nodes.map((n) => n.id))
  const resources = new Set(ws.resources.map((r) => r.id))
  const slots = new Set(ws.slots.map((s) => s.id))
  const types = new Set(ws.resourceTypes.map((t) => t.id))
  const demands = ws.demands
    .filter((d) => types.has(d.typeId) && (d.owner.kind === 'node' ? nodes : resources).has(d.owner.id))
    .map((d) => (d.slotIds.every((id) => slots.has(id)) ? d : { ...d, slotIds: d.slotIds.filter((id) => slots.has(id)) }))
    .filter((d) => d.slotIds.length > 0)
  return { ...ws, demands }
}
