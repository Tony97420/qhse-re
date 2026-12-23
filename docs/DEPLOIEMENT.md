# Mise en ligne de QHSE.RE sur un serveur (VPS LWS)

## Avant de commencer
- Un VPS Linux (Debian ou Ubuntu) chez LWS, **sur l’offre certifiée HDS** si de vraies données de santé
  (accidents, expositions) y sont enregistrées. Vérifier l’hébergeur sur la liste de l’ANS :
  https://esante.gouv.fr/produits-services/cybersecurite/hds
- Le nom de domaine `qhse.re` pointé vers l’adresse IP du serveur (enregistrement DNS A).

## Installation (une seule fois)
Le serveur est mis à jour **automatiquement par GitHub** à chaque fusion sur `main`
(`.github/workflows/deploiement-lws.yml`). Personne n’a besoin de s’y connecter ensuite.

1. Commander un VPS **Ubuntu 24.04**, 4 Go de RAM minimum, et noter le mot de passe root.
2. Faire pointer `qhse.re` et `www.qhse.re` (enregistrements A) vers l’adresse IP du VPS.
3. Se connecter en root (`ssh root@<IP>`), copier le contenu de `scripts/preparer-serveur.sh`
   dans un fichier `preparer.sh`, puis lancer `sh preparer.sh`. Le script installe Docker, le pare-feu
   (22, 80, 443), fail2ban, les mises à jour de sécurité automatiques, crée l’utilisateur `qhse`
   et sa clé de déploiement. Il affiche à la fin trois valeurs.
4. Sur GitHub : dépôt › *Settings* › *Secrets and variables* › *Actions* › *New repository secret* :
   `LWS_HOST`, `LWS_KNOWN_HOSTS`, `LWS_SSH_KEY` (les trois valeurs affichées).
   Facultatif : `LWS_DOMAIN` si le domaine n’est pas `qhse.re`.
5. Onglet *Actions* › « Déploiement LWS » › *Run workflow*. Au premier passage, le fichier
   `deploy/.env` est créé **sur le serveur** avec des secrets tirés au hasard (jamais transmis).
6. Ouvrir https://qhse.re : la page « Installation » crée l’entreprise et le compte administrateur.
   Le certificat HTTPS est obtenu automatiquement par Caddy. Aucune donnée de démonstration n’est créée.

## Mettre à jour
Rien à faire : chaque fusion sur `main` relance le déploiement. Les migrations de base de données
s’appliquent au démarrage de l’application. Manuellement, en tant que `qhse` :
```sh
cd ~/qhse-re/deploy && docker compose up -d --build
```

## Sauvegardes
Le service `sauvegarde` tourne **chaque nuit à 3 h (heure de La Réunion)** :
1. `pg_dump` complet de la base dans `deploy/backups/` (les documents envoyés sont stockés dans la base, donc inclus),
   gardé 30 jours (`RETENTION_DAYS`).
2. **Copie chiffrée hors du serveur** (restic, AES-256) vers un stockage S3 situé en France, avec le fichier
   `deploy/.env` du serveur. Conservation : 30 copies quotidiennes, 12 hebdomadaires, 24 mensuelles.
   Le stockage ne voit que des données chiffrées.
3. **Chaque dimanche, test de restauration** : la dernière copie externe est rechargée dans une base temporaire puis supprimée.

Le résultat de la dernière nuit est dans `deploy/backups/ETAT.txt`.

### Configurer la copie externe (une fois)
Recommandé : **Scaleway Object Storage, région Paris** (société française, environ 0,015 € HT par Go et par mois).
1. Créer un compte sur scaleway.com, puis *Object Storage* › *Create bucket* : nom `qhse-sauvegardes-<entreprise>`,
   région **Paris (fr-par)**, visibilité **privée**.
2. *IAM* › *API keys* › *Generate API key* (accès Object Storage) : noter l’*Access key* et la *Secret key*.
3. Choisir une **phrase de chiffrement** longue et la ranger dans un coffre de mots de passe :
   **sans elle, les copies sont illisibles, même pour nous.**
4. Ajouter 4 secrets GitHub (Settings › Secrets and variables › Actions) :
   - `SAUVEGARDE_S3` : `s3:https://s3.fr-par.scw.cloud/qhse-sauvegardes-<entreprise>`
   - `SAUVEGARDE_CLE_ID` : l’Access key
   - `SAUVEGARDE_CLE_SECRETE` : la Secret key
   - `SAUVEGARDE_MOT_DE_PASSE` : la phrase de chiffrement
5. Relancer « Déploiement LWS » (onglet Actions). Le fichier `deploy/.env.sauvegarde` est écrit sur le serveur.

Essai immédiat (sur le serveur, utilisateur `qhse`) :
```sh
cd ~/qhse-re/deploy
docker compose run --rm -e TEST_RESTAURATION=1 --entrypoint sauvegarde.sh sauvegarde une
cat backups/ETAT.txt
```

