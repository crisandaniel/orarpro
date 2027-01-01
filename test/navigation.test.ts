import { expect, it } from 'vitest'
import type { Workspace } from '../src/engine/types'
import { resolveScope, scopes } from '../src/ui/navigation'
import example from './fixture.json'

const ws = example as unknown as Workspace

it('offers organizations and the OUs above them, not the OUs inside', () => {
  expect(scopes(ws).map((s) => s.node.name)).toEqual(['Root', 'Restaurants', 'Demo Restaurant', 'Schools', 'Demo School'])
})

it('keeps the filter while the page is inside it, otherwise follows the page', () => {
  expect(resolveScope(ws, 'ou-restaurants', 'ou-kitchen').id).toBe('ou-restaurants')
  expect(resolveScope(ws, 'ou-restaurants', 'demo-school').id).toBe('demo-school')
  expect(resolveScope(ws, 'deleted', 'ou-kitchen').id).toBe('demo-restaurant')
})
