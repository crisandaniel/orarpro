import type { TagDef } from '../engine/types'

interface Props {
  owner: string
  tag: TagDef
  values: string[]
  onChange: (values: string[]) => void
}

/** Picks a tag's value, or several, from the accepted ones. */
export function TagInput({ owner, tag, values, onChange }: Props) {
  if (!tag.multiple) {
    return (
      <label>
        {tag.key}
        <select aria-label={`${tag.key} of ${owner}`} value={values[0] ?? ''} onChange={(e) => onChange([e.target.value])}>
          {values.length === 0 && <option value="" disabled>choose…</option>}
          {tag.values.map((v) => <option key={v}>{v}</option>)}
        </select>
      </label>
    )
  }
  return (
    <div className="multi" role="group" aria-label={`${tag.key} of ${owner}`}>
      {tag.key}
      {tag.values.map((v) => (
        <button
          key={v} type="button" aria-pressed={values.includes(v)}
          // Keeps the order from the type, whatever the order of the clicks.
          onClick={() => onChange(tag.values.filter((x) => (x === v ? !values.includes(v) : values.includes(x))))}
        >{v}</button>
      ))}
    </div>
  )
}
