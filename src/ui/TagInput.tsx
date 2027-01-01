import type { TagDef } from '../engine/types'
import { Toggles } from './Toggles'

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
    <div className="form-row">
      {tag.key}
      <Toggles label={`${tag.key} of ${owner}`} options={tag.values.map((value) => ({ value }))} selected={values} onChange={onChange} />
    </div>
  )
}
