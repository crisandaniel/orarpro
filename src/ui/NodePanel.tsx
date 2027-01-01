import { useState } from 'react'
import { describeRule } from '../engine/rules'
import { moveNode, pathTo, removeNode, subtreeIds } from '../engine/tree'
import type { Resource, Slot, TreeNode, Workspace } from '../engine/types'
import { RuleEditor } from './RuleEditor'
import { newId } from './storage'

/** { rol: 'ospatar', nivel: 'senior' } -> „rol: ospatar, nivel: senior” */
const formatTags = (tags: Resource['tags']) => Object.entries(tags).map(([k, v]) => `${k}: ${v}`).join(', ')

/** Invers. Bucățile fără „cheie: valoare” se ignoră. */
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
  /** Curăță textul; dacă rezultatul e gol și câmpul e obligatoriu, revine la valoarea veche. */
  clean?: (text: string) => string
  required?: boolean
  onSave: (value: string) => void
}

/** Câmp text care salvează la Enter sau când ieși din el. */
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

  const patchNode = (patch: Partial<TreeNode>) =>
    onChange({ ...ws, nodes: ws.nodes.map((n) => (n.id === node.id ? { ...n, ...patch } : n)) })
  const patchSlot = (id: string, patch: Partial<Slot>) =>
    onChange({ ...ws, slots: ws.slots.map((s) => (s.id === id ? { ...s, ...patch } : s)) })
  const patchResource = (id: string, patch: Partial<Resource>) =>
    onChange({ ...ws, resources: ws.resources.map((r) => (r.id === id ? { ...r, ...patch } : r)) })

  function addNode(kind: 'ou' | 'org') {
    const id = newId()
    const name = kind === 'ou' ? 'OU nou' : 'Organizație nouă'
    onChange({ ...ws, nodes: [...ws.nodes, { id, parentId: node.id, kind, name, rules: [] }] })
    onSelect(id)
  }

  function remove() {
    const lost = ws.resources.filter((r) => below.has(r.nodeId)).length
    if (!window.confirm(`Ștergi „${node.name}”, cu ${below.size - 1} noduri și ${lost} resurse sub el?`)) return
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
          <Field className="title" label="Numele nodului" required value={node.name} onSave={(name) => patchNode({ name })} />
          <div className="actions">
            <button onClick={() => addNode('ou')}>+ OU</button>
            <button onClick={() => addNode('org')}>+ Organizație</button>
            {node.parentId && <button className="danger" onClick={remove}>Șterge</button>}
          </div>
        </div>
        {node.parentId && (
          <label className="parent">
            Sub
            <select value={node.parentId} onChange={(e) => onChange(moveNode(ws, node.id, e.target.value))}>
              {ws.nodes.filter((n) => !below.has(n.id)).map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select>
          </label>
        )}
        <h2>Reguli</h2>
        {inheritedRules.length > 0 && (
          <div className="rules">
            {inheritedRules.map(({ rule, from }) => (
              <span key={`${from.id}-${rule.id}`} className="chip">{describeRule(rule)} <small>din {from.name}</small></span>
            ))}
          </div>
        )}
        <RuleEditor key={node.id} owner={node.name} rules={node.rules} onChange={(rules) => patchNode({ rules })} />
      </section>

      <div className="columns">
        <section className="card">
          <h2>Intervale orare</h2>
          {inheritedSlots.map(({ slot, from }) => (
            <p key={slot.id} className="inherited-item">{slot.name} · {slot.start}–{slot.end} <small>din {from.name}</small></p>
          ))}
          {slots.map((slot) => (
            <div key={slot.id} className="item">
              <div className="item-head">
                <Field label="Numele intervalului" required value={slot.name} onSave={(name) => patchSlot(slot.id, { name })} />
                <span className="hours">{slot.start}–{slot.end}</span>
                <button
                  className="icon" aria-label={`Șterge intervalul ${slot.name}`}
                  onClick={() => onChange({ ...ws, slots: ws.slots.filter((s) => s.id !== slot.id) })}
                >×</button>
              </div>
              <RuleEditor owner={slot.name} rules={slot.rules} onChange={(rules) => patchSlot(slot.id, { rules })} />
            </div>
          ))}
          <form className="add" onSubmit={(e) => { e.preventDefault(); addSlot() }}>
            <input aria-label="Nume interval nou" placeholder="ex. Dimineața" value={newSlot.name} onChange={(e) => setNewSlot({ ...newSlot, name: e.target.value })} />
            <input aria-label="Început" type="time" value={newSlot.start} onChange={(e) => setNewSlot({ ...newSlot, start: e.target.value })} />
            <input aria-label="Sfârșit" type="time" value={newSlot.end} onChange={(e) => setNewSlot({ ...newSlot, end: e.target.value })} />
            <button className="primary" disabled={!slotValid}>Adaugă</button>
          </form>
        </section>

        <section className="card">
          <h2>Resurse</h2>
          {resources.map((resource) => (
            <div key={resource.id} className="item">
              <div className="item-head">
                <Field label="Numele resursei" required value={resource.name} onSave={(name) => patchResource(resource.id, { name })} />
                <Field
                  className="tags" label={`Taguri pentru ${resource.name}`} placeholder="rol: ospatar"
                  value={formatTags(resource.tags)} clean={(text) => formatTags(parseTags(text))}
                  onSave={(text) => patchResource(resource.id, { tags: parseTags(text) })}
                />
                <button
                  className="icon" aria-label={`Șterge resursa ${resource.name}`}
                  onClick={() => onChange({ ...ws, resources: ws.resources.filter((r) => r.id !== resource.id) })}
                >×</button>
              </div>
              <RuleEditor owner={resource.name} rules={resource.rules} onChange={(rules) => patchResource(resource.id, { rules })} />
            </div>
          ))}
          <form className="add" onSubmit={(e) => { e.preventDefault(); addResource() }}>
            <input aria-label="Nume resursă nouă" placeholder="ex. Ana" value={newResource.name} onChange={(e) => setNewResource({ ...newResource, name: e.target.value })} />
            <input aria-label="Taguri resursă nouă" placeholder="rol: ospatar" value={newResource.tags} onChange={(e) => setNewResource({ ...newResource, tags: e.target.value })} />
            <button className="primary" disabled={!newResource.name.trim()}>Adaugă</button>
          </form>
        </section>
      </div>
    </>
  )
}
