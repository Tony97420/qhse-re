# Sauvegarde : pg_dump (même version que la base) + restic (copie chiffrée hors du serveur)
FROM postgres:16
RUN apt-get update -q && apt-get install -y -q --no-install-recommends restic ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY sauvegarde.sh restaurer.sh /usr/local/bin/
ENTRYPOINT ["/usr/local/bin/sauvegarde.sh", "boucle"]
