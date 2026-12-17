# QHSE.RE : consignes pour Claude

@AGENTS.md

- Langue : interface, messages et documentation en français.
- Après chaque modification qui fonctionne : commit, puis push sur GitHub (demande du propriétaire).
- Avant de livrer : `npx tsc --noEmit`, `npm run build`, puis `npm run test:e2e` (Playwright, ordinateur et mobile).
  Regarder les captures dans `test-results/captures/`.
- Design : utiliser les skills du dossier `.claude/skills` : `impeccable` (mode « Operate » : interface métier),
  `design-taste-frontend` (taste) et ceux d’Emil Kowalski (`emil-design-eng`, animations, `fix-layout-shift`, `break-ui`…).
  Les hooks automatiques d’impeccable ne sont pas activés (ils téléchargent et exécutent un binaire).
- Les maquettes peuvent venir de Figma (connecteur Figma).
- Sécurité : toute lecture ou écriture de données passe par `getCtx()` et est filtrée par `organizationId`.
  Les droits par rôle sont dans `src/lib/permissions.ts`. Chaque Server Action revérifie les droits.
- Ajouter un champ à un module : `prisma/schema.prisma` + migration, puis `src/lib/modules.ts`.
