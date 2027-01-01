import { useState, type ReactNode } from 'react'
import { coverage, demandsIn, placeOf, slotsFor, type DemandCoverage } from '../engine/demand'
import { dateRange } from '../engine/calendar'
import { formatDays, WEEK } from '../engine/rules'
import { orgNodes, pathTo, typesInOrg } from '../engine/tree'
import type { Day, Demand, TreeNode, Workspace } from '../engine/types'
import { demandError } from '../engine/validate'
import { DateHeader, formatSlotDate } from './DateHeader'
import { newId } from './storage'
import { Toggles } from './Toggles'

interface Props {
  ws: Workspace
  org: TreeNode
  period: ReactNode
  onChange: (ws: Workspace) => void
}

export const ownerName = (ws: Workspace, { owner }: Demand) =>
  (owner.kind === 'node' ? ws.nodes : ws.resources).find((o) => o.id === owner.id)!.name

export const kindText = (ws: Workspace, demand: Demand) =>
  [ws.resourceTypes.find((t) => t.id === demand.typeId)!.name, ...Object.values(demand.tags).map((v) => v.join(' or '))].join(' · ')

export const amount = ({ min, ideal, shared }: Demand) =>
  (min === ideal ? `${min}` : `${min}, ideally ${ideal}`) + (shared ? ' of those working' : '')

/** "1–2" for at least 1, ideally 2. */
export const range = ({ min, ideal }: Demand) => (min === ideal ? `${min}` : `${min}–${ideal}`)

/** What an organization needs, and whether enough resources are available for it. */
export function DemandPage({ ws, org, period, onChange }: Props) {
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const demands = demandsIn(ws, org.id)
  const canAdd = typesInOrg(ws, org.id).length > 0 && ws.slots.length > 0

  function save(demand: Demand) {
    const exists = ws.demands.some((d) => d.id === demand.id)
    onChange({ ...ws, demands: exists ? ws.demands.map((d) => (d.id === demand.id ? demand : d)) : [...ws.demands, demand] })
    setEditing(null)
  }

  return (
    <>
      <section className="card">
        <div className="node-head">
          <h1>Demand</h1>
          {editing !== 'new' && <button className="primary" disabled={!canAdd} onClick={() => setEditing('new')}>+ Demand</button>}
        </div>
        {!canAdd && <p className="empty">Add a resource type and a time slot first.</p>}
        {canAdd && demands.length === 0 && editing !== 'new' && <p className="empty">How many people do you need in each slot? Ask for them here.</p>}
        {editing === 'new' && <DemandForm ws={ws} org={org} onSave={save} onCancel={() => setEditing(null)} />}
        <div>
          {demands.map((demand) => demand.id === editing ? (
            <DemandForm
              key={demand.id} ws={ws} org={org} demand={demand} onSave={save} onCancel={() => setEditing(null)}
              onDelete={() => { onChange({ ...ws, demands: ws.demands.filter((d) => d.id !== demand.id) }); setEditing(null) }}
            />
          ) : (
            <button key={demand.id} className="resource-row" aria-label={`Edit demand of ${ownerName(ws, demand)}: ${kindText(ws, demand)}`} onClick={() => setEditing(demand.id)}>
              <strong>{ownerName(ws, demand)}</strong>
              <span>{kindText(ws, demand)}</span>
              <span>{amount(demand)}</span>
              <span>
                {ws.slots.filter((s) => demand.slotIds.includes(s.id)).map((s) => s.name).join(', ')}
                {demand.days.length > 0 && ` · ${formatDays(demand.days)}`}
              </span>
            </button>
          ))}
        </div>
      </section>

      {demands.length > 0 && (
        <section className="card">
          <div className="node-head"><h2>Enough people?</h2>{period}</div>
          <CoverageTable ws={ws} org={org} />
        </section>
      )}
    </>
  )
}

interface FormProps {
  ws: Workspace
  org: TreeNode
  demand?: Demand
  onSave: (demand: Demand) => void
  onCancel: () => void
  onDelete?: () => void
}

