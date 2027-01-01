# CLAUDE.md

OrarPro v2: a schedule generator built from small modules. See README.md for the model and how to extend it.

- `npm run dev`, `npm test`, `npm run build` (includes type checking)
- `src/engine/`: pure, tested logic, with no React and no browser access
- `src/ui/`: the React UI; data lives in localStorage
- Everything is in English: UI, code, comments and docs
- Keep it simple: no login, payments, database or solver until asked for
- Add new rule types and conditions next to the existing ones, without changing them
- The old code is on the `old` branch
