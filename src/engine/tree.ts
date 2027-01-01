// Operații pe arbore. Toate întorc un workspace nou, fără să-l modifice pe cel primit.

import type { TreeNode, Workspace } from './types'

/** Drumul de la rădăcină până la nod, inclusiv. */
export function pathTo(ws: Workspace, nodeId: string): TreeNode[] {
  const byId = new Map(ws.nodes.map((n) => [n.id, n]))
  const path: TreeNode[] = []
  for (let node = byId.get(nodeId); node; node = node.parentId ? byId.get(node.parentId) : undefined) {
    path.unshift(node)
  }
  return path
}

export const childrenOf = (ws: Workspace, nodeId: string) => ws.nodes.filter((n) => n.parentId === nodeId)

/** Id-ul nodului și ale tuturor nodurilor de sub el. */
export function subtreeIds(ws: Workspace, nodeId: string): Set<string> {
  const ids = new Set([nodeId])
  // Un Set parcurs cu for...of include și elementele adăugate pe parcurs.
  for (const id of ids) for (const child of childrenOf(ws, id)) ids.add(child.id)
  return ids
}

/** Șterge nodul cu tot ce e sub el. Rădăcina nu se poate șterge. */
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

/** Mută nodul sub alt părinte. Ignoră mutările care ar crea un ciclu. */
export function moveNode(ws: Workspace, nodeId: string, parentId: string): Workspace {
  const node = ws.nodes.find((n) => n.id === nodeId)
  if (!node || node.parentId === null || subtreeIds(ws, nodeId).has(parentId)) return ws
  return { ...ws, nodes: ws.nodes.map((n) => (n.id === nodeId ? { ...n, parentId } : n)) }
}
