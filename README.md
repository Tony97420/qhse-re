# QHSE.RE

Logiciel de gestion QHSE (qualité, hygiène, sécurité, environnement), multi-entreprises.

**Terrain** : contrôles par grilles (quotidien, hebdomadaire, mensuel des citernes, évaluation de conduite
Vivo Energy), saisie point par point sur téléphone avec signature, écarts transformés en actions ; éditeur de
grilles sans développement ; stop work avec alerte au tableau de bord ; fiche d’incident élargie ; demandes
d’intervention ; sites, flotte et sous-traitants.

**Contrôles pétroliers** (auditeur, camion à l’arrêt ou audit en station) : Safe to Load (EN-LOG 003), Safe to Operate
(EN-LOG 019, tracteur, porteur citerne, citerne, tous les 6 mois) et audit opérationnel v4 (EN-LOG 013), signatures du
chauffeur et du responsable, fiche PDF à la présentation de l’Excel d’origine (`src/lib/fiche-pdf.ts`). Réservés à
l’encadrement.

**Hors connexion** : après une première ouverture avec du réseau, toutes les fiches de contrôle s’ouvrent sans réseau (`/hors-connexion`).
Réponses, photos et signatures sont gardées sur l’appareil (IndexedDB) puis envoyées au retour du réseau, sans doublon : l’appareil donne
un identifiant à chaque contrôle et à chaque photo, unique en base. Chaque fiche est rattachée à son auteur : un autre compte sur la même
tablette ne peut ni l’ouvrir ni l’envoyer. Les données gardées ne sont pas chiffrées par l’application : verrouillez les tablettes.
Code : `src/lib/hors-connexion`, `src/sw`, `src/lib/soumission.ts`. Humeur, météo, stop work et incidents demandent du réseau.

**Modules** : tableau de bord, évaluation des risques (DUER), situations dangereuses avec photo,
accidents et incidents, plans de prévention, suivi des expositions, plan d’actions, documents
qualité (codification et versions), équipements et maintenance, stock, écran d’affichage,
utilisateurs et rôles, journal d’activité.

**Planning** : le logisticien importe le planning Excel du jour ou saisit les lignes ; chaque salarié voit ses propres
tournées dès l’accueil. Le fichier est lu dans le navigateur : congés et arrêts de travail ne sont ni affichés ni envoyés.

**Avant le départ** : pour chaque véhicule prévu au planning, le chauffeur indique son humeur (vert, orange, rouge, message
obligatoire pour orange et rouge), fait les contrôles dus, puis vérifie la route et la météo.
Le quotidien est demandé chaque jour ; l’hebdomadaire le vendredi et le mensuel le dernier jour ouvré du mois, une fois par véhicule
(`src/lib/calendrier-controles.ts`, jours fériés de La Réunion compris), jamais les deux le même matin. Un camion qui n’a pas roulé
le jour prévu fait le contrôle à son prochain départ.
L’écran « Départs » montre aux responsables les retards et les défauts : ils autorisent ou refusent le départ, rien n’est bloqué
d’office. L’humeur n’est lue que par les personnes désignées dans « Utilisateurs », et n’apparaît ni au journal ni dans les e-mails.
Ces personnes reçoivent une notification sur leur téléphone, application fermée ; sans réponse en trois minutes, la suivante
est prévenue.

**Rôles** : administrateur, animateur QHSE, manager, logisticien (accès du salarié, plus le planning), salarié (le salarié signale et consulte les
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
