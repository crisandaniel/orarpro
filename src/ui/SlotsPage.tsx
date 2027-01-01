import { useState } from 'react'
import { orgNodes, pathTo } from '../engine/tree'
import type { Slot, TreeNode, Workspace } from '../engine/types'
import { Field } from './Field'
import { RuleEditor } from './RuleEditor'
import { newId } from './storage'

interface Props {
  ws: Workspace
  org: TreeNode
  onChange: (ws: Workspace) => void
}

/** The time slots of an organization: inherited, its own, and those of a single OU. */
export function SlotsPage({ ws, org, onChange }: Props) {
  const [draft, setDraft] = useState({ name: '', start: '08:00', end: '16:00', nodeId: org.id })
  const scope = orgNodes(ws, org.id)
  const above = pathTo(ws, org.id).slice(0, -1)
  const slots = [...above, ...scope].flatMap((n) => ws.slots.filter((s) => s.nodeId === n.id))
  const valid = Boolean(draft.name.trim() && draft.start && draft.end && draft.start !== draft.end)

  const patch = (id: string, change: Partial<Slot>) =>
    onChange({ ...ws, slots: ws.slots.map((s) => (s.id === id ? { ...s, ...change } : s)) })

  function add() {
    if (!valid) return
    onChange({ ...ws, slots: [...ws.slots, { ...draft, id: newId(), name: draft.name.trim(), rules: [] }] })
    setDraft({ ...draft, name: '' })
  }

  return (
    <section className="card">
      <h1>Time slots</h1>
      <form className="add" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input aria-label="New slot name" placeholder="New slot, e.g. Morning" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        <input aria-label="Start" type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
        <input aria-label="End" type="time" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
        {scope.length > 1 && (
          <select aria-label="Applies to" value={draft.nodeId} onChange={(e) => setDraft({ ...draft, nodeId: e.target.value })}>
            {scope.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
        )}
        <button className="primary" disabled={!valid}>Add</button>
      </form>
      {slots.map((slot) => {
        const shared = above.find((n) => n.id === slot.nodeId)
        return (
          <div key={slot.id} className="item">
            <div className="item-head">
              <Field label="Slot name" value={slot.name} onSave={(name) => patch(slot.id, { name })} />
              <span className="hours">{slot.start}–{slot.end}</span>
              {shared && <small title="Changes affect every organization below it">from {shared.name}</small>}
              {!shared && scope.length > 1 && (
                <select aria-label={`${slot.name} applies to`} value={slot.nodeId} onChange={(e) => patch(slot.id, { nodeId: e.target.value })}>
                  {scope.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
                </select>
              )}
              <button
                className="icon" aria-label={`Delete slot ${slot.name}`}
                onClick={() => onChange({ ...ws, slots: ws.slots.filter((s) => s.id !== slot.id) })}
              >×</button>
            </div>
            <RuleEditor owner={slot.name} rules={slot.rules} onChange={(rules) => patch(slot.id, { rules })} />
          </div>
        )
      })}
    </section>
  )
}
