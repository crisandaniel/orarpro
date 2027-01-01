import { useState } from 'react'
import { availability } from '../engine/availability'
import { dateRange, dayOf, holidayName, isWeekend } from '../engine/calendar'
import { DAY_LABELS } from '../engine/rules'
import type { TreeNode, Workspace } from '../engine/types'

const shortDay = (date: string) => DAY_LABELS[dayOf(date)].slice(0, 3)
const shortDate = (date: string) => `${date.slice(8)}.${date.slice(5, 7)}`

interface Picked { resourceId: string; date: string; slotId: string }

export function AvailabilityTable({ ws, node }: { ws: Workspace; node: TreeNode }) {
  const [picked, setPicked] = useState<Picked | null>(null)
  const rows = availability(ws, node.id)
  const dates = dateRange(ws.calendar.start, ws.calendar.end)

  if (rows.length === 0) return <p className="empty">Nu e nicio resursă în „{node.name}”. Adaugă una mai sus.</p>

  const row = rows.find((r) => r.resource.id === picked?.resourceId)
  const cell = row?.days.find((d) => d.date === picked?.date)?.slots.find((s) => s.slot.id === picked?.slotId)

  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Resursă</th>
              {dates.map((date) => {
                const holiday = holidayName(date)
                return (
                  <th key={date} scope="col" className={holiday || isWeekend(date) ? 'off' : undefined} title={holiday}>
                    {shortDay(date)}<br /><small>{shortDate(date)}{holiday && ' ★'}</small>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ resource, days }) => (
              <tr key={resource.id}>
                <th scope="row">{resource.name}<br /><small>{Object.values(resource.tags).join(' · ')}</small></th>
                {days.map(({ date, slots }) => (
                  <td key={date}>
                    {slots.length === 0 && <small title="Niciun interval orar definit">–</small>}
                    {slots.map(({ slot, denials }) => {
                      const free = denials.length === 0
                      const isPicked = cell?.slot.id === slot.id && picked?.date === date && picked.resourceId === resource.id
                      return (
                        <button
                          key={slot.id} className={`slot ${free ? 'free' : 'blocked'}`} aria-pressed={isPicked}
                          aria-label={`${resource.name}, ${shortDate(date)}, ${slot.name}: ${free ? 'disponibil' : 'indisponibil'}`}
                          onClick={() => setPicked(isPicked ? null : { resourceId: resource.id, date, slotId: slot.id })}
                        >{slot.name}</button>
                      )
                    })}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="detail" aria-live="polite">
        {row && cell && picked ? (
          <>
            <strong>{row.resource.name} · {shortDay(picked.date)} {shortDate(picked.date)} · {cell.slot.name} ({cell.slot.start}–{cell.slot.end})</strong>
            {cell.denials.length === 0 ? <p>Disponibil: nicio regulă nu blochează.</p> : (
              <ul>
                {cell.denials.map((d) => <li key={`${d.source.id}-${d.ruleId}`}>{d.text} <small>regulă de la {d.source.name}</small></li>)}
              </ul>
            )}
          </>
        ) : <p>Apasă pe un interval ca să vezi de ce e liber sau blocat. ★ = sărbătoare legală.</p>}
      </div>
    </>
  )
}
