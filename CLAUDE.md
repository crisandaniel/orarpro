# CLAUDE.md

OrarPro v2: generator de orare, în module mici. Citește README.md pentru model și pentru cum se extinde.

- `npm run dev`, `npm test`, `npm run build` (include verificarea de tipuri)
- `src/engine/`: logica pură, testată, fără React și fără acces la browser
- `src/ui/`: interfața React; datele stau în localStorage
- Scopul e simplitatea: nu adăuga login, plăți, bază de date sau solver până nu sunt cerute
- Un tip nou de regulă sau condiție se adaugă lângă cele existente, fără să le modifice
- Codul vechi e pe branch-ul `old`
