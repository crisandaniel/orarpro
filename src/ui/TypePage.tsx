import { useState } from 'react'
import { defaultTags, demandsOf, resourcesOf, tagsError } from '../engine/resourceTypes'
import { describeRule } from '../engine/rules'
import { orgNodes, placesFor } from '../engine/tree'
import type { Resource, ResourceType, TreeNode, Workspace } from '../engine/types'
import { Field } from './Field'
import { RuleEditor } from './RuleEditor'
import { newId } from './storage'
import { TagInput } from './TagInput'
import { TypeTags } from './TypeTags'

interface Props {
  ws: Workspace
  org: TreeNode
  type: ResourceType
  onChange: (ws: Workspace) => void
}

/** Everything about one type in an organization: its resources and its tags. */
export function TypePage({ ws, org, type, onChange }: Props) {
  const [openId, setOpenId] = useState<string | null>(null)
  const places = placesFor(ws, org.id, type.id)
  const resources = resourcesOf(ws, type.id).filter((r) => places.some((n) => n.id === r.nodeId))
  const used = resourcesOf(ws, type.id).length + demandsOf(ws, type.id).length
  const definedOn = ws.nodes.find((n) => n.id === type.nodeId)!
  const isShared = !orgNodes(ws, org.id).some((n) => n.id === type.nodeId)

  const patch = (id: string, change: Partial<Resource>) =>
    onChange({ ...ws, resources: ws.resources.map((r) => (r.id === id ? { ...r, ...change } : r)) })

  return (
    <>
      <section className="card">
        <div className="node-head">
          <Field
            className="title" label="Type name" value={type.name}
            onSave={(name) => onChange({ ...ws, resourceTypes: ws.resourceTypes.map((t) => (t.id === type.id ? { ...t, name } : t)) })}
          />
          <button
            className="danger" disabled={used > 0} title={used > 0 ? 'Delete its resources and demand first' : undefined}
            onClick={() => onChange({ ...ws, resourceTypes: ws.resourceTypes.filter((t) => t.id !== type.id) })}
          >Delete type</button>
        </div>
        {isShared && <p className="empty">Defined on {definedOn.name}. Changing the type or its tags affects every organization below it.</p>}
        <NewResource type={type} places={places} onAdd={(resource) => onChange({ ...ws, resources: [...ws.resources, resource] })} />
      </section>

      {resources.length > 0 && (
        <section className="card resource-list">
          {resources.map((resource) => resource.id !== openId ? (
            <button key={resource.id} className="resource-row" aria-label={`Edit ${resource.name}`} onClick={() => setOpenId(resource.id)}>
              <strong>{resource.name}</strong>
              <span>{type.tags.map((tag) => resource.tags[tag.key].join(', ')).join(' · ')}</span>
              {places.length > 1 && <span>{places.find((n) => n.id === resource.nodeId)!.name}</span>}
              <span className="rule-text">{resource.rules.map((r) => describeRule(r)).join('; ')}</span>
            </button>
          ) : (
            <div key={resource.id} className="resource-editor">
              <div className="item-head">
                <Field label="Resource name" value={resource.name} onSave={(name) => patch(resource.id, { name })} />
                <button
                  className="danger" aria-label={`Delete resource ${resource.name}`}
                  onClick={() => onChange({ ...ws, resources: ws.resources.filter((r) => r.id !== resource.id) })}
                >Delete</button>
                <button onClick={() => setOpenId(null)}>Done</button>
              </div>
              <div className="tag-inputs">
                {type.tags.map((tag) => (
                  <TagInput
                    key={tag.key} owner={resource.name} tag={tag} values={resource.tags[tag.key]}
                    // A saved resource always keeps at least one value.
                    onChange={(values) => values.length > 0 && patch(resource.id, { tags: { ...resource.tags, [tag.key]: values } })}
                  />
                ))}
                <PlaceInput owner={resource.name} places={places} value={resource.nodeId} onChange={(nodeId) => patch(resource.id, { nodeId })} />
              </div>
              <RuleEditor owner={resource.name} rules={resource.rules} limits onChange={(rules) => patch(resource.id, { rules })} />
            </div>
          ))}
        </section>
      )}

      <TypeTags ws={ws} type={type} onChange={onChange} />
    </>
  )
}

function NewResource({ type, places, onAdd }: { type: ResourceType; places: TreeNode[]; onAdd: (resource: Resource) => void }) {
  const [name, setName] = useState('')
  const [picked, setPicked] = useState<Resource['tags']>({})
  const [place, setPlace] = useState('')

  // Only keep picks that still exist, in case the type was edited meanwhile.
  const tags = Object.fromEntries(Object.entries(defaultTags(type)).map(([key, fallback]) => {
    const accepted = type.tags.find((t) => t.key === key)!.values
    return [key, (picked[key] ?? fallback).filter((v) => accepted.includes(v))]
  }))
  const error = tagsError(type, tags)
  const nodeId = places.some((n) => n.id === place) ? place : places[0].id

  return (
    <form className="new-resource" onSubmit={(e) => {
      e.preventDefault()
      if (!name.trim() || error) return
      onAdd({ id: newId(), nodeId, typeId: type.id, name: name.trim(), tags, rules: [] })
      setName('')
      setPicked({})
    }}>
      <div className="add">
        <input aria-label="New resource name" placeholder={`New ${type.name}: name`} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="primary" disabled={!name.trim() || error !== null}>Add {type.name}</button>
      </div>
      <div className="tag-inputs">
        {type.tags.map((tag) => (
          <TagInput key={tag.key} owner="new resource" tag={tag} values={tags[tag.key]} onChange={(values) => setPicked({ ...tags, [tag.key]: values })} />
        ))}
        <PlaceInput owner="new resource" places={places} value={nodeId} onChange={setPlace} />
      </div>
      {name.trim() && error && <small>{error}</small>}
    </form>
  )
}

/** Organization or OU. Hidden when there is nothing to choose. */
function PlaceInput({ owner, places, value, onChange }: { owner: string; places: TreeNode[]; value: string; onChange: (nodeId: string) => void }) {
  if (places.length < 2) return null
  return (
    <label>
      in
      <select aria-label={`Place of ${owner}`} value={value} onChange={(e) => onChange(e.target.value)}>
        {places.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
      </select>
    </label>
  )
}
