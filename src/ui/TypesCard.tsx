import { useState } from 'react'
import {
  addTag, addValue, removeTag, removeValue, renameTag, replaceValue, resourcesOf, resourcesWith, setTagOptions,
} from '../engine/resourceTypes'
import { typesFor } from '../engine/tree'
import type { ResourceType, TagDef, TreeNode, Workspace } from '../engine/types'
import { Field } from './Field'
import { newId } from './storage'

interface CardProps {
  ws: Workspace
  node: TreeNode
  onChange: (ws: Workspace) => void
}

export function TypesCard({ ws, node, onChange }: CardProps) {
  const [name, setName] = useState('')
  const inherited = typesFor(ws, node.id).filter((t) => t.nodeId !== node.id)
  const types = ws.resourceTypes.filter((t) => t.nodeId === node.id)

  function add() {
    if (!name.trim()) return
    onChange({ ...ws, resourceTypes: [...ws.resourceTypes, { id: newId(), nodeId: node.id, name: name.trim(), tags: [] }] })
    setName('')
  }

  return (
    <section className="card">
      <h2>Resource types</h2>
      {inherited.map((type) => (
        <p key={type.id} className="inherited-item">
          {type.name} <small>from {ws.nodes.find((n) => n.id === type.nodeId)?.name}</small>
        </p>
      ))}
      {types.map((type) => <TypeItem key={type.id} ws={ws} type={type} onChange={onChange} />)}
      <form className="add" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input aria-label="New type name" placeholder="e.g. Teacher" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="primary" disabled={!name.trim()}>Add type</button>
      </form>
    </section>
  )
}

interface TypeProps {
  ws: Workspace
  type: ResourceType
  onChange: (ws: Workspace) => void
}

function TypeItem({ ws, type, onChange }: TypeProps) {
  const [adding, setAdding] = useState(false)
  const used = resourcesOf(ws, type.id).length

  return (
    <div className="item">
      <div className="item-head">
        <Field
          label="Type name" value={type.name}
          onSave={(name) => onChange({ ...ws, resourceTypes: ws.resourceTypes.map((t) => (t.id === type.id ? { ...t, name } : t)) })}
        />
        <small>{used} {used === 1 ? 'resource' : 'resources'}</small>
        <button
          className="icon" aria-label={`Delete type ${type.name}`} disabled={used > 0}
          title={used > 0 ? 'Delete its resources first' : undefined}
          onClick={() => onChange({ ...ws, resourceTypes: ws.resourceTypes.filter((t) => t.id !== type.id) })}
        >×</button>
      </div>
      {type.tags.map((tag) => <TagItem key={tag.key} ws={ws} type={type} tag={tag} onChange={onChange} />)}
      {adding
        ? <NewTag type={type} needsDefault={used > 0} onCancel={() => setAdding(false)} onAdd={(tag) => { onChange(addTag(ws, type.id, tag)); setAdding(false) }} />
        : <div><button className="small" onClick={() => setAdding(true)}>+ Tag</button></div>}
    </div>
  )
}

