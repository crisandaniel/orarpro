import type { Rule, Workspace } from './types'

const idsOf = (items: { id: string }[]) => new Set(items.map((i) => i.id))

/** Drops what points to things that were deleted. Runs after every change. */
export function cleanUp(ws: Workspace): Workspace {
  const [nodes, resources, slots, types] = [idsOf(ws.nodes), idsOf(ws.resources), idsOf(ws.slots), idsOf(ws.resourceTypes)]

  const demands = ws.demands
    .filter((d) => types.has(d.typeId) && (d.owner.kind === 'node' ? nodes : resources).has(d.owner.id))
    .map((d) => (d.slotIds.every((id) => slots.has(id)) ? d : { ...d, slotIds: d.slotIds.filter((id) => slots.has(id)) }))
    .filter((d) => d.slotIds.length > 0)
  // Shared demand counts people assigned elsewhere, so nobody is assigned to it directly.
  const demandIds = idsOf(demands.filter((d) => !d.shared))

  const alive = (rule: Rule) => rule.type === 'deny' || rule.typeId === undefined || types.has(rule.typeId)
  return {
    ...ws,
    nodes: ws.nodes.map((n) => (n.rules.every(alive) ? n : { ...n, rules: n.rules.filter(alive) })),
    demands,
    assignments: ws.assignments.filter((a) => demandIds.has(a.demandId) && resources.has(a.resourceId) && slots.has(a.slotId)),
  }
}
