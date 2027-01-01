import { dayOf, formatDate, holidayName, isWeekend } from '../engine/calendar'
import { DAY_LABELS } from '../engine/rules'

export const shortDay = (date: string) => DAY_LABELS[dayOf(date)].slice(0, 3)
export const formatSlotDate = (date: string) => `${shortDay(date)} ${formatDate(date)}`

/** Column header for a date. Weekends and public holidays are greyed out. */
export function DateHeader({ date }: { date: string }) {
  const holiday = holidayName(date)
  return (
    <th scope="col" className={holiday || isWeekend(date) ? 'off' : undefined} title={holiday}>
      {shortDay(date)}<br /><small>{formatDate(date)}{holiday && ' ★'}</small>
    </th>
  )
}
