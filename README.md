# OrarPro v2

A schedule generator built from small modules. Only the first one exists so far: **availability**
(who can work, and when). No login, no database, no solver.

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
- **Rule**: can be attached to a node, a slot or a resource. A single `deny` is enough to block.

Full example: [`src/example.json`](src/example.json). Exports use the same format.

## Adding things

- **New condition** (e.g. "during school breaks"): its type in `When` (`src/engine/types.ts`), an entry
  in `CONDITIONS` (`src/engine/rules.ts`) and one in `CHOICES` (`src/ui/RuleEditor.tsx`).
- **New rule type**: its type in `Rule` and an entry in `RULES`.

`src/engine/` does not depend on the UI. New features get their own page: a section in `Section`
(`src/ui/navigation.ts`), an entry in `Tree.tsx` and a page component shown by `App.tsx`.

## Roadmap

1. ~~Availability~~
2. Demand: how many people each slot needs
3. Assignment: the solver (the `orarpro-solver` project)
4. Limits: hours per week, rest time
5. Preferences
