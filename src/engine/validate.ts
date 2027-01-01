// Checks an imported JSON before it reaches the app.

import { addDays, isDate, isTime } from './calendar'
import { tagsError } from './resourceTypes'
import { isLimit, ruleError, WEEK } from './rules'
import { canHoldResources, typesFor } from './tree'
import type { Demand, Workspace } from './types'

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

function tagDefsError(tags: unknown): string | null {
  if (!Array.isArray(tags) || !tags.every(isObject)) return '"tags" must be a list of objects'
  if (new Set(tags.map((t) => t.key)).size !== tags.length) return 'duplicate tag'
  for (const { key, values, multiple, default: fallback } of tags) {
    if (!isText(key)) return 'tag without a key'
    if (!Array.isArray(values) || values.length === 0 || !values.every(isText)) return `tag "${key}" needs a list of values`
    if (new Set(values).size !== values.length) return `tag "${key}" has duplicate values`
    if (typeof multiple !== 'boolean') return `tag "${key}": "multiple" must be true or false`
    if (fallback !== null && !(values as unknown[]).includes(fallback)) return `tag "${key}": the default is not one of its values`
  }
  return null
}

/** List of problems. Empty = the file is valid and can be treated as a Workspace. */
export function validate(data: unknown): string[] {
  if (!isObject(data)) return ['Not an OrarPro file.']
  if (data.version !== 2) return [`This version of OrarPro reads files with "version": 2, this one has ${String(data.version)}.`]
  const { calendar, nodes, slots, resourceTypes, resources, demands, assignments } = data as Raw
  if (!isObject(calendar) || calendar.country !== 'RO') return ['The calendar is missing or its country is not "RO".']
  if (![nodes, slots, resourceTypes, resources, demands, assignments].every((list) => Array.isArray(list) && list.every(isObject))) {
    return ['"nodes", "slots", "resourceTypes", "resources", "demands" and "assignments" must be lists of objects.']
  }

  const errors: string[] = []
  const period = periodError(calendar.start, calendar.end)
  if (period) errors.push(period)

  const ids = new Set<unknown>()
  for (const item of [nodes, slots, resourceTypes, resources].flat() as Raw[]) {
    const label = isText(item.name) ? `"${item.name}"` : `item ${String(item.id)}`
    if (!isText(item.id)) errors.push(`${label}: missing id`)
    else if (ids.has(item.id)) errors.push(`${label}: duplicate id (${item.id})`)
    ids.add(item.id)
    if (!isText(item.name)) errors.push(`${label}: missing name`)
    if ((resourceTypes as unknown[]).includes(item)) continue // types have no rules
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

  for (const item of [slots, resourceTypes, resources].flat() as Raw[]) {
    if (!parents.has(item.nodeId)) errors.push(`"${item.name}": node ${String(item.nodeId)} does not exist`)
  }
  for (const slot of slots as Raw[]) {
    if (!isTime(slot.start) || !isTime(slot.end) || slot.start === slot.end) errors.push(`"${slot.name}": invalid times`)
  }
  for (const type of resourceTypes as Raw[]) {
    const error = tagDefsError(type.tags)
    if (error) errors.push(`"${type.name}": ${error}`)
  }
  // The checks below walk the tree and read the types, so those have to be sound first.
  if (errors.length) return errors

  const ws = data as unknown as Workspace
  for (const resource of ws.resources) {
    const type = typesFor(ws, resource.nodeId).find((t) => t.id === resource.typeId)
    const error = !canHoldResources(ws, resource.nodeId) ? 'not inside an organization'
      : !type ? `type ${String(resource.typeId)} is not available here`
      : !isObject(resource.tags) ? 'missing tags'
      : tagsError(type, resource.tags)
    if (error) errors.push(`"${resource.name}": ${error}`)
  }
  for (const demand of ws.demands) {
    const error = ids.has(demand.id) ? 'duplicate id' : demandError(ws, demand)
    if (error) errors.push(`Demand ${String(demand.id)}: ${error}`)
    ids.add(demand.id)
  }
  for (const node of ws.nodes) {
    for (const rule of node.rules) {
      if (isLimit(rule) && rule.typeId !== undefined && !ws.resourceTypes.some((t) => t.id === rule.typeId)) errors.push(`"${node.name}": limit for an unknown type`)
    }
  }
  for (const slot of ws.slots) if (slot.rules.some(isLimit)) errors.push(`"${slot.name}": limits cannot be set on slots`)
  const seen = new Set<string>()
  for (const { demandId, resourceId, slotId, date } of ws.assignments) {
    const key = JSON.stringify([demandId, resourceId, slotId, date])
    const ok = ws.demands.some((d) => d.id === demandId && !d.shared) && ws.resources.some((r) => r.id === resourceId) &&
      ws.slots.some((s) => s.id === slotId) && isDate(date) && !seen.has(key)
    if (!ok) errors.push(`Invalid or duplicate assignment of ${String(resourceId)} on ${String(date)}`)
    seen.add(key)
  }
  return errors
}

const isCount = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 999

/** The problem with a demand, or null. Also used by the form, before saving. */
export function demandError(ws: Workspace, demand: Demand): string | null {
  const { id, owner, slotIds, days, typeId, tags, min, ideal, shared } = demand
  if (!isText(id)) return 'missing id'
  if (!isObject(owner) || !['node', 'resource'].includes(owner.kind)) return 'missing owner'
  const owners = owner.kind === 'node' ? ws.nodes.filter((n) => canHoldResources(ws, n.id)) : ws.resources
  if (!owners.some((o) => o.id === owner.id)) return 'the owner does not exist or is not inside an organization'
  if (!Array.isArray(slotIds) || slotIds.length === 0) return 'choose at least one slot'
  if (new Set(slotIds).size !== slotIds.length || !slotIds.every((s) => ws.slots.some((x) => x.id === s))) return 'unknown or duplicate slot'
  if (!Array.isArray(days) || new Set(days).size !== days.length || !days.every((d) => WEEK.includes(d))) return 'invalid days'
  const type = ws.resourceTypes.find((t) => t.id === typeId)
  if (!type) return 'unknown resource type'
  if (!isObject(tags)) return 'missing tags'
  for (const [key, values] of Object.entries(tags)) {
    const accepted = type.tags.find((t) => t.key === key)?.values
    if (!accepted) return `"${key}" is not a tag of ${type.name}`
    if (!Array.isArray(values) || values.length === 0 || new Set(values).size !== values.length || !values.every((v) => accepted.includes(v))) {
      return `invalid values for "${key}"`
    }
  }
  if (!isCount(min) || !isCount(ideal) || ideal < 1) return 'the numbers must be whole, and the ideal at least 1'
  if (typeof shared !== 'boolean') return '"shared" must be true or false'
  if (ideal < min) return 'the ideal cannot be lower than the minimum'
  return null
}

export function parseWorkspace(json: string): { workspace: Workspace } | { errors: string[] } {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return { errors: ['The file is not valid JSON.'] }
  }
  // Files saved before these existed.
  if (isObject(data) && data.version === 2) {
    data.demands ??= []
    data.assignments ??= []
    if (Array.isArray(data.demands)) for (const demand of data.demands) if (isObject(demand)) demand.shared ??= false
  }
  const errors = validate(data)
  return errors.length ? { errors } : { workspace: data as Workspace }
}
