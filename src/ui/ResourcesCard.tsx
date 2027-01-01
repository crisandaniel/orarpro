import { useState } from 'react'
import { defaultTags, tagsError } from '../engine/resourceTypes'
import { canHoldResources, pathTo, subtreeIds, typesFor } from '../engine/tree'
import type { Resource, TagDef, TreeNode, Workspace } from '../engine/types'
import { Field } from './Field'
import { RuleEditor } from './RuleEditor'
import { newId } from './storage'

interface Props {
  ws: Workspace
  node: TreeNode
  onChange: (ws: Workspace) => void
  onSelect: (id: string) => void
}

export function ResourcesCard({ ws, node, onChange, onSelect }: Props) {
  const canHold = canHoldResources(ws, node.id)
  const types = typesFor(ws, node.id)
  const resources = ws.resources.filter((r) => r.nodeId === node.id)

  // Inside an organization: its OUs. Above it: the organizations.
  const depth = pathTo(ws, node.id).length
  const links = [...subtreeIds(ws, node.id)]
    .map((id) => ws.nodes.find((n) => n.id === id)!)
    .filter((n) => n.id !== node.id && (canHold || n.kind === 'org'))

  const patch = (id: string, change: Partial<Resource>) =>
    onChange({ ...ws, resources: ws.resources.map((r) => (r.id === id ? { ...r, ...change } : r)) })

  return (
    <section className="card">
      <h2>Resources</h2>
      {resources.map((resource) => {
        const type = types.find((t) => t.id === resource.typeId)!
        return (
          <div key={resource.id} className="item">
            <div className="item-head">
              <Field label="Resource name" value={resource.name} onSave={(name) => patch(resource.id, { name })} />
              <small>{type.name}</small>
              <button
                className="icon" aria-label={`Delete resource ${resource.name}`}
                onClick={() => onChange({ ...ws, resources: ws.resources.filter((r) => r.id !== resource.id) })}
              >×</button>
            </div>
            <div className="tag-inputs">
              {type.tags.map((tag) => (
                <TagInput
                  key={tag.key} owner={resource.name} tag={tag} values={resource.tags[tag.key]}
                  // A saved resource always keeps at least one value.
                  onChange={(values) => values.length > 0 && patch(resource.id, { tags: { ...resource.tags, [tag.key]: values } })}
                />
              ))}
            </div>
            <RuleEditor owner={resource.name} rules={resource.rules} onChange={(rules) => patch(resource.id, { rules })} />
          </div>
        )
      })}
      {canHold && types.length > 0 && (
        <NewResource ws={ws} node={node} onAdd={(resource) => onChange({ ...ws, resources: [...ws.resources, resource] })} />
      )}
      {canHold && types.length === 0 && <p className="empty">Add a resource type first (e.g. Teacher), then add resources of that type.</p>}
      {links.length > 0 && (
        <ul className="ou-links">
          {links.map((link) => {
            const inside = canHold ? new Set([link.id]) : subtreeIds(ws, link.id)
            return (
              <li key={link.id}>
                <button onClick={() => onSelect(link.id)}>
                  {pathTo(ws, link.id).slice(depth).map((n) => n.name).join(' / ')}
                  <small>{ws.resources.filter((r) => inside.has(r.nodeId)).length}</small>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {!canHold && links.length === 0 && <p className="empty">Resources belong to an organization. Add one first.</p>}
    </section>
  )
}

function NewResource({ ws, node, onAdd }: { ws: Workspace; node: TreeNode; onAdd: (resource: Resource) => void }) {
  const types = typesFor(ws, node.id)
  const [name, setName] = useState('')
  const [typeId, setTypeId] = useState('')
  const [picked, setPicked] = useState<Resource['tags']>({})

  const type = types.find((t) => t.id === typeId) ?? types[0]
  // Only keep picks that still exist, in case the type was edited meanwhile.
  const tags = Object.fromEntries(Object.entries(defaultTags(type)).map(([key, fallback]) => {
    const valid = (picked[key] ?? fallback).filter((v) => type.tags.find((t) => t.key === key)!.values.includes(v))
    return [key, valid]
  }))
  const error = tagsError(type, tags)

  return (
    <form className="new-resource" onSubmit={(e) => {
      e.preventDefault()
      if (!name.trim() || error) return
      onAdd({ id: newId(), nodeId: node.id, typeId: type.id, name: name.trim(), tags, rules: [] })
      setName('')
      setPicked({})
    }}>
      <div className="add">
        <select aria-label="New resource type" value={type.id} onChange={(e) => { setTypeId(e.target.value); setPicked({}) }}>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <input aria-label="New resource name" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      {type.tags.length > 0 && (
        <div className="tag-inputs">
          {type.tags.map((tag) => (
            <TagInput key={tag.key} owner="new resource" tag={tag} values={tags[tag.key]} onChange={(values) => setPicked({ ...tags, [tag.key]: values })} />
          ))}
        </div>
      )}
      <div className="actions">
        <button className="primary" disabled={!name.trim() || error !== null}>Add {type.name}</button>
        {name.trim() && error && <small>{error}</small>}
      </div>
    </form>
  )
}

function TagInput({ owner, tag, values, onChange }: { owner: string; tag: TagDef; values: string[]; onChange: (values: string[]) => void }) {
  if (!tag.multiple) {
    return (
      <label>
        {tag.key}
        <select aria-label={`${tag.key} of ${owner}`} value={values[0] ?? ''} onChange={(e) => onChange([e.target.value])}>
          {values.length === 0 && <option value="" disabled>choose…</option>}
          {tag.values.map((v) => <option key={v}>{v}</option>)}
        </select>
      </label>
    )
  }
  return (
    <div className="multi" role="group" aria-label={`${tag.key} of ${owner}`}>
      {tag.key}
      {tag.values.map((v) => (
        <button
          key={v} type="button" aria-pressed={values.includes(v)}
          // Keeps the order from the type, whatever the order of the clicks.
          onClick={() => onChange(tag.values.filter((x) => (x === v ? !values.includes(v) : values.includes(x))))}
        >{v}</button>
      ))}
    </div>
  )
}
