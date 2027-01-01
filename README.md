# OrarPro v2

Generator de orare, construit pe module mici. Acum există doar primul: **disponibilitatea**
(cine poate și când). Fără login, fără bază de date, fără solver.

Versiunea veche e pe branch-ul `old`.

## Pornire

```bash
npm install
npm run dev       # http://localhost:5173
npm test
```

Cu Docker: `docker compose up --build`, apoi http://localhost:8080

## Modelul

- **Nod** (`root`, `ou`, `org`): arborele. Regulile se moștenesc de sus în jos.
- **Slot**: un interval orar, valabil pentru tot ce e sub nodul lui.
- **Resursă**: om, sală, orice. Are taguri libere.
- **Regulă**: se poate pune pe nod, slot sau resursă. Un singur `deny` e de ajuns ca să blocheze.

Exemplu complet: [`src/example.json`](src/example.json). Aceeași formă o are și exportul.

## Cum adaugi ceva

- **Condiție nouă** (ex. „în vacanță”): tipul în `When` (`src/engine/types.ts`), o intrare în
  `CONDITIONS` (`src/engine/rules.ts`) și una în `CHOICES` (`src/ui/RuleEditor.tsx`).
- **Tip nou de regulă**: tipul în `Rule` și o intrare în `RULES`.

`src/engine/` nu depinde de interfață.

## Ce urmează

1. ~~Disponibilitate~~
2. Necesar: câți oameni cere fiecare interval
3. Alocare: solverul (proiectul `orarpro-solver`)
4. Limite: ore pe săptămână, repaus
5. Preferințe