function DemandForm({ ws, org, demand, onSave, onCancel, onDelete }: FormProps) {
  const places = orgNodes(ws, org.id)
  const types = typesInOrg(ws, org.id)
  const inside = new Set(places.map((n) => n.id))
  const [draft, setDraft] = useState<Demand>(demand ?? {
    id: newId(), owner: { kind: 'node', id: org.id }, slotIds: [], days: [], typeId: types[0].id, tags: {}, min: 1, ideal: 1, shared: false,
  })
  const set = (change: Partial<Demand>) => setDraft({ ...draft, ...change })

  const type = types.find((t) => t.id === draft.typeId)!
  const slots = slotsFor(ws, draft)
  const error = demandError(ws, draft)

  function setOwner(value: string) {
    const [kind, id] = [value.slice(0, value.indexOf(':')), value.slice(value.indexOf(':') + 1)]
    const owner = { kind: kind as Demand['owner']['kind'], id }
    const allowed = slotsFor(ws, { owner }).map((s) => s.id)
    set({ owner, slotIds: draft.slotIds.filter((s) => allowed.includes(s)) })
  }

  function setTag(key: string, values: string[]) {
    // No values = the tag does not matter, so it is left out.
    set({ tags: Object.fromEntries(Object.entries({ ...draft.tags, [key]: values }).filter(([, v]) => v.length > 0)) })
  }

  return (
    <form className="demand-form" aria-label={demand ? 'Edit demand' : 'New demand'} onSubmit={(e) => { e.preventDefault(); if (!error) onSave(draft) }}>
      <label>
        Who needs it
        <select aria-label="Who needs it" value={`${draft.owner.kind}:${draft.owner.id}`} onChange={(e) => setOwner(e.target.value)}>
          <optgroup label="Organization and OUs">
            {places.map((n) => <option key={n.id} value={`node:${n.id}`}>{n.name}</option>)}
          </optgroup>
          {types.map((t) => {
            const owners = ws.resources.filter((r) => r.typeId === t.id && inside.has(r.nodeId))
            return owners.length > 0 && (
              <optgroup key={t.id} label={t.name}>
                {owners.map((r) => <option key={r.id} value={`resource:${r.id}`}>{r.name}</option>)}
              </optgroup>
            )
          })}
        </select>
      </label>
      <label>
        What
        <select aria-label="What is needed" value={draft.typeId} onChange={(e) => set({ typeId: e.target.value, tags: {} })}>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
      {type.tags.map((tag) => (
        <div key={tag.key} className="form-row">
          <span>{tag.key}</span>
          <Toggles label={`Accepted ${tag.key}`} options={tag.values.map((value) => ({ value }))} selected={draft.tags[tag.key] ?? []} onChange={(v) => setTag(tag.key, v)} />
          {!draft.tags[tag.key] && <small>any</small>}
        </div>
      ))}
      <div className="form-row">
        <span>Slots</span>
        <Toggles label="Slots" options={slots.map((s) => ({ value: s.id, text: s.name }))} selected={draft.slotIds} onChange={(slotIds) => set({ slotIds })} />
        {slots.length === 0 && <small>no slots here</small>}
      </div>
      <div className="form-row">
        <span>Days</span>
        <Toggles label="Days" options={WEEK.map((value) => ({ value, text: formatDays([value]).slice(0, 3) }))} selected={draft.days} onChange={(days) => set({ days: days as Day[] })} />
        {draft.days.length === 0 && <small>every day</small>}
      </div>
      <div className="form-row">
        <span>How many</span>
        <label>at least <NumberInput label="Minimum" value={draft.min} onChange={(min) => set({ min, ideal: Math.max(min, draft.ideal) })} /></label>
        <label>ideally <NumberInput label="Ideal" value={draft.ideal} onChange={(ideal) => set({ ideal })} /></label>
      </div>
      <label>
        <input type="checkbox" checked={draft.shared} onChange={(e) => set({ shared: e.target.checked })} />
        Count people already working in the slot, instead of asking for more (e.g. “2 of them senior”)
      </label>
      <div className="actions">
        <button className="primary" disabled={error !== null}>{demand ? 'Save' : 'Add'}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
        {onDelete && <button type="button" className="danger" onClick={onDelete}>Delete</button>}
        {error && <small>{error[0].toUpperCase() + error.slice(1)}.</small>}
      </div>
    </form>
  )
}

