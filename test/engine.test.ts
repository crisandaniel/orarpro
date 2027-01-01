import { describe, expect, it } from 'vitest'
import { availability } from '../src/engine/availability'
import { orthodoxEaster, romanianHolidays, timesOverlap } from '../src/engine/calendar'
import { ruleError } from '../src/engine/rules'
import { moveNode, removeNode } from '../src/engine/tree'
import type { Rule, Workspace } from '../src/engine/types'
import { parseWorkspace, validate } from '../src/engine/validate'
import example from '../src/example.json'

const fresh = () => structuredClone(example) as unknown as Workspace
const deny = (when: Rule['when']): Rule => ({ id: 'x', type: 'deny', when })

/** O linie pe resursă: inițialele sloturilor libere din fiecare zi. */
const summary = (ws: Workspace, nodeId: string) =>
  Object.fromEntries(availability(ws, nodeId).map(({ resource, days }) => [
    resource.name,
    days.map((d) => d.slots.filter((s) => !s.denials.length).map((s) => s.slot.name.at(0)).join('') || '-').join(' '),
  ]))

describe('disponibilitate', () => {
  it('dă exact tabelul stabilit pentru restaurant', () => {
    expect(summary(fresh(), 'restaurant-demo')).toEqual({
      Ana: '- DS D D DS - -',
      Ion: 'DS DS D D DS - -',
    })
  })

  it('arată toate regulile care blochează și de unde vin', () => {
    const ana = availability(fresh(), 'ou-sala')[0]
    const saturday = ana.days[5].slots[0]
    expect(saturday.denials).toEqual([
      { ruleId: 'r-weekend', source: { kind: 'node', id: 'restaurant-demo', name: 'Restaurant Demo' }, text: 'Nu în weekend' },
    ])
  })

  it('moștenește regulile OU-ului, fără să afecteze ramurile vecine', () => {
    const ws = fresh()
    const before = summary(ws, 'ou-scoli')
    ws.nodes.find((n) => n.id === 'ou-restaurante')!.rules.push(deny({ day: 'tue' }))
    expect(summary(ws, 'restaurant-demo').Ion).toBe('DS - D D DS - -')
    expect(summary(ws, 'ou-scoli')).toEqual(before)
  })

  it('o regulă de la rădăcină se aplică tuturor', () => {
    const ws = fresh()
    ws.nodes[0].rules.push(deny({ date: '2027-01-08' }))
    for (const line of Object.values(summary(ws, 'root'))) expect(line.split(' ')[4]).toBe('-')
  })

  it('mai multe condiții într-o regulă se aplică doar împreună', () => {
    const ws = fresh()
    ws.resources.find((r) => r.id === 'ion')!.rules = [deny({ day: 'fri', time: { from: '18:00', to: '20:00' } })]
    expect(summary(ws, 'ou-bucatarie').Ion).toBe('DS DS D D D - -')
  })
})

describe('calendar', () => {
  it('calculează Paștele ortodox', () => {
    expect([2024, 2025, 2026, 2027].map(orthodoxEaster)).toEqual(['2024-05-05', '2025-04-20', '2026-04-12', '2027-05-02'])
  })
  it('știe sărbătorile mobile din 2027', () => {
    const days = romanianHolidays(2027)
    for (const d of ['2027-04-30', '2027-05-03', '2027-06-20', '2027-06-21']) expect(days.has(d)).toBe(true)
  })
  it('compară ore peste miezul nopții', () => {
    const night = { from: '22:00', to: '06:00' }
    expect(timesOverlap(night, { from: '05:00', to: '07:00' })).toBe(true)
    expect(timesOverlap(night, { from: '16:00', to: '24:00' })).toBe(true)
    expect(timesOverlap(night, { from: '06:00', to: '22:00' })).toBe(false)
  })
})

describe('arbore', () => {
  it('șterge tot ce e sub nod', () => {
    const ws = removeNode(fresh(), 'ou-restaurante')
    expect(ws.resources.map((r) => r.id)).toEqual(['popescu', 'lab'])
    expect(validate(ws)).toEqual([])
  })
  it('nu șterge rădăcina și nu creează cicluri', () => {
    const ws = fresh()
    expect(removeNode(ws, 'root')).toBe(ws)
    expect(moveNode(ws, 'ou-restaurante', 'ou-sala')).toBe(ws)
  })
  it('un nod mutat preia regulile noului părinte', () => {
    const ws = moveNode(fresh(), 'restaurant-demo', 'ou-scoli')
    expect(summary(ws, 'restaurant-demo').Ion).toBe('DS DS - - DS - -')
  })
})

describe('validare', () => {
  it('acceptă exemplul', () => expect(validate(example)).toEqual([]))

  it('respinge reguli necunoscute sau goale', () => {
    expect(ruleError({ id: 'a', type: 'allow', when: {} })).toMatch('necunoscut')
    expect(ruleError({ id: 'a', type: 'deny', when: {} })).toMatch('nicio condiție')
    expect(ruleError({ id: 'a', type: 'deny', when: { weeknd: true } })).toMatch('weeknd')
    expect(ruleError({ id: 'a', type: 'deny', when: { day: 'luni' } })).toMatch('day')
  })

  it('respinge cicluri, referințe lipsă, perioade greșite și JSON stricat', () => {
    const cycle = fresh()
    cycle.nodes.find((n) => n.id === 'ou-restaurante')!.parentId = 'ou-sala'
    expect(validate(cycle).join()).toMatch('nu e legat de rădăcină')
    const orphan = fresh()
    orphan.resources[0].nodeId = 'lipsa'
    expect(validate(orphan).join()).toMatch('nu există')
    const period = fresh()
    period.calendar.end = '2027-12-31'
    expect(validate(period).join()).toMatch('cel mult')
    expect(parseWorkspace('{')).toEqual({ errors: ['Fișierul nu e JSON valid.'] })
    for (const junk of [null, [], {}, { version: 1 }, { version: 1, calendar: { country: 'RO' }, nodes: [null], slots: [], resources: [] }]) {
      expect(validate(junk).length).toBeGreaterThan(0)
    }
  })
})
