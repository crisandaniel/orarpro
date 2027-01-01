// Module 2: what is needed, and whether enough resources are available. Each demand is checked on its own:
// one person may count for several demands, because nobody is assigned yet.

import { denialsFor } from './availability'
import { dateRange, dayOf } from './calendar'
import { orgNodes, pathTo, subtreeIds } from './tree'
import type { Demand, Resource, Slot, TreeNode, Workspace } from './types'

export type Status = 'short' | 'below-ideal' | 'ok'

export const statusOf = ({ min, ideal }: Demand, count: number): Status =>
  count < min ? 'short' : count < ideal ? 'below-ideal' : 'ok'

export interface SlotCoverage {
  slot: Slot
  /** Resources of the right kind that are free. */
  available: Resource[]
  status: Status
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

/** The slots in which something is needed on a date. None when the owner is closed or stopped. */
export function activeSlots(ws: Workspace, demand: Demand, date: string): Slot[] {
  if (demand.days.length > 0 && !demand.days.includes(dayOf(date))) return []
  const path = pathTo(ws, placeOf(ws, demand))
  const resource = ws.resources.find((r) => demand.owner.kind === 'resource' && r.id === demand.owner.id)
  return slotsFor(ws, demand).filter((s) => demand.slotIds.includes(s.id) && denialsFor(path, s, date, resource).length === 0)
}

export const demandsIn = (ws: Workspace, orgId: string): Demand[] => {
  const nodes = new Set(orgNodes(ws, orgId).map((n) => n.id))
  return ws.demands.filter((d) => nodes.has(placeOf(ws, d)))
}

export function coverage(ws: Workspace, orgId: string): DemandCoverage[] {
  return demandsIn(ws, orgId).map((demand) => {
    const people = candidates(ws, demand).map((resource) => ({ resource, path: pathTo(ws, resource.nodeId) }))

    return {
      demand,
      days: dateRange(ws.calendar.start, ws.calendar.end).map((date) => ({
        date,
        slots: activeSlots(ws, demand, date)
          .map((slot) => {
            const available = people
              .filter((p) => p.path.some((n) => n.id === slot.nodeId) && denialsFor(p.path, slot, date, p.resource).length === 0)
              .map((p) => p.resource)
            return { slot, available, status: statusOf(demand, available.length) }
          }),
      })),
    }
  })
}