function TagItem({ ws, type, tag, onChange }: TypeProps & { tag: TagDef }) {
  const [removing, setRemoving] = useState<string | null>(null)
  const [replacement, setReplacement] = useState('')
  const label = `${type.name} ${tag.key}`
  const used = resourcesOf(ws, type.id).length
  const severalInUse = resourcesOf(ws, type.id).some((r) => r.tags[tag.key].length > 1)

  function startRemoving(value: string) {
    if (resourcesWith(ws, type.id, tag.key, value).length === 0) return onChange(removeValue(ws, type.id, tag.key, value))
    setRemoving(value)
    setReplacement('')
  }

  return (
    <div className="tag-def">
      <div className="tag-head">
        <Field
          label={`Tag name: ${label}`} value={tag.key}
          onSave={(key) => {
            if (type.tags.some((t) => t.key === key)) return false
            onChange(renameTag(ws, type.id, tag.key, key))
          }}
        />
        <label>
          default
          <select
            aria-label={`Default for ${label}`} value={tag.default ?? ''}
            onChange={(e) => onChange(setTagOptions(ws, type.id, tag.key, { default: e.target.value || null }))}
          >
            <option value="">none</option>
            {tag.values.map((v) => <option key={v}>{v}</option>)}
          </select>
        </label>
        <label title={severalInUse ? 'Some resources have several values' : undefined}>
          <input
            type="checkbox" checked={tag.multiple} disabled={severalInUse}
            onChange={(e) => onChange(setTagOptions(ws, type.id, tag.key, { multiple: e.target.checked }))}
          />
          several values
        </label>
        <button
          className="icon" aria-label={`Delete tag ${label}`}
          onClick={() => (used === 0 || window.confirm(`Delete "${tag.key}" from ${type.name} and from its ${used} resources?`)) && onChange(removeTag(ws, type.id, tag.key))}
        >×</button>
      </div>
      <div className="rules">
        {tag.values.map((value) => (
          <span key={value} className="chip value">
            <Field
              label={`Value: ${label} ${value}`} value={value}
              onSave={(next) => {
                if (tag.values.includes(next)) return false
                onChange(replaceValue(ws, type.id, tag.key, value, next))
              }}
            />
            {tag.values.length > 1 && <button aria-label={`Delete value ${value} from ${label}`} onClick={() => startRemoving(value)}>×</button>}
          </span>
        ))}
        <ValueInput label={`New value for ${label}`} taken={tag.values} onAdd={(value) => onChange(addValue(ws, type.id, tag.key, value))} />
      </div>
      {removing !== null && tag.values.includes(removing) && (
        <form className="replace" onSubmit={(e) => {
          e.preventDefault()
          if (!replacement) return
          onChange(replaceValue(ws, type.id, tag.key, removing, replacement))
          setRemoving(null)
        }}>
          <span>“{removing}” is used by {resourcesWith(ws, type.id, tag.key, removing).length}. Replace with</span>
          <select aria-label="Replacement value" value={replacement} onChange={(e) => setReplacement(e.target.value)}>
            <option value="">choose…</option>
            {tag.values.filter((v) => v !== removing).map((v) => <option key={v}>{v}</option>)}
          </select>
          <button className="primary" disabled={!replacement}>Replace</button>
          <button type="button" onClick={() => setRemoving(null)}>Cancel</button>
        </form>
      )}
    </div>
  )
}

function NewTag({ type, needsDefault, onAdd, onCancel }: { type: ResourceType; needsDefault: boolean; onAdd: (tag: TagDef) => void; onCancel: () => void }) {
  const [key, setKey] = useState('')
  const [values, setValues] = useState<string[]>([])
  const [multiple, setMultiple] = useState(false)
  const [fallback, setFallback] = useState('')

  const taken = type.tags.some((t) => t.key === key.trim())
  const problem = !key.trim() ? 'Name the tag.'
    : taken ? `${type.name} already has this tag.`
    : values.length === 0 ? 'Add at least one value.'
    : needsDefault && !fallback ? 'Choose a default: existing resources will get it.'
    : null

  return (
    <div className="tag-def new">
      <div className="tag-head">
        <input autoFocus aria-label="New tag name" placeholder="e.g. subject" value={key} onChange={(e) => setKey(e.target.value)} />
        <label>
          default
          <select aria-label="New tag default" value={fallback} onChange={(e) => setFallback(e.target.value)}>
            <option value="">{needsDefault ? 'choose…' : 'none'}</option>
            {values.map((v) => <option key={v}>{v}</option>)}
          </select>
        </label>
        <label><input type="checkbox" checked={multiple} onChange={(e) => setMultiple(e.target.checked)} /> several values</label>
      </div>
      <div className="rules">
        {values.map((value) => (
          <span key={value} className="chip">
            {value}
            <button aria-label={`Delete value ${value}`} onClick={() => { setValues(values.filter((v) => v !== value)); if (fallback === value) setFallback('') }}>×</button>
          </span>
        ))}
        <ValueInput label="New tag value" taken={values} onAdd={(value) => setValues([...values, value])} />
      </div>
      <div className="actions">
        <button className="primary" disabled={problem !== null} onClick={() => onAdd({ key: key.trim(), values, multiple, default: fallback || null })}>Save tag</button>
        <button onClick={onCancel}>Cancel</button>
        {problem && <small>{problem}</small>}
      </div>
    </div>
  )
}

function ValueInput({ label, taken, onAdd }: { label: string; taken: string[]; onAdd: (value: string) => void }) {
  const [text, setText] = useState('')
  const value = text.trim()
  const valid = value !== '' && !taken.includes(value)
  return (
    <form className="value-form" onSubmit={(e) => {
      e.preventDefault()
      if (!valid) return
      onAdd(value)
      setText('')
    }}>
      <input aria-label={label} placeholder="add a value" value={text} onChange={(e) => setText(e.target.value)} />
      <button disabled={!valid} aria-label={`${label}: add`}>+</button>
    </form>
  )
}
