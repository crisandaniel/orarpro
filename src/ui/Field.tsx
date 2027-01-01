interface Props {
  value: string
  label: string
  className?: string
  /** Return false to refuse the new value; the old one comes back. */
  onSave: (value: string) => boolean | void
}

/** Required text field that saves on Enter or when it loses focus. */
export function Field({ value, label, className, onSave }: Props) {
  return (
    <input
      key={value} defaultValue={value} className={className} aria-label={label} size={Math.max(value.length, 3)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={(e) => {
        const next = e.target.value.trim()
        if (!next || next === value || onSave(next) === false) e.target.value = value
      }}
    />
  )
}
