import loadHighs from 'highs'
import { beforeAll, expect, it } from 'vitest'
import { generate, type Solve } from '../src/engine/generate'
import { problems, schedule } from '../src/engine/schedule'
import type { Assignment, Workspace } from '../src/engine/types'
import { validate } from '../src/engine/validate'
import demo from '../src/example.json'

let solve: Solve
beforeAll(async () => {
  const highs = await loadHighs()
  solve = async (lp) => {
    const result = highs.solve(lp)
    return {
      values: Object.fromEntries(Object.entries(result.Columns).map(([k, c]) => [k, 'Primal' in c ? c.Primal : NaN])),
      optimal: result.Status === 'Optimal',
    }
  }
})

const fresh = (assignments: Assignment[] = []) => ({ ...(structuredClone(demo) as unknown as Workspace), assignments })

async function run(ws: Workspace, orgId: string) {
  const { assignments, optimal } = await generate(ws, orgId, solve)
  const after = { ...ws, assignments: [...ws.assignments, ...assignments] }
  const missing = schedule(after, orgId).flatMap((r) => r.days.flatMap((d) => d.slots.map((s) => Math.max(0, r.demand.min - s.assigned.length))))
  const belowIdeal = schedule(after, orgId).flatMap((r) => r.days.flatMap((d) => d.slots.map((s) => Math.max(0, r.demand.ideal - s.assigned.length))))
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
  return { after, added: assignments, optimal, missing: sum(missing), belowIdeal: sum(belowIdeal) }
}

it.each([
  // The numbers were also found by a separate model in OR-Tools CP-SAT.
  ['generic-org', 14, 27],
  ['demo-restaurant', 12, 42],
  ['demo-school', 0, 0],
  ['demo-factory', 113, 192],
])('fills %s without breaking anything, leaving %i below the minimums and %i below the ideals', async (org, missing, belowIdeal) => {
  const result = await run(fresh(), org)
  expect(result.optimal).toBe(true)
  expect(problems(result.after, org)).toEqual([])
  expect(validate(result.after)).toEqual([])
  expect(result.missing).toBe(missing)
  expect(result.belowIdeal).toBe(belowIdeal)
})

it('keeps what is already there and adds nothing the second time', async () => {
  const mine: Assignment = { demandId: 'demand-1', resourceId: 'a2', slotId: 'generic-org-s1', date: '2027-01-12' } // A2 cannot on Tuesdays
  const first = await run(fresh([mine]), 'generic-org')
  expect(first.after.assignments).toContainEqual(mine)
  expect(problems(first.after, 'generic-org').map((p) => p.text)).toEqual(['Unavailable for S1 on 12 Jan: Not on Tuesdays'])
  expect((await run(first.after, 'generic-org')).added).toEqual([])
})

it('never adds a problem, whatever the limits and the existing schedule', async () => {
  let seed = 7
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  for (let round = 0; round < 60; round++) {
    const ws = fresh()
    const org = ws.nodes.find((n) => n.id === 'generic-org')!
    org.rules = [
      { id: 'l1', type: 'max_hours_day', value: 4 + random(3) * 4 },
      { id: 'l2', type: 'max_hours_week', value: 4 + random(8) * 4 },
      { id: 'l3', type: 'min_rest', value: 6 + random(30) },
      { id: 'l4', type: 'max_days_in_row', value: 1 + random(4) },
    ]
    const people = ws.resources.filter((r) => r.typeId === 't-a')
    for (let i = random(6); i > 0; i--) {
      // Also outside the period, where the limits still count them.
      const a = { demandId: 'demand-2', resourceId: people[random(people.length)].id, slotId: 'generic-org-s2', date: `2027-01-${String(8 + random(12)).padStart(2, '0')}` }
      if (!ws.assignments.some((b) => JSON.stringify(a) === JSON.stringify(b))) ws.assignments.push(a)
    }
    const before = problems(ws, 'generic-org').map((p) => p.text)
    const { after } = await run(ws, 'generic-org')
    expect(problems(after, 'generic-org').map((p) => p.text)).toEqual(before)
  }
})
