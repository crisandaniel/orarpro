import { useState } from 'react'
import { describeRule } from '../engine/rules'
import { moveNode, pathTo, removeNode, subtreeIds } from '../engine/tree'
import type { Slot, TreeNode, Workspace } from '../engine/types'
import { Field } from './Field'
import { ResourcesCard } from './ResourcesCard'
import { RuleEditor } from './RuleEditor'
import { newId } from './storage'
import { TypesCard } from './TypesCard'

interface Props {
  ws: Workspace
  node: TreeNode
  onChange: (ws: Workspace) => void
  onSelect: (id: string) => void
}

export function NodePanel(props: Props) {
  return (
    <>
      <NodeCard {...props} />
      <div className="columns">
        <div className="stack">
          <TypesCard {...props} />
          <SlotsCard {...props} />
        </div>
        <ResourcesCard {...props} />
      </div>
    </>
  )
}

function NodeCard({ ws, node, onChange, onSelect }: Props) {
  const inherited = pathTo(ws, node.id).slice(0, -1).flatMap((from) => from.rules.map((rule) => ({ rule, from })))
  const below = subtreeIds(ws, node.id)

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
            <span key={`${from.id}-${rule.id}`} className="chip">{describeRule(rule)} <small>from {from.name}</small></span>
          ))}
        </div>
      )}
      <RuleEditor owner={node.name} rules={node.rules} onChange={(rules) => patch({ rules })} />
    </section>
  )
}

function SlotsCard({ ws, node, onChange }: Props) {
  const [draft, setDraft] = useState({ name: '', start: '08:00', end: '16:00' })
  const slotsOf = (nodeId: string) => ws.slots.filter((s) => s.nodeId === nodeId)
  const inherited = pathTo(ws, node.id).slice(0, -1).flatMap((from) => slotsOf(from.id).map((slot) => ({ slot, from })))
  const valid = Boolean(draft.name.trim() && draft.start && draft.end && draft.start !== draft.end)

  const patch = (id: string, change: Partial<Slot>) =>
    onChange({ ...ws, slots: ws.slots.map((s) => (s.id === id ? { ...s, ...change } : s)) })

  function add() {
    if (!valid) return
    onChange({ ...ws, slots: [...ws.slots, { ...draft, id: newId(), nodeId: node.id, name: draft.name.trim(), rules: [] }] })
    setDraft({ ...draft, name: '' })
  }

  return (
    <section className="card">
      <h2>Time slots</h2>
      {inherited.map(({ slot, from }) => (
        <p key={slot.id} className="inherited-item">{slot.name} · {slot.start}–{slot.end} <small>from {from.name}</small></p>
      ))}
      {slotsOf(node.id).map((slot) => (
        <div key={slot.id} className="item">
          <div className="item-head">
            <Field label="Slot name" value={slot.name} onSave={(name) => patch(slot.id, { name })} />
            <span className="hours">{slot.start}–{slot.end}</span>
            <button
              className="icon" aria-label={`Delete slot ${slot.name}`}
              onClick={() => onChange({ ...ws, slots: ws.slots.filter((s) => s.id !== slot.id) })}
            >×</button>
          </div>
          <RuleEditor owner={slot.name} rules={slot.rules} onChange={(rules) => patch(slot.id, { rules })} />
        </div>
      ))}
      <form className="add" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input aria-label="New slot name" placeholder="e.g. Morning" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        <input aria-label="Start" type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
        <input aria-label="End" type="time" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
        <button className="primary" disabled={!valid}>Add</button>
      </form>
    </section>
  )
}
