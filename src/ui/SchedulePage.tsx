import { useState, type ReactNode } from 'react'
import { dateRange } from '../engine/calendar'
import { candidates } from '../engine/demand'
import { generate } from '../engine/generate'
import { hoursBetween, hoursInWeek, problems, problemsAdded, sameAssignment, schedule, type Problem, type ScheduleRow } from '../engine/schedule'
import { orgNodes } from '../engine/tree'
import type { Assignment, Demand, TreeNode, Workspace } from '../engine/types'
import { DateHeader, formatSlotDate } from './DateHeader'
import { amount, kindText, ownerName, range } from './DemandPage'
import { solve } from './solve'

interface Props {
  ws: Workspace
  org: TreeNode
  period: ReactNode
  onChange: (ws: Workspace) => void
}

interface Picked {
  demandId: string
  slotId: string
  date: string
}

/** Who works when. Generated, filled in by hand, or both. By hand every mistake is allowed, and shown. */
export function SchedulePage({ ws, org, period, onChange }: Props) {
  const [view, setView] = useState<'demand' | 'people'>('demand')
  const [picked, setPicked] = useState<Picked | null>(null)
  const [running, setRunning] = useState(false)
  const [message, setMessage] = useState('')
  const rows = schedule(ws, org.id)
  const found = problems(ws, org.id)
  const cells = rows.flatMap((r) => r.days.flatMap((d) => d.slots))
  const covered = cells.filter((c) => c.status !== 'short').length
  const placeholders = rows.filter((r) => !r.demand.shared)
    .flatMap((r) => r.days.flatMap((d) => d.slots.map((s) => missing(r.demand, s.assigned.length))))
    .reduce((a, b) => a + b, 0)

  const demandIds = new Set(rows.map((r) => r.demand.id))
  const inPeriod = (a: Assignment) => demandIds.has(a.demandId) && a.date >= ws.calendar.start && a.date <= ws.calendar.end
  const assigned = ws.assignments.filter(inPeriod).length

  const isBad = (a: Omit<Assignment, 'demandId'>) =>
    found.some((p) => p.assignments.some((x) => x.resourceId === a.resourceId && x.slotId === a.slotId && x.date === a.date))

  async function fill() {
    setRunning(true)
    setMessage('')
    try {
      const { assignments, optimal } = await generate(ws, org.id, solve)
      onChange({ ...ws, assignments: [...ws.assignments, ...assignments] })
      setMessage(assignments.length === 0
        ? 'Nobody else can be added without breaking a rule.'
        : `Filled ${assignments.length} places. ${optimal ? 'This is the best possible with these people and rules.' : 'Time ran out: a better schedule may exist.'}`)
    } catch (error) {
      setMessage(`The schedule could not be generated. ${error instanceof Error ? error.message : ''}`)
    }
    setRunning(false)
  }

  function toggle(assignment: Assignment) {
    setMessage('')
    const exists = ws.assignments.some((a) => sameAssignment(a, assignment))
    onChange({ ...ws, assignments: exists ? ws.assignments.filter((a) => !sameAssignment(a, assignment)) : [...ws.assignments, assignment] })
  }

  if (rows.length === 0) {
    return <section className="card"><h1>Schedule</h1><p className="empty">Nothing is needed yet. Add it under Demand, in the tree.</p></section>
  }

  return (
    <>
      <section className="card">
        <div className="node-head">
          <h1>Schedule</h1>
          <div className="actions">
            {period}
            <button className="primary" disabled={running} title="Fills the empty places and keeps the rest" onClick={() => void fill()}>
              {running ? 'Generating…' : 'Generate'}
            </button>
            <button
              disabled={assigned === 0 || running}
              onClick={() => {
                if (!window.confirm(`Remove all ${assigned} assignments in this period?`)) return
                setMessage('')
                onChange({ ...ws, assignments: ws.assignments.filter((a) => !inPeriod(a)) })
              }}
            >Clear</button>
          </div>
        </div>
        <p>
          {covered} of {cells.length} minimums covered · {placeholders} {placeholders === 1 ? 'placeholder' : 'placeholders'} ·{' '}
          <span className={found.length > 0 ? 'field-error' : undefined}>{found.length} {found.length === 1 ? 'problem' : 'problems'}</span>
        </p>
        {message && <p role="status">{message}</p>}
        {found.length > 0 && <ProblemList ws={ws} found={found} onPick={(p) => { setView('demand'); setPicked(p) }} />}
      </section>

      <section className="card">
        <div className="multi" role="group" aria-label="View">
          <button aria-pressed={view === 'demand'} onClick={() => setView('demand')}>By demand</button>
          <button aria-pressed={view === 'people'} onClick={() => setView('people')}>By person</button>
        </div>
        {view === 'demand'
          ? <DemandTable ws={ws} rows={rows} picked={picked} isBad={isBad} onPick={setPicked} />
          : <PeopleTable ws={ws} org={org} isBad={isBad} />}
        {view === 'demand' && <AssignPanel ws={ws} rows={rows} picked={picked} found={found} onToggle={(a) => !running && toggle(a)} onClose={() => setPicked(null)} />}
      </section>
    </>
  )
}

