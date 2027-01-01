# OrarPro v2

A schedule generator built from small modules. Four exist so far: **availability**
(who can work, and when), **demand** (how many are needed, and whether enough are available) the
**schedule** (who works when, with everything that is wrong with it) and the **generator** (fills the schedule). No login, no database, no solver.

The old version is on the `old` branch.

## Getting started

Requires Node 22.12 or newer (`nvm use` picks it up from `.nvmrc`).

```bash
npm install
npm run dev       # http://localhost:5173
npm test
```

With Docker: `docker compose up --build`, then http://localhost:8080

## The model

- **Node** (`root`, `ou`, `org`): the tree. Rules are inherited from the top down.
- **Slot**: a time range that applies to everything under its node.
- **Resource type**: what a resource is (Teacher, Room, Employee). It lists the required tags and the
  values each one accepts. Types are inherited like rules, and editing one updates its resources.
- **Resource**: a person, a room, anything. It has a type, a value for each of its tags, and lives on an
  organization or in one of its OUs.
- **Demand**: how many resources of a type are needed in some slots, with a minimum and an ideal. Asked for by
  a node (filled from below it) or by a resource (filled from its organization). Not inherited.
- **Rule**: can be attached to a node, a slot or a resource. A single `deny` is enough to block.
- **Limit**: a kind of rule about what one resource may be assigned (hours per day and week, rest, days in a row). All
  inherited limits apply, so the strictest wins.
- **Assignment**: a resource filling a demand in a slot on a date. Bad ones are allowed and reported
  (`src/engine/schedule.ts`), never blocked.
- **Placeholder**: a place nobody fills, i.e. below a demand's minimum. Not stored, only counted.
- **Generator** (`src/engine/generate.ts`): fills the empty places with as few placeholders as possible, then as
  close to the ideals as possible. Never
  breaks a rule, keeps what is already there. Runs in the browser with HiGHS (WebAssembly), in a worker.

Full example: [`src/example.json`](src/example.json). Exports use the same format. "Generic" in
it is a small, abstract organization with one case of every feature; extend it first, tests run on it.

## Adding things

- **New condition** (e.g. "during school breaks"): its type in `When` (`src/engine/types.ts`), an entry
  in `CONDITIONS` (`src/engine/rules.ts`) and its input in `src/ui/RuleEditor.tsx`.
- **New rule type**: its type in `Rule` and an entry in `RULES`.

`src/engine/` does not depend on the UI. New features get their own page: a section in `Section`
(`src/ui/navigation.ts`), an entry in `Tree.tsx` and a page component shown by `App.tsx`.

## Roadmap

1. ~~Availability~~
2. ~~Demand~~
3. ~~Schedule by hand, with limits: hours per day and week, rest, days in a row~~
4. ~~Generator~~
5. Preferences
