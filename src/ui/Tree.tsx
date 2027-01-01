import { childrenOf } from '../engine/tree'
import type { TreeNode, Workspace } from '../engine/types'

interface Props {
  ws: Workspace
  node: TreeNode
  selectedId: string
  onSelect: (id: string) => void
}

export function Tree({ ws, node, selectedId, onSelect }: Props) {
  const children = childrenOf(ws, node.id)
  return (
    <li>
      <button
        className={`tree-node ${node.kind}`}
        aria-current={node.id === selectedId || undefined}
        onClick={() => onSelect(node.id)}
      >
        <span className="tree-name">{node.name}</span>
        {node.rules.length > 0 && <span className="count" title="Reguli definite aici">{node.rules.length}</span>}
      </button>
      {children.length > 0 && (
        <ul>
          {children.map((child) => <Tree key={child.id} ws={ws} node={child} selectedId={selectedId} onSelect={onSelect} />)}
        </ul>
      )}
    </li>
  )
}
