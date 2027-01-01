// Verifică un JSON importat înainte să ajungă în aplicație.

import { addDays, isDate, isTime } from './calendar'
import { ruleError } from './rules'
import type { Workspace } from './types'

/** Perioada maximă afișată, ca tabelul să rămână utilizabil. */
export const MAX_DAYS = 62

type Raw = Record<string, unknown>
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

export function periodError(start: unknown, end: unknown): string | null {
  if (!isDate(start) || !isDate(end)) return 'Perioada nu are date valide.'
  if (end < start) return 'Sfârșitul perioadei e înaintea începutului.'
  if (end > addDays(start, MAX_DAYS - 1)) return `Perioada poate avea cel mult ${MAX_DAYS} de zile.`
  return null
}

/** Lista de probleme. Goală = fișierul e valid și poate fi tratat ca Workspace. */
export function validate(data: unknown): string[] {
  if (!isObject(data) || data.version !== 1) return ['Nu e un fișier OrarPro (lipsește „version”: 1).']
  const { calendar, nodes, slots, resources } = data as Raw
  if (!isObject(calendar) || calendar.country !== 'RO') return ['Calendarul lipsește sau țara nu e „RO”.']
  if (![nodes, slots, resources].every((list) => Array.isArray(list) && list.every(isObject))) {
    return ['„nodes”, „slots” și „resources” trebuie să fie liste de obiecte.']
  }

  const errors: string[] = []
  const period = periodError(calendar.start, calendar.end)
  if (period) errors.push(period)

  const ids = new Set<unknown>()
  for (const item of [nodes, slots, resources].flat() as Raw[]) {
    const label = isText(item.name) ? `„${item.name}”` : `elementul ${String(item.id)}`
    if (!isText(item.id)) errors.push(`${label}: lipsește id-ul`)
    else if (ids.has(item.id)) errors.push(`${label}: id duplicat (${item.id})`)
    ids.add(item.id)
    if (!isText(item.name)) errors.push(`${label}: lipsește numele`)
    if (!Array.isArray(item.rules)) errors.push(`${label}: „rules” trebuie să fie o listă`)
    else for (const rule of item.rules) {
      const error = ruleError(rule)
      if (error) errors.push(`${label}: ${error}`)
    }
  }

  const parents = new Map((nodes as Raw[]).map((n) => [n.id, n.parentId]))
  const roots = (nodes as Raw[]).filter((n) => n.parentId === null)
  if (roots.length !== 1 || roots[0].kind !== 'root') errors.push('Arborele trebuie să aibă exact o rădăcină.')
  for (const node of nodes as Raw[]) {
    if (!['root', 'ou', 'org'].includes(String(node.kind))) errors.push(`„${node.name}”: tip de nod necunoscut`)
    else if (node.kind === 'root' && node.parentId !== null) errors.push(`„${node.name}”: rădăcina nu poate avea părinte`)
    const seen = new Set<unknown>()
    let id: unknown = node.id
    while (id !== null && parents.has(id) && !seen.has(id)) {
      seen.add(id)
      id = parents.get(id)
    }
    if (id !== null) errors.push(`„${node.name}”: nu e legat de rădăcină`)
  }

  for (const item of [slots, resources].flat() as Raw[]) {
    if (!parents.has(item.nodeId)) errors.push(`„${item.name}”: nodul ${String(item.nodeId)} nu există`)
  }
  for (const slot of slots as Raw[]) {
    if (!isTime(slot.start) || !isTime(slot.end) || slot.start === slot.end) errors.push(`„${slot.name}”: ore greșite`)
  }
  for (const resource of resources as Raw[]) {
    if (!isObject(resource.tags) || !Object.values(resource.tags).every((v) => typeof v === 'string')) {
      errors.push(`„${resource.name}”: „tags” trebuie să conțină doar texte`)
    }
  }
  return errors
}

export function parseWorkspace(json: string): { workspace: Workspace } | { errors: string[] } {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return { errors: ['Fișierul nu e JSON valid.'] }
  }
  const errors = validate(data)
  return errors.length ? { errors } : { workspace: data as Workspace }
}
