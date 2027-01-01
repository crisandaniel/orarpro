import { useState } from 'react'
import { describeRule, formatDays, ruleError, WEEK } from '../engine/rules'
import type { Day, Rule, When } from '../engine/types'
import { newId } from './storage'
import { Toggles } from './Toggles'

/** "day" still works in saved data, but "days" covers it. */
type Condition = Exclude<keyof When, 'day'>

const CHOICES: Record<Condition, string> = {
  weekend: 'on weekends',
  holiday: 'on public holidays',
  days: 'on some days of the week',
  date: 'on a date',
  dates: 'in a period, e.g. vacation',
  time: 'between certain hours',
}

/** What a condition starts with when it is added to the form. */
const INITIAL: Required<Omit<When, 'day'>> = {
  weekend: true,
  holiday: true,
  days: [],
  date: '',
  dates: { from: '', to: '' },
  time: { from: '22:00', to: '08:00' },
}

interface Props {
  owner: string
  rules: Rule[]
  onChange: (rules: Rule[]) => void
}

export function RuleEditor({ owner, rules, onChange }: Props) {
  const [adding, setAdding] = useState(false)
  return (
    <div className="rules">
      {rules.map((r) => (
        <span key={r.id} className="chip deny">
          {describeRule(r)}
          <button
            aria-label={`Remove rule "${describeRule(r)}" from ${owner}`}
            onClick={() => onChange(rules.filter((x) => x.id !== r.id))}
          >×</button>
        </span>
      ))}
      {adding ? (
        <NewRule
          owner={owner} onCancel={() => setAdding(false)}
          onAdd={(when) => { onChange([...rules, { id: newId(), type: 'deny', when }]); setAdding(false) }}
        />
      ) : <button aria-label={`New rule for ${owner}`} onClick={() => setAdding(true)}>+ Rule</button>}
    </div>
  )
}

function NewRule({ owner, onAdd, onCancel }: { owner: string; onAdd: (when: When) => void; onCancel: () => void }) {
  const [when, setWhen] = useState<When>({})
  const picked = Object.keys(when) as Condition[]
  const valid = ruleError({ id: 'draft', type: 'deny', when }) === null
  const set = (change: When) => setWhen({ ...when, ...change })
  const remove = (condition: Condition) =>
    setWhen(Object.fromEntries(Object.entries(when).filter(([key]) => key !== condition)))

  return (
    <form className="rule-form" aria-label={`New rule for ${owner}`} onSubmit={(e) => { e.preventDefault(); if (valid) onAdd(when) }}>
      Not
      {picked.map((condition) => (
        <span key={condition} className="condition">
          <ConditionInput condition={condition} when={when} onChange={set} />
          <button type="button" className="icon" aria-label={`Remove condition ${CHOICES[condition]}`} onClick={() => remove(condition)}>×</button>
        </span>
      ))}
      <select
        autoFocus aria-label="Add a condition" value=""
        onChange={(e) => { const key = e.target.value as Condition; set({ [key]: INITIAL[key] }) }}
      >
        <option value="" disabled>{picked.length ? 'and only…' : 'when?'}</option>
        {(Object.keys(CHOICES) as Condition[]).filter((key) => !picked.includes(key)).map((key) => <option key={key} value={key}>{CHOICES[key]}</option>)}
      </select>
      <button className="primary" disabled={!valid}>Add</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </form>
  )
}

function ConditionInput({ condition, when, onChange }: { condition: Condition; when: When; onChange: (change: When) => void }) {
  switch (condition) {
    case 'weekend':
    case 'holiday':
      return <>{CHOICES[condition]}</>
    case 'days':
      return (
        <>
          on
          <Toggles
            label="Days" options={WEEK.map((value) => ({ value, text: formatDays([value]).slice(0, 3) }))}
            selected={when.days!} onChange={(days) => onChange({ days: days as Day[] })}
          />
        </>
      )
    case 'date':
      return <>on <input aria-label="Date" type="date" value={when.date} onChange={(e) => onChange({ date: e.target.value })} /></>
    case 'dates': {
      const { from, to } = when.dates!
      return (
        <>
          from
          <input
            aria-label="First day" type="date" value={from}
            // Brings the last day along, so the period never ends before it starts.
            onChange={(e) => onChange({ dates: { from: e.target.value, to: to < e.target.value ? e.target.value : to } })}
          />
          to
          <input aria-label="Last day" type="date" value={to} min={from} onChange={(e) => onChange({ dates: { from, to: e.target.value } })} />
        </>
      )
    }
    case 'time': {
      const time = when.time!
      return (
        <>
          between
          <input aria-label="From" type="time" value={time.from} onChange={(e) => onChange({ time: { ...time, from: e.target.value } })} />
          and
          <input aria-label="To" type="time" value={time.to} onChange={(e) => onChange({ time: { ...time, to: e.target.value } })} />
        </>
      )
    }
  }
}
