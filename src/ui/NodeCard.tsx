import { describeRule } from '../engine/rules'
import { moveNode, pathTo, removeNode, subtreeIds, typesFor } from '../engine/tree'
import type { TreeNode, Workspace } from '../engine/types'
import { Field } from './Field'
import { RuleEditor } from './RuleEditor'
import { newId } from './storage'

interface Props {
  ws: Workspace
  node: TreeNode
  onChange: (ws: Workspace) => void
  onSelect: (id: string) => void
}

/** Name, position in the tree and rules of a node. */
export function NodeCard({ ws, node, onChange, onSelect }: Props) {
  const inherited = pathTo(ws, node.id).slice(0, -1).flatMap((from) => from.rules.map((rule) => ({ rule, from })))
  const below = subtreeIds(ws, node.id)

  // Everything a limit here could apply to: the types of this node and of everything below it.
  const types = [...typesFor(ws, node.id), ...ws.resourceTypes.filter((t) => t.nodeId !== node.id && below.has(t.nodeId))]

  const patch = (change: Partial<TreeNode>) =>
    onChange({ ...ws, nodes: ws.nodes.map((n) => (n.id === node.id ? { ...n, ...change } : n)) })

  function addNode(kind: 'ou' | 'org') {
    const id = newId()
    const name = kind === 'ou' ? 'New OU' : 'New organization'
    onChange({ ...ws, nodes: [...ws.nodes, { id, parentId: node.id, kind, name, rules: [] }] })
    onSelect(id)
  }

  function remove() {
    const lost = ws.resources.filter((r) => below.has(r.nodeId)).length
    if (!window.confirm(`Delete "${node.name}", including ${below.size - 1} nodes and ${lost} resources below it?`)) return
    onChange(removeNode(ws, node.id))
    onSelect(node.parentId!)
  }

  return (
    <section className="card">
      <div className="node-head">
        <Field className="title" label="Node name" value={node.name} onSave={(name) => patch({ name })} />
        <div className="actions">
          <button onClick={() => addNode('ou')}>+ OU</button>
          <button onClick={() => addNode('org')}>+ Organization</button>
          {node.parentId && <button className="danger" onClick={remove}>Delete</button>}
        </div>
      </div>
      {node.parentId && (
        <label className="parent">
          Under
          <select value={node.parentId} onChange={(e) => onChange(moveNode(ws, node.id, e.target.value))}>
            {ws.nodes.filter((n) => moveNode(ws, node.id, n.id) !== ws).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
        </label>
      )}
      <h2>Rules</h2>
      {inherited.length > 0 && (
        <div className="rules">
          {inherited.map(({ rule, from }) => (
            <span key={`${from.id}-${rule.id}`} className="chip">{describeRule(rule, ws.resourceTypes)} <small>from {from.name}</small></span>
          ))}
        </div>
      )}
      <RuleEditor owner={node.name} rules={node.rules} limits types={types} onChange={(rules) => patch({ rules })} />
    </section>
  )
}
