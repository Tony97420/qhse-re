# QHSE.RE

Logiciel de gestion QHSE (qualité, hygiène, sécurité, environnement), multi-entreprises.

**Modules** : tableau de bord, évaluation des risques (DUER), situations dangereuses avec photo,
accidents et incidents, plans de prévention, suivi des expositions, plan d’actions, documents
qualité (codification et versions), équipements et maintenance, stock, écran d’affichage,
utilisateurs et rôles, journal d’activité.

**Rôles** : administrateur, animateur QHSE, manager, salarié (le salarié signale et consulte les
documents diffusés).

## Technique
Next.js 16 et TypeScript, PostgreSQL avec Prisma 7, Better Auth (comptes, entreprises, double
authentification), tests Playwright sur ordinateur et mobile.

## Développement
```sh
cp .env.example .env          # puis renseigner DATABASE_URL et BETTER_AUTH_SECRET
npm install
npx prisma migrate dev
npm run db:seed                # entreprise de démonstration, 4 comptes (mot de passe : demo-qhse-2026)
npm run dev
```
Tests de bout en bout : `npm run build && npm run test:e2e` (base de démonstration requise).

## Mise en ligne
Voir [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md).
