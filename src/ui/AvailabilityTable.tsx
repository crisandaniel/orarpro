import { Fragment, useState } from 'react'
import { availability } from '../engine/availability'
import { dateRange, dayOf, formatDate, holidayName, isWeekend } from '../engine/calendar'
import { DAY_LABELS } from '../engine/rules'
import { pathTo } from '../engine/tree'
import type { TreeNode, Workspace } from '../engine/types'

const shortDay = (date: string) => DAY_LABELS[dayOf(date)].slice(0, 3)

interface Picked { resourceId: string; date: string; slotId: string }

export function AvailabilityTable({ ws, node }: { ws: Workspace; node: TreeNode }) {
  const [picked, setPicked] = useState<Picked | null>(null)
  const rows = availability(ws, node.id)
  const dates = dateRange(ws.calendar.start, ws.calendar.end)

  if (rows.length === 0) return <p className="empty">There are no resources in “{node.name}” yet.</p>

  // "Kitchen" when seen from the restaurant, "Demo Restaurant / Kitchen" from higher up.
  const depth = pathTo(ws, node.id).length
  const groupName = (nodeId: string) => pathTo(ws, nodeId).slice(depth).map((n) => n.name).join(' / ')

  const row = rows.find((r) => r.resource.id === picked?.resourceId)
  const cell = row?.days.find((d) => d.date === picked?.date)?.slots.find((s) => s.slot.id === picked?.slotId)

  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Resource</th>
              {dates.map((date) => {
                const holiday = holidayName(date)
                return (
                  <th key={date} scope="col" className={holiday || isWeekend(date) ? 'off' : undefined} title={holiday}>
                    {shortDay(date)}<br /><small>{formatDate(date)}{holiday && ' ★'}</small>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ resource, days }, i) => (
              <Fragment key={resource.id}>
                {resource.nodeId !== node.id && resource.nodeId !== rows[i - 1]?.resource.nodeId && (
                  <tr className="group"><th scope="rowgroup" colSpan={dates.length + 1}><span>{groupName(resource.nodeId)}</span></th></tr>
                )}
                <tr>
                  <th scope="row">{resource.name}<br /><small>{Object.values(resource.tags).join(' · ')}</small></th>
                  {days.map(({ date, slots }) => (
                    <td key={date}>
                      {slots.length === 0 && <small title="No time slots defined">–</small>}
                      {slots.map(({ slot, denials }) => {
                        const free = denials.length === 0
                        const isPicked = cell?.slot.id === slot.id && picked?.date === date && picked.resourceId === resource.id
                        return (
                          <button
                            key={slot.id} className={`slot ${free ? 'free' : 'blocked'}`} aria-pressed={isPicked}
                            aria-label={`${resource.name}, ${formatDate(date)}, ${slot.name}: ${free ? 'available' : 'unavailable'}`}
                            onClick={() => setPicked(isPicked ? null : { resourceId: resource.id, date, slotId: slot.id })}
                          >{slot.name}</button>
                        )
                      })}
                    </td>
                  ))}
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="detail" aria-live="polite">
        {row && cell && picked ? (
          <>
            <strong>{row.resource.name} · {shortDay(picked.date)} {formatDate(picked.date)} · {cell.slot.name} ({cell.slot.start}–{cell.slot.end})</strong>
            {cell.denials.length === 0 ? <p>Available: no rule blocks it.</p> : (
              <ul>
                {cell.denials.map((d) => <li key={`${d.source.id}-${d.ruleId}`}>{d.text} <small>rule from {d.source.name}</small></li>)}
              </ul>
            )}
          </>
        ) : <p>Click a slot to see why it is free or blocked. ★ = public holiday.</p>}
      </div>
    </>
  )
}