### Remettre en place sur un nouveau serveur (VPS supprimé, changement d’hébergeur)
1. Préparer le serveur et le déploiement comme à l’installation, **avec les mêmes secrets `SAUVEGARDE_*`**.
2. Ne pas passer par la page « Installation ». En tant que `qhse` :
   ```sh
   cd ~/qhse-re/deploy
   docker compose run --rm --entrypoint restaurer.sh sauvegarde            # dernière copie
   # ou : … restaurer.sh --liste   puis   … restaurer.sh <id>
   docker compose up -d
   ```
   La base et les documents reviennent, et le secret de connexion d’origine est remis (les doubles
   authentifications restent valables).

Restaurer une copie locale du serveur :
```sh
docker compose exec -T db pg_restore -U qhse -d qhse --clean --if-exists < backups/qhse_AAAA-MM-JJ_HHMM.dump
```

## Alertes avant départ sur téléphone
- **Notifications** : rien à régler. Chaque responsable ouvre Suivre > Départs sur son téléphone et touche « Activer ». Sur iPhone,
  l’application doit d’abord être ajoutée à l’écran d’accueil depuis Safari.
- **Relances** : le service `veille` appelle `/api/alertes` chaque minute (`CRON_SECRET`, déjà généré). Sur la préversion Vercel, l’offre
  gratuite n’a pas de tâche à la minute : les relances n’avancent que si l’écran du chauffeur ou d’un responsable est ouvert.

## Veille réglementaire automatique
1. Créer un compte gratuit sur https://piste.gouv.fr, créer une application et l’abonner à l’API « Légifrance ».
2. Copier ses identifiants dans `deploy/.env` sur le serveur (`LEGIFRANCE_CLIENT_ID`, `LEGIFRANCE_CLIENT_SECRET`).
3. `docker compose up -d`. La tâche hebdomadaire (lundi 7 h, heure de La Réunion) est assurée par le service
   `veille` ; `CRON_SECRET` est déjà généré au premier déploiement.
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
- Itinéraire et adresses : Géoplateforme de l’IGN (`data.geopf.fr`), calcul pour une voiture.
- Météo : MET Norway (`api.met.no`). Le service demande que l’application s’identifie : renseigner `METEO_USER_AGENT`,
  par exemple `qhse/1.0 contact@mondomaine.re` (par défaut sur le serveur : l’adresse du site ; à ajouter aussi dans Vercel).
- Vigilance officielle : API « Vigilance » de Météo-France (`public-api.meteofrance.fr`), gratuite mais avec un compte.
  Créer un compte sur https://portail-api.meteofrance.fr, souscrire à l’API Vigilance, générer une clé de type « API Key »
  et la mettre dans `METEOFRANCE_API_KEY` (`deploy/.env` et Vercel). La clé expire : noter sa date de fin.
  Sans clé, la page affiche « vigilance non vérifiée » et renvoie vers la carte de Météo-France.
Le serveur doit pouvoir joindre ces trois adresses. Seules des coordonnées et des adresses de sites y sont envoyées.

## Lancer une reprise sur le serveur
Déposer les fichiers Excel dans `~/qhse-re/deploy/import/` (WinSCP, FileZilla ou `scp`), jamais dans le dépôt GitHub.
```sh
cd ~/qhse-re/deploy
docker compose --profile outils run --rm outils npx tsx scripts/import-referentiels.ts \
  --entreprise "<nom>" --annuaire /import/annuaire.xlsx --parc /import/parc.xlsm --essai
# puis la même commande sans --essai ; idem pour scripts/import-plan-actions.ts
```

## Taille des documents diffusés
Un envoi peut contenir 25 Mo de fichiers sur le serveur LWS, 4 Mo sur la préversion Vercel (limite de Vercel : 4,5 Mo par requête).
Les fichiers sont enregistrés dans la base, donc compris dans la sauvegarde quotidienne.

## Alertes par e-mail
À chaque document envoyé, les destinataires reçoivent un e-mail avec un lien vers l’application (jamais le fichier lui-même).
Sans réglage, rien n’est envoyé et le reste fonctionne.
1. Créer une boîte d’envoi, par exemple `notifications@qhse.re`, chez l’hébergeur du domaine.
2. Renseigner `SMTP_HOST`, `SMTP_PORT` (465, ou 587), `SMTP_USER` et `SMTP_PASSWORD` dans `deploy/.env` sur le serveur, puis `docker compose up -d`.
   Sur Vercel : Settings › Environment Variables, puis redéployer.
3. Pour éviter les indésirables, activer SPF et DKIM pour le domaine.

La connexion est toujours chiffrée. Les comptes de démonstration (`@demo.…`) ne reçoivent rien.
Un échec s’affiche dans le suivi de l’envoi, avec un bouton pour renvoyer.
