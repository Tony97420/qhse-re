#!/bin/sh
# Remet QHSE.RE en état depuis la copie externe chiffrée (par exemple sur un nouveau serveur).
#   docker compose run --rm sauvegarde restaurer.sh            -> dernière copie
#   docker compose run --rm sauvegarde restaurer.sh --liste    -> liste des copies disponibles
#   docker compose run --rm sauvegarde restaurer.sh <id>       -> une copie précise (id de la liste)
# La base actuelle est remplacée. Le secret de connexion d'origine (BETTER_AUTH_SECRET) est remis
# dans deploy/.env pour que les doubles authentifications restent valables. Relancer ensuite :
#   docker compose up -d
set -eu
: "${RESTIC_REPOSITORY:?copie externe non configurée}"
if [ "${1:-}" = "--liste" ]; then restic snapshots --host qhse; exit 0; fi
copie=${1:-latest}
dir=$(mktemp -d)
echo "Récupération de la copie « $copie »…"
restic restore "$copie" --host qhse --target "$dir"
[ -f "$dir/tmp/qhse.dump" ] || { echo "Copie incomplète : pas de base"; exit 1; }

echo "Remplacement de la base…"
pg_restore -h db -U qhse -d qhse --clean --if-exists --no-owner "$dir/tmp/qhse.dump"
echo "Base restaurée : $(psql -h db -U qhse -d qhse -tAc 'select count(*) from "user"') utilisateurs."

if [ -f "$dir/tmp/env-serveur" ] && [ -f /config/.env ]; then
  ancien=$(grep '^BETTER_AUTH_SECRET=' "$dir/tmp/env-serveur" || true)
  if [ -n "$ancien" ]; then
    grep -v '^BETTER_AUTH_SECRET=' /config/.env > "$dir/env"
    echo "$ancien" >> "$dir/env"
    cat "$dir/env" > /config/.env   # réécriture sur place (fichier monté)
    echo "Secret de connexion d'origine remis dans deploy/.env."
  fi
fi
rm -rf "$dir"
echo "Terminé. Lancer maintenant : docker compose up -d"
