import { describe, expect, it } from 'vitest'
import { availability } from '../src/engine/availability'
import { orthodoxEaster, romanianHolidays, timesOverlap } from '../src/engine/calendar'
import { hoursInWeek, problems, problemsAdded, schedule } from '../src/engine/schedule'
import { addTag, removeTag, removeValue, renameTag, replaceValue } from '../src/engine/resourceTypes'
import { cleanUp } from '../src/engine/cleanUp'
import { candidates, coverage } from '../src/engine/demand'
import { ruleError } from '../src/engine/rules'
import { canHoldResources, moveNode, orgNodes, placesFor, removeNode, typesInOrg } from '../src/engine/tree'
import type { DenyRule, Rule, Workspace } from '../src/engine/types'
import { parseWorkspace, validate } from '../src/engine/validate'
import demo from '../src/example.json'
import example from './fixture.json'

const fresh = () => structuredClone(example) as unknown as Workspace
const deny = (when: DenyRule['when']): Rule => ({ id: 'x', type: 'deny', when })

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

  it('blocks a period, both ends included', () => {
    const ws = fresh()
    ws.resources.find((r) => r.id === 'ion')!.rules = [deny({ dates: { from: '2027-01-05', to: '2027-01-07' } })]
    expect(summary(ws, 'ou-kitchen').Ion).toBe('ME - - - ME - -')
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
  it('only lets organizations and their OUs hold resources', () => {
    const allowed = fresh().nodes.filter((n) => canHoldResources(fresh(), n.id)).map((n) => n.name)
    expect(allowed).toEqual(['Demo Restaurant', 'Kitchen', 'Dining room', 'Demo School'])
  })
  it('lists resources in tree order, so each OU stays together', () => {
    const ws = fresh()
    ws.resources.push({ id: 'dan', nodeId: 'ou-kitchen', typeId: 't-employee', name: 'Dan', tags: { role: ['cook'], level: ['junior'] }, rules: [] })
    expect(availability(ws, 'root').map((r) => r.resource.name)).toEqual(['Ion', 'Dan', 'Ana', 'Mr. Popescu', 'Chemistry lab'])
  })
  it('scopes types and places to one organization', () => {
    const ws = fresh()
    ws.nodes.push({ id: 'inner', parentId: 'ou-kitchen', kind: 'org', name: 'Inner', rules: [] })
    ws.resourceTypes.push({ id: 't-oven', nodeId: 'ou-kitchen', name: 'Oven', tags: [] })
    expect(orgNodes(ws, 'demo-restaurant').map((n) => n.id)).toEqual(['demo-restaurant', 'ou-kitchen', 'ou-dining'])
    expect(typesInOrg(ws, 'demo-restaurant').map((t) => t.name)).toEqual(['Employee', 'Oven'])
    expect(placesFor(ws, 'demo-restaurant', 't-oven').map((n) => n.id)).toEqual(['ou-kitchen'])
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

describe('resource types', () => {
  const tagsOf = (ws: Workspace, id: string) => ws.resources.find((r) => r.id === id)!.tags

  it('gives the default of a new tag to existing resources of that type only', () => {
    const ws = addTag(fresh(), 't-employee', { key: 'shift', values: ['day', 'night'], multiple: false, default: 'day' })
    expect(tagsOf(ws, 'ana')).toEqual({ role: ['waiter'], level: ['senior'], shift: ['day'] })
    expect(tagsOf(ws, 'popescu')).not.toHaveProperty('shift')
    expect(validate(ws)).toEqual([])
  })
  it('requires a default when the type already has resources', () => {
    expect(() => addTag(fresh(), 't-room', { key: 'floor', values: ['1'], multiple: false, default: null })).toThrow('default')
  })
  it('renames tags and values everywhere', () => {
    const ws = renameTag(replaceValue(fresh(), 't-employee', 'level', 'junior', 'trainee'), 't-employee', 'level', 'seniority')
    expect(tagsOf(ws, 'ion')).toEqual({ role: ['cook'], seniority: ['trainee'] })
    expect(ws.resourceTypes[0].tags[1]).toEqual({ key: 'seniority', values: ['trainee', 'senior'], multiple: false, default: 'trainee' })
    expect(validate(ws)).toEqual([])
  })
  it('removes a value in use only by replacing it', () => {
    expect(() => removeValue(fresh(), 't-teacher', 'subject', 'physics')).toThrow('in use')
    const ws = replaceValue(fresh(), 't-teacher', 'subject', 'physics', 'chemistry')
    expect(tagsOf(ws, 'popescu').subject).toEqual(['chemistry'])
    expect(validate(ws)).toEqual([])
  })
  it('removes a tag from the type and its resources', () => {
    const ws = removeTag(fresh(), 't-teacher', 'contract')
    expect(tagsOf(ws, 'popescu')).toEqual({ subject: ['chemistry', 'physics'] })
    expect(validate(ws)).toEqual([])
  })
  it('does not move an OU away from the type its resources use', () => {
    const ws = fresh()
    expect(moveNode(ws, 'ou-kitchen', 'demo-school')).toBe(ws)
    expect(moveNode(ws, 'ou-kitchen', 'ou-dining')).not.toBe(ws)
  })
  it('rejects resources that do not match their type', () => {
    const broken = (change: (ws: Workspace) => void) => { const ws = fresh(); change(ws); return validate(ws).join() }
    expect(broken((ws) => { ws.resources[0].tags.role = ['pilot'] })).toMatch('does not accept')
    expect(broken((ws) => { ws.resources[0].tags.role = [] })).toMatch('required')
    expect(broken((ws) => { ws.resources[0].tags.role = ['cook', 'waiter'] })).toMatch('single value')
    expect(broken((ws) => { ws.resources[0].tags.color = ['red'] })).toMatch('not a tag')
    expect(broken((ws) => { ws.resources[0].typeId = 't-room' })).toMatch('not available')
    expect(broken((ws) => { ws.resourceTypes[0].tags[0].default = 'pilot' })).toMatch('default')
  })
})

describe('demand, on the generic organization', () => {
  const generic = () => structuredClone(demo) as unknown as Workspace
  /** One line per demand: free resources / minimum in each day's slot, or "-" when nothing is needed. */
  const table = (ws: Workspace) => coverage(ws, 'generic-org').map(({ demand, days }) =>
    days.map((d) => d.slots.map((s) => `${s.available.length}/${demand.min}${s.status === 'short' ? '!' : ''}`).join(',') || '-').join(' '))

  it('compares what is needed with who is free', () => {
    expect(table(generic()).slice(0, 3)).toEqual([
      '2/2 1/2! 2/2 2/2 2/2 2/2 -', // OU 1, 2 x tag1=a: A2 is away on Tuesday, closed on Sunday
      '4/1 4/1 - 3/1 3/1 4/1 -', //   B1, 1 x tag2=x: B1 is stopped on Wednesday, A4 is away on Thursday and Friday
      '- - - - - 5/4 -', //           whole organization, Saturday only: everyone but A5
    ])
  })
  it('fills a node from below it and a resource from its whole organization', () => {
    const ws = generic()
    const names = (i: number) => candidates(ws, ws.demands[i]).map((r) => r.name)
    expect(names(0)).toEqual(['A1', 'A2'])
    expect(names(1)).toEqual(['A1', 'A3', 'A4', 'A5'])
  })
  it('follows changes to the resource type', () => {
    const renamed = renameTag(replaceValue(generic(), 't-a', 'tag1', 'a', 'z'), 't-a', 'tag1', 'kind')
    expect(renamed.demands[0].tags).toEqual({ kind: ['z'] })
    expect(table(renamed)).toEqual(table(generic()))
    expect(validate(renamed)).toEqual([])
    const ws = generic()
    ws.resources = ws.resources.filter((r) => r.typeId !== 't-a')
    expect(() => removeValue(ws, 't-a', 'tag1', 'a')).toThrow('in use')
  })
  it('drops demands whose owner or slots are gone', () => {
    const ws = generic()
    ws.resources = ws.resources.filter((r) => r.id !== 'b1')
    ws.slots = ws.slots.filter((s) => s.id !== 'generic-org-s3')
    const ids = cleanUp(ws).demands.map((d) => d.id)
    expect(ids).toContain('demand-1')
    expect(ids).not.toContain('demand-2')
    expect(ids).not.toContain('demand-3')
    expect(validate(cleanUp(removeNode(generic(), 'generic-org')))).toEqual([])
  })
  it('rejects broken demands and accepts files from before demand existed', () => {
    for (const change of [{ min: 3, ideal: 2 }, { min: 1.5 }, { slotIds: [] }, { days: ['monday'] }, { tags: { tag1: ['nope'] } }, { owner: { kind: 'node', id: 'root' } }]) {
      const ws = generic()
      Object.assign(ws.demands[0], change)
      expect(validate(ws)).toHaveLength(1)
    }
    const { demands: _, assignments: __, ...old } = generic()
    expect(parseWorkspace(JSON.stringify(old))).toMatchObject({ workspace: { demands: [], assignments: [] } })
  })
  it('blocks several days with one rule', () => {
    const ws = fresh()
    ws.resources.find((r) => r.id === 'ion')!.rules = [deny({ days: ['fri', 'tue'] })]
    expect(summary(ws, 'ou-kitchen').Ion).toBe('ME - M M - - -')
    expect(availability(ws, 'ou-kitchen')[0].days[1].slots[0].denials[0].text).toBe('Not on Tuesdays and Fridays')
  })
})

describe('schedule, on the generic organization', () => {
  const generic = () => structuredClone(demo) as unknown as Workspace
  const texts = (ws: Workspace) => problems(ws, 'generic-org').map((p) => `${p.resourceId}: ${p.text}`)

  it('reports one problem of every kind', () => {
    expect(texts(generic())).toEqual([
      'a1: 8 h on 11 Jan, at most 6',
      'a1: 20 h in the week of 11 Jan, at most 12',
      'a1: 16 h rest between S2 on 11 Jan and S1 on 12 Jan, at least 18',
      'a1: 4 days in a row from 11 Jan, at most 3',
      'a2: Unavailable for S1 on 12 Jan: Not on Tuesdays',
      'a4: In two places at once: S2 on 11 Jan and S2 on 11 Jan',
      'a4: 8 h on 11 Jan, at most 6',
    ])
  })
  it('counts shared demand among those already working', () => {
    const row = schedule(generic(), 'generic-org').find((r) => r.demand.shared)!
    // A1 has tag2=x and works S1 from Monday to Thursday; A2 works on Tuesday but has tag2=y.
    expect(row.days.map((d) => d.slots.map((s) => s.assigned.map((r) => r.name).join()).join())).toEqual(['A1', 'A1', 'A1', 'A1', '', '', ''])
  })
  it('previews what an assignment would break', () => {
    const ws = generic()
    const add = (resourceId: string, date: string) =>
      problemsAdded(ws, { demandId: 'demand-2', resourceId, slotId: 'generic-org-s2', date }).map((p) => p.kind)
    expect(add('a5', '2027-01-12')).toEqual([])
    expect(add('a4', '2027-01-14')).toEqual(['unavailable'])
    expect(add('a6', '2027-01-12')).toEqual(['mismatch'])
    expect(hoursInWeek(ws, 'a1', '2027-01-16')).toBe(20)
  })
  it('applies the strictest of the inherited limits, and only to their type', () => {
    const ws = generic()
    ws.assignments = ws.assignments.filter((a) => a.resourceId === 'a3')
    expect(texts(ws)).toEqual([])
    ws.nodes.find((n) => n.id === 'gen-ou-1')!.rules.push({ id: 'l1', type: 'max_hours_week', value: 2 })
    expect(texts(ws)).toEqual(['a3: 4 h in the week of 11 Jan, at most 2'])
    ws.nodes.find((n) => n.id === 'gen-ou-1')!.rules = [{ id: 'l1', type: 'max_hours_week', value: 2, typeId: 't-b' }]
    expect(texts(ws)).toEqual([])
  })
  it('measures rest across midnight and ignores breaks within a day', () => {
    const ws = fresh()
    ws.slots.push({ id: 'night', nodeId: 'demo-restaurant', name: 'Night', start: '22:00', end: '06:00', rules: [] })
    ws.nodes[0].rules = [{ id: 'rest', type: 'min_rest', value: 12 }]
    ws.demands = [{ id: 'd', owner: { kind: 'node', id: 'demo-restaurant' }, slotIds: ['s-morning', 'night'], days: [], typeId: 't-employee', tags: {}, min: 1, ideal: 1, shared: false }]
    const work = (...shifts: [string, string][]) => {
      ws.assignments = shifts.map(([date, slotId]) => ({ demandId: 'd', resourceId: 'ion', slotId, date }))
      return problems(ws, 'demo-restaurant').map((p) => p.text)
    }
    expect(work(['2027-01-04', 'night'], ['2027-01-05', 's-morning'])).toEqual(['2 h rest between Night on 4 Jan and Morning on 5 Jan, at least 12'])
    expect(work(['2027-01-04', 's-morning'], ['2027-01-04', 'night'])).toEqual([])
    expect(work(['2027-01-04', 's-morning'], ['2027-01-05', 's-morning'])).toEqual([])
  })
  it('cleans up after deleted demands, people and types', () => {
    const ws = generic()
    ws.demands = ws.demands.filter((d) => d.id !== 'demand-1')
    ws.resources = ws.resources.filter((r) => r.id !== 'a4')
    expect(cleanUp(ws).assignments.map((a) => a.resourceId)).toEqual(['a1', 'a3'])
    ws.resourceTypes = ws.resourceTypes.filter((t) => t.id !== 't-a')
    ws.resources = ws.resources.filter((r) => r.typeId !== 't-a')
    expect(validate(cleanUp(ws))).toEqual([])
  })
  it('rejects bad limits and assignments', () => {
    expect(ruleError({ id: 'x', type: 'max_hours_week', value: 0 })).toMatch('number')
    expect(ruleError({ id: 'x', type: 'min_rest', value: '12' })).toMatch('number')
    const ws = generic()
    ws.assignments.push(ws.assignments[0], { ...ws.assignments[0], resourceId: 'nobody' })
    expect(validate(ws)).toHaveLength(2)
  })
})

describe('validation', () => {
  it('accepts the example', () => expect(validate(example)).toEqual([]))

  it('accepts the demo data, where everyone is available at least once', () => {
    expect(validate(demo)).toEqual([])
    const stuck = availability(demo as unknown as Workspace, 'root')
      .filter(({ days }) => !days.some((d) => d.slots.some((s) => s.denials.length === 0)))
      .map((r) => r.resource.name)
    expect(stuck).toEqual([])
  })

  it('rejects unknown or empty rules', () => {
    expect(ruleError({ id: 'a', type: 'allow', when: {} })).toMatch('unknown')
    expect(ruleError({ id: 'a', type: 'deny', when: {} })).toMatch('any condition')
    expect(ruleError({ id: 'a', type: 'deny', when: { weeknd: true } })).toMatch('weeknd')
    expect(ruleError({ id: 'a', type: 'deny', when: { day: 'monday' } })).toMatch('day')
    expect(ruleError(deny({ dates: { from: '2027-01-07', to: '2027-01-05' } }))).toMatch('dates')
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
    for (const junk of [null, [], {}, { version: 1 }, { version: 2 }, { version: 2, calendar: { country: 'RO' }, nodes: [null], slots: [], resourceTypes: [], resources: [], demands: [], assignments: [] }]) {
      expect(validate(junk).length).toBeGreaterThan(0)
    }
  })
})
