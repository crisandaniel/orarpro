import { useState } from 'react'
import { describeRule, formatDays, ruleError, WEEK } from '../engine/rules'
import type { Day, LimitRule, ResourceType, Rule, When } from '../engine/types'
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

const LIMIT_CHOICES: Record<LimitRule['type'], { text: string; unit: string; initial: number }> = {
  max_hours_day: { text: 'at most, per day', unit: 'hours', initial: 12 },
  max_hours_week: { text: 'at most, per week', unit: 'hours', initial: 48 },
  min_rest: { text: 'at least, between days', unit: 'hours of rest', initial: 12 },
  max_days_in_row: { text: 'at most, in a row', unit: 'days', initial: 5 },
}

interface Props {
  owner: string
  rules: Rule[]
  onChange: (rules: Rule[]) => void
  /** Whether limits can be added too. They make no sense on time slots. */
  limits?: boolean
  /** The types a limit can be restricted to. */
  types?: ResourceType[]
}

export function RuleEditor({ owner, rules, onChange, limits, types = [] }: Props) {
  const [adding, setAdding] = useState<'rule' | 'limit' | null>(null)
  const add = (rule: Rule) => { onChange([...rules, rule]); setAdding(null) }
  return (
    <div className="rules">
      {rules.map((r) => (
        <span key={r.id} className={r.type === 'deny' ? 'chip deny' : 'chip limit'}>
          {describeRule(r, types)}
          <button
            aria-label={`Remove rule "${describeRule(r, types)}" from ${owner}`}
            onClick={() => onChange(rules.filter((x) => x.id !== r.id))}
          >×</button>
        </span>
      ))}
      {adding === 'rule' && <NewRule owner={owner} onCancel={() => setAdding(null)} onAdd={(when) => add({ id: newId(), type: 'deny', when })} />}
      {adding === 'limit' && <NewLimit owner={owner} types={types} onCancel={() => setAdding(null)} onAdd={add} />}
      {adding === null && (
        <>
          <button aria-label={`New rule for ${owner}`} onClick={() => setAdding('rule')}>+ Rule</button>
          {limits && <button aria-label={`New limit for ${owner}`} onClick={() => setAdding('limit')}>+ Limit</button>}
        </>
      )}
    </div>
  )
}

function NewLimit({ owner, types, onAdd, onCancel }: { owner: string; types: ResourceType[]; onAdd: (rule: LimitRule) => void; onCancel: () => void }) {
  const [type, setType] = useState<LimitRule['type']>('max_hours_week')
  const [value, setValue] = useState(LIMIT_CHOICES.max_hours_week.initial)
  const [typeId, setTypeId] = useState(types[0]?.id ?? '')
  const rule: LimitRule = { id: newId(), type, value, ...(typeId && { typeId }) }
  const error = ruleError(rule)
  return (
    <form className="rule-form" aria-label={`New limit for ${owner}`} onSubmit={(e) => { e.preventDefault(); if (!error) onAdd(rule) }}>
      <select
        autoFocus aria-label="Limit" value={type}
        onChange={(e) => { const next = e.target.value as LimitRule['type']; setType(next); setValue(LIMIT_CHOICES[next].initial) }}
      >
        {Object.entries(LIMIT_CHOICES).map(([key, { text, unit }]) => <option key={key} value={key}>{unit}: {text}</option>)}
      </select>
      <input aria-label="Limit value" type="number" min={1} max={168} step="any" value={value} onChange={(e) => setValue(Number(e.target.value))} />
      {types.length > 0 && (
        <>
          for
          <select aria-label="Limit applies to" value={typeId} onChange={(e) => setTypeId(e.target.value)}>
            {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            <option value="">every type</option>
          </select>
        </>
      )}
      <button className="primary" disabled={error !== null}>Add</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </form>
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