const NumberInput = ({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) => (
  <input aria-label={label} type="number" min={0} max={999} value={value} onFocus={(e) => e.target.select()} onChange={(e) => onChange(Number(e.target.value))} />
)

function CoverageTable({ ws, org }: { ws: Workspace; org: TreeNode }) {
  const [picked, setPicked] = useState<{ demandId: string; date: string; slotId: string } | null>(null)
  const rows = coverage(ws, org.id)
  const short = rows.reduce((sum, r) => sum + r.days.flatMap((d) => d.slots).filter((s) => s.status === 'short').length, 0)

  const row = rows.find((r) => r.demand.id === picked?.demandId)
  const cell = row?.days.find((d) => d.date === picked?.date)?.slots.find((s) => s.slot.id === picked?.slotId)

  return (
    <>
      <p className={short > 0 ? 'field-error' : 'empty'}>
        {short > 0 ? `${short} ${short === 1 ? 'slot does' : 'slots do'} not have enough people available.` : 'Every minimum can be met.'}
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr><th scope="col">Needed</th>{dateRange(ws.calendar.start, ws.calendar.end).map((date) => <DateHeader key={date} date={date} />)}</tr>
          </thead>
          <tbody>{rows.map((r) => <CoverageRow key={r.demand.id} ws={ws} row={r} picked={picked} onPick={setPicked} />)}</tbody>
        </table>
      </div>
      <div className="detail" aria-live="polite">
        {row && cell && picked ? (
          <>
            <strong>{ownerName(ws, row.demand)} · {formatSlotDate(picked.date)} · {cell.slot.name}: needs {amount(row.demand)}, {cell.available.length} available</strong>
            <p>{cell.available.map((r) => r.name).join(', ') || 'Nobody is available.'}</p>
          </>
        ) : <p>Available / minimum–ideal. Click a slot to see who is available. Each row is checked on its own, so the same person can count in several rows.</p>}
      </div>
    </>
  )
}

interface RowProps {
  ws: Workspace
  row: DemandCoverage
  picked: { demandId: string; date: string; slotId: string } | null
  onPick: (picked: RowProps['picked']) => void
}

function CoverageRow({ ws, row: { demand, days }, picked, onPick }: RowProps) {
  const place = pathTo(ws, placeOf(ws, demand)).at(-1)!
  return (
    <tr>
      <th scope="row">
        {ownerName(ws, demand)}
        <small>{amount(demand)} × {kindText(ws, demand)}</small>
        {demand.owner.kind === 'resource' && <small>{place.name}</small>}
      </th>
      {days.map(({ date, slots }) => (
        <td key={date}>
          {slots.length === 0 && <small title="Nothing needed">–</small>}
          {slots.map(({ slot, available, status }) => {
            const isPicked = picked?.demandId === demand.id && picked.date === date && picked.slotId === slot.id
            return (
              <button
                key={slot.id} className={`slot cover ${status}`} aria-pressed={isPicked}
                aria-label={`${ownerName(ws, demand)}, ${kindText(ws, demand)}, ${formatSlotDate(date)}, ${slot.name}: ${available.length} available, ${demand.min} needed`}
                onClick={() => onPick(isPicked ? null : { demandId: demand.id, date, slotId: slot.id })}
              ><span>{slot.name}</span> <b>{available.length}/{range(demand)}</b></button>
            )
          })}
        </td>
      ))}
    </tr>
  )
}
