import { typesInOrg } from '../engine/tree'
import type { Workspace } from '../engine/types'

/** The page shown for a node. Everything except "overview" exists only on organizations. */
export type Section = { page: 'overview' } | { page: 'resources' } | { page: 'type'; typeId: string } | { page: 'slots' }

export interface Location {
  nodeId: string
  section: Section
}

export const overview = (nodeId: string): Location => ({ nodeId, section: { page: 'overview' } })

export const sameLocation = (a: Location, b: Location) => JSON.stringify(a) === JSON.stringify(b)

/** Falls back to the closest page that still exists, e.g. after a delete or an import. */
export function resolve(ws: Workspace, { nodeId, section }: Location): Location {
  const node = ws.nodes.find((n) => n.id === nodeId)
  if (!node) return overview(ws.nodes.find((n) => n.parentId === null)!.id)
  if (section.page !== 'overview' && node.kind !== 'org') return overview(nodeId)
  if (section.page === 'type' && !typesInOrg(ws, nodeId).some((t) => t.id === section.typeId)) {
    return { nodeId, section: { page: 'resources' } }
  }
  return { nodeId, section }
}
