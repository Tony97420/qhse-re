# Mise en ligne de QHSE.RE sur un serveur (VPS LWS)

## Avant de commencer
- Un VPS Linux (Debian ou Ubuntu) chez LWS, **sur l’offre certifiée HDS** si de vraies données de santé
  (accidents, expositions) y sont enregistrées. Vérifier l’hébergeur sur la liste de l’ANS :
  https://esante.gouv.fr/produits-services/cybersecurite/hds
- Le nom de domaine `qhse.re` pointé vers l’adresse IP du serveur (enregistrement DNS A).

## Installation (une seule fois)
```sh
# Sur le serveur
curl -fsSL https://get.docker.com | sh
git clone https://github.com/<compte>/qhse-re.git && cd qhse-re/deploy
cp .env.example .env
# Remplir .env : générer les deux secrets avec
openssl rand -hex 24   # POSTGRES_PASSWORD
openssl rand -hex 32   # BETTER_AUTH_SECRET
docker compose up -d --build
```
Ouvrir https://qhse.re : la page « Installation » crée l’entreprise et le compte administrateur.
Le certificat HTTPS est obtenu automatiquement par Caddy.

## Mettre à jour
```sh
cd qhse-re && git pull && cd deploy && docker compose up -d --build
```
Les migrations de base de données s’appliquent au démarrage de l’application.

## Sauvegardes
- Le service `backup` fait un `pg_dump` complet **chaque jour** dans `deploy/backups/`
  (fichiers joints compris), et supprime les sauvegardes de plus de 30 jours (`RETENTION_DAYS`).
- **Copie hors du serveur** : à faire en plus, par exemple avec la sauvegarde externe de LWS,
  ou un `rsync` quotidien vers un autre stockage situé en France.
- Restaurer une sauvegarde :
  ```sh
  docker compose exec -T db pg_restore -U qhse -d qhse --clean < backups/qhse_AAAA-MM-JJ_HHMM.dump
  ```

## Veille réglementaire automatique
1. Créer un compte gratuit sur https://piste.gouv.fr, créer une application et l’abonner à l’API « Légifrance ».
2. Copier ses identifiants dans `deploy/.env` (`LEGIFRANCE_CLIENT_ID`, `LEGIFRANCE_CLIENT_SECRET`) et choisir un `CRON_SECRET`.
3. `docker compose up -d` puis, sur le serveur, ajouter la tâche hebdomadaire (lundi 7 h, heure de La Réunion) avec `crontab -e` :
   ```
   0 3 * * 1 curl -fsS -H "Authorization: Bearer <CRON_SECRET>" https://qhse.re/api/veille > /dev/null
   ```
Sur la préversion Vercel, la tâche est déclarée dans `vercel.json` : il suffit d’ajouter les mêmes variables dans le projet Vercel.

## Reprise de l’historique du plan d’actions (EN-QUA 011)
Une seule fois, **sur le serveur définitif** (le fichier contient des données réelles) :
```sh
cd qhse-re && npm ci
# Essai : lit et normalise le fichier, affiche le bilan, n’écrit rien
DATABASE_URL=postgresql://qhse:<mot de passe>@localhost:5432/qhse npx tsx scripts/import-plan-actions.ts "EN-QUA 011.xlsx" --entreprise "<nom de l’entreprise>" --essai
# Import réel : même commande sans --essai
```
La base doit être joignable depuis le serveur (exposer le port 5432 sur 127.0.0.1 le temps de l’import, ou lancer la commande dans un conteneur Node relié au réseau de `docker compose`).
Chaque ligne devient un constat, « Action corrective » et « Action préventive » deviennent ses actions ; les valeurs hors liste sont gardées dans « Commentaires ».

## Reprise de l’annuaire et du parc
Une seule fois, **sur le serveur définitif** (données réelles), comme pour le plan d’actions :
```sh
DATABASE_URL=… npx tsx scripts/import-referentiels.ts --entreprise "<nom de l’entreprise>" --groupe "Groupe INCANA" \
  --annuaire "ANNUAIRE TELEPHONIQUE SALARIALE.xlsx" --parc "SUIVI_PARC_SRTI_2025.xlsm" --essai
# puis la même commande sans --essai
```
- Annuaire → Personnes, et les sociétés citées deviennent des filiales du groupe.
- Onglet « Flotte » → véhicules (code parc, catégorie, secteur, compteur, mise en circulation, société).
- Onglet « A » → échéances du parc (visite technique, limiteur, chronotachygraphe, extincteurs, VGP…).
- Relançable sans doublon. Les logos se déposent ensuite dans Ressources › Sociétés.

## Itinéraire et météo
Rien à créer : les deux services sont gratuits et sans clé.
- Itinéraire et adresses : Géoplateforme de l’IGN (`data.geopf.fr`), calcul pour une voiture.
- Météo : MET Norway (`api.met.no`). Le service demande que l’application s’identifie : renseigner `METEO_USER_AGENT`,
  par exemple `qhse/1.0 contact@mondomaine.re` (par défaut sur le serveur : l’adresse du site ; à ajouter aussi dans Vercel).
Le serveur doit pouvoir joindre ces deux adresses. Seules des coordonnées et des adresses de sites y sont envoyées.
