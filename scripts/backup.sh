#!/bin/sh
# Sauvegarde complète de la base (fichiers joints inclus), compressée, horodatée.
# Les sauvegardes de plus de RETENTION_DAYS jours sont supprimées.
set -eu
stamp=$(date +%Y-%m-%d_%H%M)
out="/backups/qhse_${stamp}.dump"
pg_dump -h db -U qhse -d qhse -Fc -f "$out.tmp"
mv "$out.tmp" "$out"
find /backups -name 'qhse_*.dump' -mtime +"${RETENTION_DAYS:-30}" -delete
echo "Sauvegarde OK : $out"
