// The data model. Everything the user sees is saved and exported in this shape.

export type Day = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

/** When a rule applies. If there are several conditions, all of them must match. */
export interface When {
  weekend?: true
  holiday?: true
  day?: Day
  days?: Day[]
  date?: string // YYYY-MM-DD
  dates?: { from: string; to: string } // YYYY-MM-DD, both ends included
  time?: { from: string; to: string } // HH:MM, may cross midnight
}

export interface DenyRule {
  id: string
  type: 'deny'
  when: When
}

/** A limit on what one resource may be assigned. Checked on the schedule; has no effect on availability. */
export interface LimitRule {
  id: string
  type: 'max_hours_day' | 'max_hours_week' | 'min_rest' | 'max_days_in_row'
  value: number
  /** Only for resources of this type. Missing = for all of them. */
  typeId?: string
}

/** Add new rule types here and in rules.ts. */
export type Rule = DenyRule | LimitRule

/** A node in the tree: the root, an OU or an organization. Rules are inherited downwards. */
export interface TreeNode {
  id: string
  parentId: string | null
  kind: 'root' | 'ou' | 'org'
  name: string
  rules: Rule[]
}

/** A time slot. It applies to every resource under its node. */
export interface Slot {
  id: string
  nodeId: string
  name: string
  start: string
  end: string
  rules: Rule[]
}

/** A tag every resource of a type must have, with the values it accepts. */
export interface TagDef {
  key: string
  values: string[]
  /** May a resource have several values at once? */
  multiple: boolean
  /** Preselected on new resources, and given to existing ones when the tag is added. */
  default: string | null
}

/** What a resource is: Teacher, Room, Employee. Available on its node and everywhere below it. */
export interface ResourceType {
  id: string
  nodeId: string
  name: string
  tags: TagDef[]
}

export interface Resource {
  id: string
  nodeId: string
  typeId: string
  name: string
  /** Exactly the tags of its type. Always a list, even for tags with a single value. */
  tags: Record<string, string[]>
  rules: Rule[]
}

/**
 * How many resources are needed in some slots, and of what kind. Asked for by a node, and then filled from
 * the resources under it, or by a resource (a machine that needs operators), and then filled from its
 * organization. Unlike rules, demand is not inherited.
 */
export interface Demand {
  id: string
  owner: { kind: 'node' | 'resource'; id: string }
  slotIds: string[]
  /** Empty = every day. */
  days: Day[]
  typeId: string
  /** Accepted values per tag. Tags that are missing don't matter. */
  tags: Record<string, string[]>
  min: number
  ideal: number
  /**
   * false: these people are needed on top of every other demand.
   * true: counted among those already working in the slot, e.g. "at least 2 of them are senior".
   */
  shared: boolean
}

/** A resource that fills a demand in one slot, on one day. */
export interface Assignment {
  demandId: string
  resourceId: string
  slotId: string
  date: string
}

export interface Workspace {
  version: 2
  calendar: { country: 'RO'; start: string; end: string }
  nodes: TreeNode[]
  slots: Slot[]
  resourceTypes: ResourceType[]
  resources: Resource[]
  demands: Demand[]
  assignments: Assignment[]
}
