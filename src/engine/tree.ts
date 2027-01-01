// Tree operations. They never modify the workspace they receive.

import type { TreeNode, Workspace } from './types'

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

/** Resources are defined in the OUs of an organization, not on the organization or above it. */
export function canHoldResources(ws: Workspace, nodeId: string): boolean {
  const path = pathTo(ws, nodeId)
  return path.at(-1)?.kind === 'ou' && path.some((n) => n.kind === 'org')
}

/** Removes the node and everything below it. The root cannot be removed. */
export function removeNode(ws: Workspace, nodeId: string): Workspace {
  if (ws.nodes.find((n) => n.id === nodeId)?.parentId == null) return ws
  const gone = subtreeIds(ws, nodeId)
  return {
    ...ws,
    nodes: ws.nodes.filter((n) => !gone.has(n.id)),
    slots: ws.slots.filter((s) => !gone.has(s.nodeId)),
    resources: ws.resources.filter((r) => !gone.has(r.nodeId)),
  }
}

/** Moves the node under another parent. Ignores moves that would create a cycle. */
export function moveNode(ws: Workspace, nodeId: string, parentId: string): Workspace {
  const node = ws.nodes.find((n) => n.id === nodeId)
  if (!node || node.parentId === null || subtreeIds(ws, nodeId).has(parentId)) return ws
  return { ...ws, nodes: ws.nodes.map((n) => (n.id === nodeId ? { ...n, parentId } : n)) }
}
