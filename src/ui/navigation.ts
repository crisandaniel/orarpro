import { pathTo, subtreeIds, typesInOrg } from '../engine/tree'
import type { TreeNode, Workspace } from '../engine/types'

/** The page shown for a node. Everything except "overview" exists only on organizations. */
export type Section = { page: 'overview' } | { page: 'resources' } | { page: 'type'; typeId: string } | { page: 'slots' } | { page: 'demand' } | { page: 'schedule' }

export interface Location {
  nodeId: string
  section: Section
}

export const overview = (nodeId: string): Location => ({ nodeId, section: { page: 'overview' } })

export const sameLocation = (a: Location, b: Location) => JSON.stringify(a) === JSON.stringify(b)

/** What the sidebar can be filtered by: the root, the organizations and the OUs above them, in tree order. */
export function scopes(ws: Workspace): { node: TreeNode; depth: number }[] {
  const root = ws.nodes.find((n) => n.parentId === null)!
  return [...subtreeIds(ws, root.id)]
    .map((id) => pathTo(ws, id))
    .filter((path) => !path.slice(0, -1).some((n) => n.kind === 'org'))
    .map((path) => ({ node: path.at(-1)!, depth: path.length - 1 }))
}

/** The chosen filter, or the closest one that contains the current page if that is outside it. */
export function resolveScope(ws: Workspace, scopeId: string, nodeId: string): TreeNode {
  const path = pathTo(ws, nodeId)
  const allowed = new Set(scopes(ws).map((s) => s.node.id))
  return path.find((n) => n.id === scopeId && allowed.has(n.id)) ?? path.findLast((n) => allowed.has(n.id))!
}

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
