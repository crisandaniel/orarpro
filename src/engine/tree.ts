// Tree operations. They never modify the workspace they receive.

import type { ResourceType, TreeNode, Workspace } from './types'

/** The path from the root to the node, inclusive. */
export function pathTo(ws: Workspace, nodeId: string): TreeNode[] {
  const byId = new Map(ws.nodes.map((n) => [n.id, n]))
  const path: TreeNode[] = []
  for (let node = byId.get(nodeId); node; node = node.parentId ? byId.get(node.parentId) : undefined) {
    path.unshift(node)
  }
  return path
}

export const childrenOf = (ws: Workspace, nodeId: string) => ws.nodes.filter((n) => n.parentId === nodeId)

/** The ids of the node and of every node below it, in the order the tree shows them. */
export function subtreeIds(ws: Workspace, nodeId: string): Set<string> {
  return new Set([nodeId, ...childrenOf(ws, nodeId).flatMap((child) => [...subtreeIds(ws, child.id)])])
}

/** Resources belong to an organization: directly on it, or in one of its OUs. */
export const canHoldResources = (ws: Workspace, nodeId: string) => pathTo(ws, nodeId).some((n) => n.kind === 'org')

/** Removes the node and everything below it. The root cannot be removed. */
export function removeNode(ws: Workspace, nodeId: string): Workspace {
  if (ws.nodes.find((n) => n.id === nodeId)?.parentId == null) return ws
  const gone = subtreeIds(ws, nodeId)
  return {
    ...ws,
    nodes: ws.nodes.filter((n) => !gone.has(n.id)),
    slots: ws.slots.filter((s) => !gone.has(s.nodeId)),
    resourceTypes: ws.resourceTypes.filter((t) => !gone.has(t.nodeId)),
    resources: ws.resources.filter((r) => !gone.has(r.nodeId)),
  }
}

/**
 * Moves the node under another parent. Returns the same workspace if the move would create a cycle,
 * or would leave resources outside an organization or without access to their type.
 */
export function moveNode(ws: Workspace, nodeId: string, parentId: string): Workspace {
  const node = ws.nodes.find((n) => n.id === nodeId)
  const below = subtreeIds(ws, nodeId)
  if (!node || node.parentId === null || below.has(parentId)) return ws
  const moved = { ...ws, nodes: ws.nodes.map((n) => (n.id === nodeId ? { ...n, parentId } : n)) }
  const ok = ws.resources
    .filter((r) => below.has(r.nodeId))
    .every((r) => canHoldResources(moved, r.nodeId) && typesFor(moved, r.nodeId).some((t) => t.id === r.typeId))
  return ok ? moved : ws
}

/** The resource types that can be used on a node: its own and the inherited ones. */
export const typesFor = (ws: Workspace, nodeId: string) =>
  pathTo(ws, nodeId).flatMap((node) => ws.resourceTypes.filter((t) => t.nodeId === node.id))

/** The organization and its OUs, in tree order. Organizations nested inside it are left out. */
export function orgNodes(ws: Workspace, orgId: string): TreeNode[] {
  return [...subtreeIds(ws, orgId)]
    .filter((id) => pathTo(ws, id).findLast((n) => n.kind === 'org')?.id === orgId)
    .map((id) => ws.nodes.find((n) => n.id === id)!)
}

/** Every type used in an organization: inherited, its own, and those defined in its OUs. */
export function typesInOrg(ws: Workspace, orgId: string): ResourceType[] {
  const inOus = new Set(orgNodes(ws, orgId).map((n) => n.id).filter((id) => id !== orgId))
  return [...typesFor(ws, orgId), ...ws.resourceTypes.filter((t) => inOus.has(t.nodeId))]
}

/** Where in the organization a resource of this type may be placed. */
export const placesFor = (ws: Workspace, orgId: string, typeId: string) =>
  orgNodes(ws, orgId).filter((n) => typesFor(ws, n.id).some((t) => t.id === typeId))
