// Modelul de date. Tot ce vede userul se salvează și se exportă în forma asta.

export type Day = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

/** Când se aplică o regulă. Dacă sunt mai multe condiții, trebuie îndeplinite toate. */
export interface When {
  weekend?: true
  holiday?: true
  day?: Day
  date?: string // YYYY-MM-DD
  time?: { from: string; to: string } // HH:MM, poate trece de miezul nopții
}

export interface DenyRule {
  id: string
  type: 'deny'
  when: When
}

/** Tipurile noi de reguli se adaugă aici și în rules.ts. */
export type Rule = DenyRule

/** Un nod din arbore: rădăcina, un OU sau o organizație. Regulile se moștenesc în jos. */
export interface TreeNode {
  id: string
  parentId: string | null
  kind: 'root' | 'ou' | 'org'
  name: string
  rules: Rule[]
}

/** Un interval orar. E valabil pentru toate resursele de sub nodul lui. */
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
