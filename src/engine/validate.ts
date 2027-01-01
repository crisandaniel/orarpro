// Checks an imported JSON before it reaches the app.

import { addDays, isDate, isTime } from './calendar'
import { ruleError } from './rules'
import type { Workspace } from './types'

/** Longest period shown, so the table stays usable. */
export const MAX_DAYS = 62

type Raw = Record<string, unknown>
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

export function periodError(start: unknown, end: unknown): string | null {
  if (!isDate(start) || !isDate(end)) return 'The period does not have valid dates.'
  if (end < start) return 'The period ends before it starts.'
  if (end > addDays(start, MAX_DAYS - 1)) return `The period can be at most ${MAX_DAYS} days long.`
  return null
}

/** List of problems. Empty = the file is valid and can be treated as a Workspace. */
export function validate(data: unknown): string[] {
  if (!isObject(data) || data.version !== 1) return ['Not an OrarPro file ("version": 1 is missing).']
  const { calendar, nodes, slots, resources } = data as Raw
  if (!isObject(calendar) || calendar.country !== 'RO') return ['The calendar is missing or its country is not "RO".']
  if (![nodes, slots, resources].every((list) => Array.isArray(list) && list.every(isObject))) {
    return ['"nodes", "slots" and "resources" must be lists of objects.']
  }

  const errors: string[] = []
  const period = periodError(calendar.start, calendar.end)
  if (period) errors.push(period)

  const ids = new Set<unknown>()
  for (const item of [nodes, slots, resources].flat() as Raw[]) {
    const label = isText(item.name) ? `"${item.name}"` : `item ${String(item.id)}`
    if (!isText(item.id)) errors.push(`${label}: missing id`)
    else if (ids.has(item.id)) errors.push(`${label}: duplicate id (${item.id})`)
    ids.add(item.id)
    if (!isText(item.name)) errors.push(`${label}: missing name`)
    if (!Array.isArray(item.rules)) errors.push(`${label}: "rules" must be a list`)
    else for (const rule of item.rules) {
      const error = ruleError(rule)
      if (error) errors.push(`${label}: ${error}`)
    }
  }

  const parents = new Map((nodes as Raw[]).map((n) => [n.id, n.parentId]))
  const roots = (nodes as Raw[]).filter((n) => n.parentId === null)
  if (roots.length !== 1 || roots[0].kind !== 'root') errors.push('The tree must have exactly one root.')
  for (const node of nodes as Raw[]) {
    if (!['root', 'ou', 'org'].includes(String(node.kind))) errors.push(`"${node.name}": unknown node kind`)
    else if (node.kind === 'root' && node.parentId !== null) errors.push(`"${node.name}": the root cannot have a parent`)
    const seen = new Set<unknown>()
    let id: unknown = node.id
    while (id !== null && parents.has(id) && !seen.has(id)) {
      seen.add(id)
      id = parents.get(id)
    }
    if (id !== null) errors.push(`"${node.name}": not connected to the root`)
  }

  for (const item of [slots, resources].flat() as Raw[]) {
    if (!parents.has(item.nodeId)) errors.push(`"${item.name}": node ${String(item.nodeId)} does not exist`)
  }
  for (const slot of slots as Raw[]) {
    if (!isTime(slot.start) || !isTime(slot.end) || slot.start === slot.end) errors.push(`"${slot.name}": invalid times`)
  }
  for (const resource of resources as Raw[]) {
    if (!isObject(resource.tags) || !Object.values(resource.tags).every((v) => typeof v === 'string')) {
      errors.push(`"${resource.name}": "tags" may only contain text`)
    }
  }
  return errors
}

export function parseWorkspace(json: string): { workspace: Workspace } | { errors: string[] } {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return { errors: ['The file is not valid JSON.'] }
  }
  const errors = validate(data)
  return errors.length ? { errors } : { workspace: data as Workspace }
}
