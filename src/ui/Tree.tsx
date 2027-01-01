import { useState, type ReactNode } from 'react'
import { demandsIn } from '../engine/demand'
import { problems } from '../engine/schedule'
import { childrenOf, orgNodes, typesInOrg } from '../engine/tree'
import type { TreeNode, Workspace } from '../engine/types'
import { overview, sameLocation, type Location } from './navigation'

interface Props {
  ws: Workspace
  node: TreeNode
  current: Location
  onOpen: (location: Location) => void
}

export function Tree({ ws, node, current, onOpen }: Props) {
  const children = childrenOf(ws, node.id)
  const nested = children.map((child) => <Tree key={child.id} ws={ws} node={child} current={current} onOpen={onOpen} />)
  return (
    <Item
      name={node.name} kind={node.kind} to={overview(node.id)} current={current} onOpen={onOpen}
      badge={node.rules.length > 0 && <span className="count" title="Rules defined here">{node.rules.length}</span>}
    >
      {node.kind === 'org'
        ? [<OrgSections key="sections" ws={ws} node={node} current={current} onOpen={onOpen} />, ...nested]
        : nested.length > 0 && nested}
    </Item>
  )
}

function OrgSections({ ws, node, current, onOpen }: Props) {
  const inside = new Set(orgNodes(ws, node.id).map((n) => n.id))
  const count = (items: { nodeId: string }[]) => <small>{items.filter((i) => inside.has(i.nodeId)).length}</small>
  const types = typesInOrg(ws, node.id)
  const problemCount = problems(ws, node.id).length
  const shared = { kind: 'section', current, onOpen }
  return (
    <>
      <Item {...shared} name="Resources" to={{ nodeId: node.id, section: { page: 'resources' } }}>
        {types.length > 0 && types.map((type) => (
          <Item
            {...shared} key={type.id} name={type.name} to={{ nodeId: node.id, section: { page: 'type', typeId: type.id } }}
            badge={count(ws.resources.filter((r) => r.typeId === type.id))}
          />
        ))}
      </Item>
      <Item {...shared} name="Time slots" to={{ nodeId: node.id, section: { page: 'slots' } }} badge={count(ws.slots)} />
      <Item {...shared} name="Demand" to={{ nodeId: node.id, section: { page: 'demand' } }} badge={<small>{demandsIn(ws, node.id).length}</small>} />
      <Item
        {...shared} name="Schedule" to={{ nodeId: node.id, section: { page: 'schedule' } }}
        badge={problemCount > 0 && <span className="count" title="Problems in the schedule">{problemCount}</span>}
      />
    </>
  )
}

interface ItemProps {
  name: string
  kind: string
  to: Location
  current: Location
  onOpen: (location: Location) => void
  badge?: ReactNode
  children?: ReactNode
}

function Item({ name, kind, to, current, onOpen, badge, children }: ItemProps) {
  const [open, setOpen] = useState(true)
  return (
    <li>
      <div className={children ? 'tree-row' : 'tree-row leaf'}>
        {children && (
          <button className="toggle" aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} ${name}`} onClick={() => setOpen(!open)}>
            {open ? '▼' : '▶'}
          </button>
        )}
        <button className={`tree-node ${kind}`} aria-current={sameLocation(to, current) ? 'page' : undefined} onClick={() => onOpen(to)}>
          <span className="tree-name">{name}</span>
          {badge}
        </button>
      </div>
      {children && open && <ul>{children}</ul>}
    </li>
  )
}