/** Places nobody fills yet. */
const missing = (demand: Demand, assigned: number) => Math.max(0, demand.min - assigned)

function ProblemList({ ws, found, onPick }: { ws: Workspace; found: Problem[]; onPick: (picked: Picked) => void }) {
  return (
    <ul className="problems">
      {found.map((p, i) => (
        <li key={i}>
          <button title="Show in the schedule" onClick={() => onPick(p.assignments.at(-1)!)}>
            <strong>{ws.resources.find((r) => r.id === p.resourceId)!.name}</strong>: {p.text}
          </button>
        </li>
      ))}
    </ul>
  )
}

type IsBad = (a: Omit<Assignment, 'demandId'>) => boolean

function DemandTable({ ws, rows, picked, isBad, onPick }: { ws: Workspace; rows: ScheduleRow[]; picked: Picked | null; isBad: IsBad; onPick: (picked: Picked | null) => void }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr><th scope="col">Needed</th>{dateRange(ws.calendar.start, ws.calendar.end).map((date) => <DateHeader key={date} date={date} />)}</tr>
        </thead>
        <tbody>
          {rows.map(({ demand, days }) => (
            <tr key={demand.id}>
              <th scope="row">{ownerName(ws, demand)}<small>{kindText(ws, demand)}</small><small>{amount(demand)}</small></th>
              {days.map(({ date, slots }) => (
                <td key={date}>
                  {slots.length === 0 && <small title="Nothing needed">–</small>}
                  {slots.map(({ slot, assigned, status }) => {
                    const isPicked = picked?.demandId === demand.id && picked.date === date && picked.slotId === slot.id
                    return (
                      <button
                        key={slot.id} className={`cell ${status}`} aria-pressed={isPicked}
                        aria-label={`${ownerName(ws, demand)}, ${kindText(ws, demand)}, ${formatSlotDate(date)}, ${slot.name}: ${assigned.length} of ${demand.min}`}
                        onClick={() => onPick(isPicked ? null : { demandId: demand.id, slotId: slot.id, date })}
                      >
                        <span className="top"><span>{slot.name}</span><b>{assigned.length}/{range(demand)}</b></span>
                        {!demand.shared && assigned.map((r) => (
                          <span key={r.id} className={isBad({ resourceId: r.id, slotId: slot.id, date }) ? 'who bad' : 'who'}>{r.name}</span>
                        ))}
                        {!demand.shared && missing(demand, assigned.length) > 0 && (
                          <span className="who placeholder">? × {missing(demand, assigned.length)}</span>
                        )}
                      </button>
                    )
                  })}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

interface PanelProps {
  ws: Workspace
  rows: ScheduleRow[]
  picked: Picked | null
  found: Problem[]
  onToggle: (assignment: Assignment) => void
  onClose: () => void
}

/** Assigns people to the picked cell. */
function AssignPanel({ ws, rows, picked, found, onToggle, onClose }: PanelProps) {
  const demand = rows.find((r) => r.demand.id === picked?.demandId)?.demand
  const slot = ws.slots.find((s) => s.id === picked?.slotId)
  if (!picked || !demand || !slot) return <p className="empty">Assigned / minimum–ideal. Red: below the minimum. Yellow: below the ideal. Green: ideal reached. Click a slot to choose who works in it.</p>

  const assigned = rows.find((r) => r.demand.id === demand.id)!.days.find((d) => d.date === picked.date)?.slots.find((s) => s.slot.id === slot.id)?.assigned ?? []
  const direct = ws.assignments.filter((a) => a.demandId === demand.id && a.slotId === slot.id && a.date === picked.date).map((a) => a.resourceId)
  const isOn = (id: string) => direct.includes(id)

  const matching = candidates(ws, demand)
  // Also lists people who were assigned before the demand changed, so they can be removed.
  const people = [...matching, ...ws.resources.filter((r) => isOn(r.id) && !matching.includes(r))].map((resource) => {
    const assignment: Assignment = { ...picked, resourceId: resource.id }
    const issues = isOn(resource.id)
      ? found.filter((p) => p.assignments.some((a) => sameAssignment(a, assignment)))
      : problemsAdded(ws, assignment)
    return { resource, assignment, issues, on: isOn(resource.id), hours: hoursInWeek(ws, resource.id, picked.date) }
  }).sort((a, b) => Number(b.on) - Number(a.on) || Number(a.issues.length > 0) - Number(b.issues.length > 0) || a.hours - b.hours)

  return (
    <div className="assign">
      <div className="node-head">
        <strong>{ownerName(ws, demand)} · {kindText(ws, demand)} · {formatSlotDate(picked.date)}, {slot.name} ({slot.start}–{slot.end})</strong>
        <span>{assigned.length} assigned, needs {amount(demand)} <button className="icon" aria-label="Close" onClick={onClose}>×</button></span>
      </div>
      {demand.shared ? (
        <p className="empty">
          Counted among those already working in this slot{assigned.length > 0 ? `: ${assigned.map((r) => r.name).join(', ')}.` : '. Nobody matches yet.'}
        </p>
      ) : (
        <div className="people">
          {missing(demand, assigned.length) > 0 && (
            <span className="placeholder-chip">? {missing(demand, assigned.length)} {missing(demand, assigned.length) === 1 ? 'placeholder' : 'placeholders'}: choose who takes the place</span>
          )}
          {people.length === 0 && <p className="empty">Nobody matches what is needed.</p>}
          {people.map(({ resource, assignment, issues, on, hours }) => (
            <button
              key={resource.id} className={[on && 'on', issues.length > 0 && 'bad'].filter(Boolean).join(' ')} aria-pressed={on}
              aria-label={`${on ? 'Remove' : 'Assign'} ${resource.name}`} onClick={() => onToggle(assignment)}
            >
              {on && '✓ '}{resource.name}{issues.length === 0 && <small>{hours} h this week</small>}
              {issues.map((p, i) => <small key={i}>{p.text}</small>)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** The same schedule, one row per person. */
function PeopleTable({ ws, org, isBad }: { ws: Workspace; org: TreeNode; isBad: IsBad }) {
  const nodes = new Set(orgNodes(ws, org.id).map((n) => n.id))
  // Only the types that can be assigned to something: rooms or machines nobody asks for stay out.
  const needed = new Set(ws.demands.filter((d) => !d.shared).map((d) => d.typeId))
  const people = ws.resources.filter((r) => nodes.has(r.nodeId) && needed.has(r.typeId))
  const dates = dateRange(ws.calendar.start, ws.calendar.end)
  return (
    <div className="table-scroll">
      <table>
        <thead><tr><th scope="col">Person</th>{dates.map((date) => <DateHeader key={date} date={date} />)}</tr></thead>
        <tbody>
          {people.map((r) => (
            <tr key={r.id}>
              <th scope="row">{r.name}<small>{hoursBetween(ws, r.id, ws.calendar.start, ws.calendar.end)} h in this period</small></th>
              {dates.map((date) => (
                <td key={date}>
                  {ws.slots.filter((s) => ws.assignments.some((a) => a.resourceId === r.id && a.date === date && a.slotId === s.id)).map((s) => (
                    <span key={s.id} className={isBad({ resourceId: r.id, slotId: s.id, date }) ? 'work bad' : 'work'}>{s.name}</span>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
