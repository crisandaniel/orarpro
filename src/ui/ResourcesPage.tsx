import { useState } from 'react'
import { orgNodes, typesInOrg } from '../engine/tree'
import type { TreeNode, Workspace } from '../engine/types'
import { newId } from './storage'

interface Props {
  ws: Workspace
  org: TreeNode
  onChange: (ws: Workspace) => void
  onOpenType: (typeId: string) => void
}

/** The resource types of an organization. */
export function ResourcesPage({ ws, org, onChange, onOpenType }: Props) {
  const [name, setName] = useState('')
  const inside = new Set(orgNodes(ws, org.id).map((n) => n.id))
  const types = typesInOrg(ws, org.id)

  function add() {
    if (!name.trim()) return
    const id = newId()
    onChange({ ...ws, resourceTypes: [...ws.resourceTypes, { id, nodeId: org.id, name: name.trim(), tags: [] }] })
    onOpenType(id)
  }

  return (
    <section className="card">
      <h1>Resources</h1>
      {types.length === 0 && <p className="empty">Start with a type: what kind of people, rooms or equipment do you schedule?</p>}
      <ul className="type-links">
        {types.map((type) => (
          <li key={type.id}>
            <button onClick={() => onOpenType(type.id)}>
              <span><strong>{type.name}</strong> <small>{type.tags.map((t) => t.key).join(', ')}</small></span>
              <small>{ws.resources.filter((r) => r.typeId === type.id && inside.has(r.nodeId)).length}</small>
            </button>
          </li>
        ))}
      </ul>
      <form className="add" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input aria-label="New type name" placeholder="New type, e.g. Teacher" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="primary" disabled={!name.trim()}>Add type</button>
      </form>
    </section>
  )
}
