import { describe, expect, it } from 'vitest'
import { availability } from '../src/engine/availability'
import { orthodoxEaster, romanianHolidays, timesOverlap } from '../src/engine/calendar'
import { ruleError } from '../src/engine/rules'
import { canHoldResources, moveNode, removeNode } from '../src/engine/tree'
import type { Rule, Workspace } from '../src/engine/types'
import { parseWorkspace, validate } from '../src/engine/validate'
import example from '../src/example.json'

const fresh = () => structuredClone(example) as unknown as Workspace
const deny = (when: Rule['when']): Rule => ({ id: 'x', type: 'deny', when })

/** One line per resource: the initials of the free slots on each day. */
const summary = (ws: Workspace, nodeId: string) =>
  Object.fromEntries(availability(ws, nodeId).map(({ resource, days }) => [
    resource.name,
    days.map((d) => d.slots.filter((s) => !s.denials.length).map((s) => s.slot.name.at(0)).join('') || '-').join(' '),
  ]))

describe('availability', () => {
  it('produces the agreed table for the restaurant', () => {
    expect(summary(fresh(), 'demo-restaurant')).toEqual({
      Ana: '- ME M M ME - -',
      Ion: 'ME ME M M ME - -',
    })
  })

  it('shows every blocking rule and where it comes from', () => {
    const ana = availability(fresh(), 'ou-dining')[0]
    const saturday = ana.days[5].slots[0]
    expect(saturday.denials).toEqual([
      { ruleId: 'r-weekend', source: { kind: 'node', id: 'demo-restaurant', name: 'Demo Restaurant' }, text: 'Not on weekends' },
    ])
  })

  it('inherits OU rules without affecting sibling branches', () => {
    const ws = fresh()
    const before = summary(ws, 'ou-schools')
    ws.nodes.find((n) => n.id === 'ou-restaurants')!.rules.push(deny({ day: 'tue' }))
    expect(summary(ws, 'demo-restaurant').Ion).toBe('ME - M M ME - -')
    expect(summary(ws, 'ou-schools')).toEqual(before)
  })

  it('a root rule applies to everyone', () => {
    const ws = fresh()
    ws.nodes[0].rules.push(deny({ date: '2027-01-08' }))
    for (const line of Object.values(summary(ws, 'root'))) expect(line.split(' ')[4]).toBe('-')
  })

  it('several conditions in one rule only apply together', () => {
    const ws = fresh()
    ws.resources.find((r) => r.id === 'ion')!.rules = [deny({ day: 'fri', time: { from: '18:00', to: '20:00' } })]
    expect(summary(ws, 'ou-kitchen').Ion).toBe('ME ME M M M - -')
  })
})

describe('calendar', () => {
  it('computes Orthodox Easter', () => {
    expect([2024, 2025, 2026, 2027].map(orthodoxEaster)).toEqual(['2024-05-05', '2025-04-20', '2026-04-12', '2027-05-02'])
  })
  it('knows the movable holidays of 2027', () => {
    const days = romanianHolidays(2027)
    for (const d of ['2027-04-30', '2027-05-03', '2027-06-20', '2027-06-21']) expect(days.has(d)).toBe(true)
  })
  it('compares times across midnight', () => {
    const night = { from: '22:00', to: '06:00' }
    expect(timesOverlap(night, { from: '05:00', to: '07:00' })).toBe(true)
    expect(timesOverlap(night, { from: '16:00', to: '24:00' })).toBe(true)
    expect(timesOverlap(night, { from: '06:00', to: '22:00' })).toBe(false)
  })
})

describe('tree', () => {
  it('removes everything below a node', () => {
    const ws = removeNode(fresh(), 'ou-restaurants')
    expect(ws.resources.map((r) => r.id)).toEqual(['popescu', 'lab'])
    expect(validate(ws)).toEqual([])
  })
  it('only lets OUs inside an organization hold resources', () => {
    const allowed = fresh().nodes.filter((n) => canHoldResources(fresh(), n.id)).map((n) => n.name)
    expect(allowed).toEqual(['Kitchen', 'Dining room', 'Teachers', 'Rooms'])
  })
  it('lists resources in tree order, so each OU stays together', () => {
    const ws = fresh()
    ws.resources.push({ id: 'dan', nodeId: 'ou-kitchen', name: 'Dan', tags: {}, rules: [] })
    expect(availability(ws, 'root').map((r) => r.resource.name)).toEqual(['Ion', 'Dan', 'Ana', 'Mr. Popescu', 'Chemistry lab'])
  })
  it('does not remove the root or create cycles', () => {
    const ws = fresh()
    expect(removeNode(ws, 'root')).toBe(ws)
    expect(moveNode(ws, 'ou-restaurants', 'ou-dining')).toBe(ws)
  })
  it('a moved node takes on the rules of its new parent', () => {
    const ws = moveNode(fresh(), 'demo-restaurant', 'ou-schools')
    expect(summary(ws, 'demo-restaurant').Ion).toBe('ME ME - - ME - -')
  })
})

describe('validation', () => {
  it('accepts the example', () => expect(validate(example)).toEqual([]))

  it('rejects unknown or empty rules', () => {
    expect(ruleError({ id: 'a', type: 'allow', when: {} })).toMatch('unknown')
    expect(ruleError({ id: 'a', type: 'deny', when: {} })).toMatch('any condition')
    expect(ruleError({ id: 'a', type: 'deny', when: { weeknd: true } })).toMatch('weeknd')
    expect(ruleError({ id: 'a', type: 'deny', when: { day: 'monday' } })).toMatch('day')
  })

  it('rejects cycles, missing references, bad periods and broken JSON', () => {
    const cycle = fresh()
    cycle.nodes.find((n) => n.id === 'ou-restaurants')!.parentId = 'ou-dining'
    expect(validate(cycle).join()).toMatch('not connected to the root')
    const orphan = fresh()
    orphan.resources[0].nodeId = 'missing'
    expect(validate(orphan).join()).toMatch('does not exist')
    const period = fresh()
    period.calendar.end = '2027-12-31'
    expect(validate(period).join()).toMatch('at most')
    expect(parseWorkspace('{')).toEqual({ errors: ['The file is not valid JSON.'] })
    for (const junk of [null, [], {}, { version: 1 }, { version: 1, calendar: { country: 'RO' }, nodes: [null], slots: [], resources: [] }]) {
      expect(validate(junk).length).toBeGreaterThan(0)
    }
  })
})
