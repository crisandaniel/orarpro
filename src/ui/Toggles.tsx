interface Props {
  label: string
  options: { value: string; text?: string }[]
  selected: string[]
  onChange: (selected: string[]) => void
}

/** A row of on/off buttons. Keeps the order of the options, whatever the order of the clicks. */
export function Toggles({ label, options, selected, onChange }: Props) {
  return (
    <div className="multi" role="group" aria-label={label}>
      {options.map(({ value, text }) => (
        <button
          key={value} type="button" aria-pressed={selected.includes(value)}
          onClick={() => onChange(options.map((o) => o.value).filter((v) => (v === value ? !selected.includes(v) : selected.includes(v))))}
        >{text ?? value}</button>
      ))}
    </div>
  )
}
