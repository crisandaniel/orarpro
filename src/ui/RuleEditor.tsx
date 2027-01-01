import { useState } from 'react'
import { DAY_LABELS, describeRule, ruleError } from '../engine/rules'
import type { Day, Rule, When } from '../engine/types'
import { newId } from './storage'

type Choice = keyof When

const CHOICES: Record<Choice, string> = {
  weekend: 'în weekend',
  holiday: 'de sărbători legale',
  day: 'într-o zi a săptămânii',
  date: 'la o dată',
  time: 'într-un interval orar',
}

interface Props {
  owner: string
  rules: Rule[]
  onChange: (rules: Rule[]) => void
}

export function RuleEditor({ owner, rules, onChange }: Props) {
  const [choice, setChoice] = useState<Choice | ''>('')
  const [day, setDay] = useState<Day>('mon')
  const [date, setDate] = useState('')
  const [from, setFrom] = useState('22:00')
  const [to, setTo] = useState('08:00')

  const when: When | null =
    choice === '' ? null
    : choice === 'day' ? { day }
    : choice === 'date' ? { date }
    : choice === 'time' ? { time: { from, to } }
    : { [choice]: true }
  const valid = when !== null && ruleError({ id: '', type: 'deny', when }) === null

  function add() {
    if (!when || !valid) return
    onChange([...rules, { id: newId(), type: 'deny', when }])
    setChoice('')
  }

  return (
    <div className="rules">
      {rules.map((r) => (
        <span key={r.id} className="chip deny">
          {describeRule(r)}
          <button
            aria-label={`Șterge regula „${describeRule(r)}” de la ${owner}`}
            onClick={() => onChange(rules.filter((x) => x.id !== r.id))}
          >×</button>
        </span>
      ))}
      <form className="rule-form" onSubmit={(e) => { e.preventDefault(); add() }}>
        <select aria-label={`Regulă nouă pentru ${owner}`} value={choice} onChange={(e) => setChoice(e.target.value as Choice | '')}>
          <option value="">+ Regulă: nu…</option>
          {Object.entries(CHOICES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        {choice === 'day' && (
          <select aria-label="Ziua" value={day} onChange={(e) => setDay(e.target.value as Day)}>
            {Object.entries(DAY_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        )}
        {choice === 'date' && <input aria-label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
        {choice === 'time' && (
          <>
            <input aria-label="De la" type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
            <input aria-label="Până la" type="time" value={to} onChange={(e) => setTo(e.target.value)} />
          </>
        )}
        {when && <button className="primary" disabled={!valid}>Adaugă</button>}
      </form>
    </div>
  )
}
