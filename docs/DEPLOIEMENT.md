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
