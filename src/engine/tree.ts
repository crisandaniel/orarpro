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

/** The ids of the node and of every node below it. */
export function subtreeIds(ws: Workspace, nodeId: string): Set<string> {
  const ids = new Set([nodeId])
  // Iterating a Set with for...of also visits items added along the way.
  for (const id of ids) for (const child of childrenOf(ws, id)) ids.add(child.id)
  return ids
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
