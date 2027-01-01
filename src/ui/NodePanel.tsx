import { useState } from 'react'
import { describeRule } from '../engine/rules'
import { canHoldResources, moveNode, pathTo, removeNode, subtreeIds } from '../engine/tree'
import type { Resource, Slot, TreeNode, Workspace } from '../engine/types'
import { RuleEditor } from './RuleEditor'
import { newId } from './storage'

/** { role: 'waiter', level: 'senior' } -> "role: waiter, level: senior" */
const formatTags = (tags: Resource['tags']) => Object.entries(tags).map(([k, v]) => `${k}: ${v}`).join(', ')

/** The reverse. Parts that are not "key: value" are ignored. */
function parseTags(text: string): Resource['tags'] {
  const pairs = text.split(',').map((part) => {
    const at = part.indexOf(':')
    return at < 0 ? ['', ''] : [part.slice(0, at).trim(), part.slice(at + 1).trim()]
  })
  return Object.fromEntries(pairs.filter(([key, value]) => key && value))
}

interface FieldProps {
  value: string
  label: string
  className?: string
  placeholder?: string
  /** Cleans the text; if the result is empty and the field is required, the old value comes back. */
  clean?: (text: string) => string
  required?: boolean
  onSave: (value: string) => void
}

/** Text field that saves on Enter or when it loses focus. */
function Field({ value, label, className, placeholder, clean = (t) => t.trim(), required, onSave }: FieldProps) {
  return (
    <input
      key={value} defaultValue={value} className={className} aria-label={label} placeholder={placeholder}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={(e) => {
        const next = clean(e.target.value)
        e.target.value = next || (required ? value : '')
        if (e.target.value !== value) onSave(next)
      }}
    />
  )
}

interface Props {
  ws: Workspace
  node: TreeNode
  onChange: (ws: Workspace) => void
  onSelect: (id: string) => void
}

