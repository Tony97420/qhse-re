#!/bin/sh
# Sauvegarde nocturne de QHSE.RE.
# 1. pg_dump complet de la base (les documents envoyés sont stockés dans la base, donc inclus).
# 2. Copie chiffrée (restic, AES-256) vers un stockage S3 hors du serveur, si RESTIC_REPOSITORY est défini.
#    Le fichier deploy/.env (secrets de l'application) est copié aussi, chiffré.
# 3. Le dimanche : test de restauration complet dans une base temporaire.
# Le résultat de la dernière exécution est écrit dans /backups/ETAT.txt.
set -eu

HEURE_UTC=${HEURE_SAUVEGARDE_UTC:-23}   # 23 h UTC = 3 h à La Réunion
LOCAL_JOURS=${RETENTION_DAYS:-30}

log() { echo "$(date -u +%FT%TZ) $*"; }

externe_actif() { [ -n "${RESTIC_REPOSITORY:-}" ] && [ -n "${RESTIC_PASSWORD:-}" ]; }

une_sauvegarde() {
  stamp=$(date -u +%Y-%m-%d_%H%M)
  out="/backups/qhse_${stamp}.dump"
  pg_dump -h db -U qhse -d qhse -Fc -f "$out.tmp"
  mv "$out.tmp" "$out"
  find /backups -name 'qhse_*.dump' -mtime +"$LOCAL_JOURS" -delete
  taille=$(du -h "$out" | cut -f1)
  log "Sauvegarde locale OK : $out ($taille)"
  etat="Dernière sauvegarde locale : $stamp UTC ($taille)"

  if externe_actif; then
    # Crée le dépôt chiffré au premier passage (sans effet s'il existe déjà).
    restic init >/dev/null 2>&1 || true
    cp "$out" /tmp/qhse.dump
    set -- /tmp/qhse.dump
    [ -f /config/.env ] && { cp /config/.env /tmp/env-serveur; set -- "$@" /tmp/env-serveur; }
    restic backup --quiet --host qhse --tag quotidien "$@"
    restic forget --quiet --host qhse --keep-daily 30 --keep-weekly 12 --keep-monthly 24 --prune
    rm -f /tmp/qhse.dump /tmp/env-serveur
    log "Copie externe chiffrée OK"
    etat="$etat
Copie externe chiffrée : OK ($stamp UTC)"
    if [ "$(date -u +%u)" = "7" ] || [ "${TEST_RESTAURATION:-}" = "1" ]; then
      if test_restauration; then etat="$etat
Test de restauration : OK ($stamp UTC)"; else etat="$etat
Test de restauration : ÉCHEC ($stamp UTC)"; fi
    fi
  else
    etat="$etat
Copie externe : NON CONFIGURÉE (voir docs/DEPLOIEMENT.md)"
    log "Copie externe non configurée"
  fi
  printf '%s\n' "$etat" > /backups/ETAT.txt
}

# Récupère la dernière copie externe et la charge dans une base temporaire, puis compare.
test_restauration() {
  dir=$(mktemp -d)
  restic restore latest --host qhse --target "$dir" --include /tmp/qhse.dump --quiet
  psql -h db -U qhse -d qhse -qc "DROP DATABASE IF EXISTS qhse_test_restauration" -c "CREATE DATABASE qhse_test_restauration"
  ok=0
  if pg_restore -h db -U qhse -d qhse_test_restauration --no-owner "$dir/tmp/qhse.dump"; then
    n=$(psql -h db -U qhse -d qhse_test_restauration -tAc 'select count(*) from "user"')
    log "Test de restauration OK : $n utilisateurs retrouvés"
  else
    log "Test de restauration : ÉCHEC"; ok=1
  fi
  psql -h db -U qhse -d qhse -qc "DROP DATABASE IF EXISTS qhse_test_restauration"
  rm -rf "$dir"
  return $ok
}

secondes_avant_prochaine() {
  now=$(date -u +%s)
  cible=$(date -u -d "today ${HEURE_UTC}:00" +%s)
  [ "$cible" -le "$now" ] && cible=$((cible + 86400))
  echo $((cible - now))
}

case "${1:-une}" in
  boucle)
    log "Service de sauvegarde démarré (chaque jour à ${HEURE_UTC} h UTC)"
    while true; do
      sleep "$(secondes_avant_prochaine)"
      une_sauvegarde || log "ÉCHEC de la sauvegarde"
    done ;;
  test) test_restauration ;;
  *) une_sauvegarde ;;
esac
