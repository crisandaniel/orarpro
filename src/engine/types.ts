// The data model. Everything the user sees is saved and exported in this shape.

export type Day = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

/** When a rule applies. If there are several conditions, all of them must match. */
export interface When {
  weekend?: true
  holiday?: true
  day?: Day
  date?: string // YYYY-MM-DD
  time?: { from: string; to: string } // HH:MM, may cross midnight
}

export interface DenyRule {
  id: string
  type: 'deny'
  when: When
}

/** Add new rule types here and in rules.ts. */
export type Rule = DenyRule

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

export interface Resource {
  id: string
  nodeId: string
  name: string
  tags: Record<string, string>
  rules: Rule[]
}

export interface Workspace {
  version: 1
  calendar: { country: 'RO'; start: string; end: string }
  nodes: TreeNode[]
  slots: Slot[]
  resources: Resource[]
}