export function NodePanel({ ws, node, onChange, onSelect }: Props) {
  const [newSlot, setNewSlot] = useState({ name: '', start: '08:00', end: '16:00' })
  const [newResource, setNewResource] = useState({ name: '', tags: '' })

  const ancestors = pathTo(ws, node.id).slice(0, -1)
  const inheritedRules = ancestors.flatMap((from) => from.rules.map((rule) => ({ rule, from })))
  const inheritedSlots = ancestors.flatMap((from) => ws.slots.filter((s) => s.nodeId === from.id).map((slot) => ({ slot, from })))
  const slots = ws.slots.filter((s) => s.nodeId === node.id)
  const resources = ws.resources.filter((r) => r.nodeId === node.id)
  const below = subtreeIds(ws, node.id)
  const canHold = canHoldResources(ws, node.id)
  const ousBelow = ws.nodes.filter((n) => n.id !== node.id && below.has(n.id) && canHoldResources(ws, n.id))

  const patchNode = (patch: Partial<TreeNode>) =>
    onChange({ ...ws, nodes: ws.nodes.map((n) => (n.id === node.id ? { ...n, ...patch } : n)) })
  const patchSlot = (id: string, patch: Partial<Slot>) =>
    onChange({ ...ws, slots: ws.slots.map((s) => (s.id === id ? { ...s, ...patch } : s)) })
  const patchResource = (id: string, patch: Partial<Resource>) =>
    onChange({ ...ws, resources: ws.resources.map((r) => (r.id === id ? { ...r, ...patch } : r)) })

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

  const slotValid = Boolean(newSlot.name.trim() && newSlot.start && newSlot.end && newSlot.start !== newSlot.end)

  function addSlot() {
    if (!slotValid) return
    onChange({ ...ws, slots: [...ws.slots, { ...newSlot, id: newId(), nodeId: node.id, name: newSlot.name.trim(), rules: [] }] })
    setNewSlot({ ...newSlot, name: '' })
  }

  function addResource() {
    const name = newResource.name.trim()
    if (!name) return
    onChange({ ...ws, resources: [...ws.resources, { id: newId(), nodeId: node.id, name, tags: parseTags(newResource.tags), rules: [] }] })
    setNewResource({ ...newResource, name: '' })
  }

  return (
    <>
      <section className="card">
        <div className="node-head">
          <Field className="title" label="Node name" required value={node.name} onSave={(name) => patchNode({ name })} />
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
              {ws.nodes.filter((n) => !below.has(n.id)).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select>
          </label>
        )}
        <h2>Rules</h2>
        {inheritedRules.length > 0 && (
          <div className="rules">
            {inheritedRules.map(({ rule, from }) => (
              <span key={`${from.id}-${rule.id}`} className="chip">{describeRule(rule)} <small>from {from.name}</small></span>
            ))}
          </div>
        )}
        <RuleEditor key={node.id} owner={node.name} rules={node.rules} onChange={(rules) => patchNode({ rules })} />
      </section>

      <div className="columns">
        <section className="card">
          <h2>Time slots</h2>
          {inheritedSlots.map(({ slot, from }) => (
            <p key={slot.id} className="inherited-item">{slot.name} · {slot.start}–{slot.end} <small>from {from.name}</small></p>
          ))}
          {slots.map((slot) => (
            <div key={slot.id} className="item">
              <div className="item-head">
                <Field label="Slot name" required value={slot.name} onSave={(name) => patchSlot(slot.id, { name })} />
                <span className="hours">{slot.start}–{slot.end}</span>
                <button
                  className="icon" aria-label={`Delete slot ${slot.name}`}
                  onClick={() => onChange({ ...ws, slots: ws.slots.filter((s) => s.id !== slot.id) })}
                >×</button>
              </div>
              <RuleEditor owner={slot.name} rules={slot.rules} onChange={(rules) => patchSlot(slot.id, { rules })} />
            </div>
          ))}
          <form className="add" onSubmit={(e) => { e.preventDefault(); addSlot() }}>
            <input aria-label="New slot name" placeholder="e.g. Morning" value={newSlot.name} onChange={(e) => setNewSlot({ ...newSlot, name: e.target.value })} />
            <input aria-label="Start" type="time" value={newSlot.start} onChange={(e) => setNewSlot({ ...newSlot, start: e.target.value })} />
            <input aria-label="End" type="time" value={newSlot.end} onChange={(e) => setNewSlot({ ...newSlot, end: e.target.value })} />
            <button className="primary" disabled={!slotValid}>Add</button>
          </form>
        </section>

        <section className="card">
          <h2>Resources</h2>
          {!canHold && (ousBelow.length > 0 ? (
            <ul className="ou-links">
              {ousBelow.map((ou) => (
                <li key={ou.id}>
                  <button onClick={() => onSelect(ou.id)}>
                    {pathTo(ws, ou.id).slice(ancestors.length + 1).map((n) => n.name).join(' / ')}
                    <small>{ws.resources.filter((r) => r.nodeId === ou.id).length}</small>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">
              {node.kind === 'org' ? 'Add an OU first (e.g. Kitchen, Teachers), then add resources to it.' : 'Resources live in the OUs of an organization.'}
            </p>
          ))}
          {resources.map((resource) => (
            <div key={resource.id} className="item">
              <div className="item-head">
                <Field label="Resource name" required value={resource.name} onSave={(name) => patchResource(resource.id, { name })} />
                <Field
                  className="tags" label={`Tags for ${resource.name}`} placeholder="role: waiter"
                  value={formatTags(resource.tags)} clean={(text) => formatTags(parseTags(text))}
                  onSave={(text) => patchResource(resource.id, { tags: parseTags(text) })}
                />
                <button
                  className="icon" aria-label={`Delete resource ${resource.name}`}
                  onClick={() => onChange({ ...ws, resources: ws.resources.filter((r) => r.id !== resource.id) })}
                >×</button>
              </div>
              <RuleEditor owner={resource.name} rules={resource.rules} onChange={(rules) => patchResource(resource.id, { rules })} />
            </div>
          ))}
          {canHold && <form className="add" onSubmit={(e) => { e.preventDefault(); addResource() }}>
            <input aria-label="New resource name" placeholder="e.g. Ana" value={newResource.name} onChange={(e) => setNewResource({ ...newResource, name: e.target.value })} />
            <input aria-label="New resource tags" placeholder="role: waiter" value={newResource.tags} onChange={(e) => setNewResource({ ...newResource, tags: e.target.value })} />
            <button className="primary" disabled={!newResource.name.trim()}>Add</button>
          </form>}
        </section>
      </div>
    </>
  )
}
