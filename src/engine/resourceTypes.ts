// Changes to resource types. Each one also updates the existing resources, so they always match their type.

import type { Resource, ResourceType, TagDef, Workspace } from './types'

const patchType = (ws: Workspace, typeId: string, patch: (type: ResourceType) => ResourceType): Workspace => ({
  ...ws,
  resourceTypes: ws.resourceTypes.map((t) => (t.id === typeId ? patch(t) : t)),
})

const patchTag = (ws: Workspace, typeId: string, key: string, patch: (tag: TagDef) => TagDef) =>
  patchType(ws, typeId, (type) => ({ ...type, tags: type.tags.map((t) => (t.key === key ? patch(t) : t)) }))

type Tags = Record<string, string[]>

const patchResources = (ws: Workspace, typeId: string, patch: (tags: Tags) => Tags): Workspace => ({
  ...ws,
  resources: ws.resources.map((r) => (r.typeId === typeId ? { ...r, tags: patch(r.tags) } : r)),
})

/** For changes that also affect what the demands ask for. */
const patchUsers = (ws: Workspace, typeId: string, patch: (tags: Tags) => Tags): Workspace => ({
  ...patchResources(ws, typeId, patch),
  demands: ws.demands.map((d) => (d.typeId === typeId ? { ...d, tags: patch(d.tags) } : d)),
})

export const resourcesOf = (ws: Workspace, typeId: string) => ws.resources.filter((r) => r.typeId === typeId)

export const resourcesWith = (ws: Workspace, typeId: string, key: string, value: string) =>
  resourcesOf(ws, typeId).filter((r) => r.tags[key]?.includes(value))

export const demandsOf = (ws: Workspace, typeId: string) => ws.demands.filter((d) => d.typeId === typeId)

/** How many resources and demands use a value. */
export const valueUses = (ws: Workspace, typeId: string, key: string, value: string) =>
  resourcesWith(ws, typeId, key, value).length + demandsOf(ws, typeId).filter((d) => d.tags[key]?.includes(value)).length

/** Existing resources get the default value, so it is required as soon as the type has resources. */
export function addTag(ws: Workspace, typeId: string, tag: TagDef): Workspace {
  const fallback = tag.default
  if (fallback === null && resourcesOf(ws, typeId).length > 0) throw new Error('A default value is required')
  const next = patchType(ws, typeId, (type) => ({ ...type, tags: [...type.tags, tag] }))
  return fallback === null ? next : patchResources(next, typeId, (tags) => ({ ...tags, [tag.key]: [fallback] }))
}

export function removeTag(ws: Workspace, typeId: string, key: string): Workspace {
  const next = patchType(ws, typeId, (type) => ({ ...type, tags: type.tags.filter((t) => t.key !== key) }))
  return patchUsers(next, typeId, (tags) => Object.fromEntries(Object.entries(tags).filter(([k]) => k !== key)))
}

export function renameTag(ws: Workspace, typeId: string, from: string, to: string): Workspace {
  const next = patchTag(ws, typeId, from, (tag) => ({ ...tag, key: to }))
  return patchUsers(next, typeId, (tags) => Object.fromEntries(Object.entries(tags).map(([k, v]) => [k === from ? to : k, v])))
}

/** Changes whether several values are allowed, or which one is the default. */
export const setTagOptions = (ws: Workspace, typeId: string, key: string, options: Partial<Pick<TagDef, 'multiple' | 'default'>>) =>
  patchTag(ws, typeId, key, (tag) => ({ ...tag, ...options }))

export const addValue = (ws: Workspace, typeId: string, key: string, value: string) =>
  patchTag(ws, typeId, key, (tag) => ({ ...tag, values: [...tag.values, value] }))

const swap = (from: string, to: string) => (values: string[]) => [...new Set(values.map((v) => (v === from ? to : v)))]

/**
 * Turns one value into another, in the type, on its resources and in demands. If the new value already
 * exists the two are merged, which is also how a value in use gets removed.
 */
export function replaceValue(ws: Workspace, typeId: string, key: string, from: string, to: string): Workspace {
  const next = patchTag(ws, typeId, key, (tag) => ({
    ...tag,
    values: swap(from, to)(tag.values),
    default: tag.default === from ? to : tag.default,
  }))
  return patchUsers(next, typeId, (tags) => (tags[key] ? { ...tags, [key]: swap(from, to)(tags[key]) } : tags))
}

/** Removes a value nothing uses. For one in use, call replaceValue. */
export function removeValue(ws: Workspace, typeId: string, key: string, value: string): Workspace {
  if (valueUses(ws, typeId, key, value) > 0) throw new Error('The value is in use')
  return patchTag(ws, typeId, key, (tag) => ({
    ...tag,
    values: tag.values.filter((v) => v !== value),
    default: tag.default === value ? null : tag.default,
  }))
}

/** The problem with a resource's tags, or null if they match the type. */
export function tagsError(type: ResourceType, tags: Record<string, unknown>): string | null {
  for (const key of Object.keys(tags)) {
    if (!type.tags.some((t) => t.key === key)) return `"${key}" is not a tag of ${type.name}`
  }
  for (const tag of type.tags) {
    const values = Object.hasOwn(tags, tag.key) ? tags[tag.key] : undefined
    if (!Array.isArray(values) || values.length === 0) return `"${tag.key}" is required`
    if (values.length > 1 && !tag.multiple) return `"${tag.key}" accepts a single value`
    const unknown = values.find((v) => !tag.values.includes(v))
    if (unknown !== undefined) return `"${tag.key}" does not accept "${String(unknown)}"`
    if (new Set(values).size !== values.length) return `"${tag.key}" has duplicate values`
  }
  return null
}

export const defaultTags = (type: ResourceType): Resource['tags'] =>
  Object.fromEntries(type.tags.map((t) => [t.key, t.default === null ? [] : [t.default]]))
