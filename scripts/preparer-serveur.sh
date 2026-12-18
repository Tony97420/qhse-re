#!/bin/sh
# Préparation d’un VPS Ubuntu 24.04 neuf pour QHSE.RE. À lancer UNE fois, en root.
# Installe Docker, le pare-feu, les mises à jour de sécurité automatiques, crée l’utilisateur
# « qhse » et sa clé de déploiement, puis affiche les 3 valeurs à copier dans les secrets GitHub.
set -eu
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q ca-certificates curl rsync openssl ufw fail2ban unattended-upgrades
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh
dpkg-reconfigure -f noninteractive unattended-upgrades

ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null
systemctl enable --now fail2ban >/dev/null

id qhse >/dev/null 2>&1 || useradd --create-home --shell /bin/bash qhse
usermod -aG docker qhse
cle=/home/qhse/.ssh/deploiement
if [ ! -f "$cle" ]; then
  install -d -m 700 -o qhse -g qhse /home/qhse/.ssh
  ssh-keygen -q -t ed25519 -N "" -C "github-deploiement-qhse" -f "$cle"
  cat "$cle.pub" >> /home/qhse/.ssh/authorized_keys
  chown -R qhse:qhse /home/qhse/.ssh
  chmod 600 /home/qhse/.ssh/authorized_keys
fi
install -d -o qhse -g qhse /home/qhse/qhse-re

ip=$(curl -fsS https://api.ipify.org || hostname -I | cut -d' ' -f1)
echo
echo "================ À COPIER DANS GITHUB (Settings › Secrets and variables › Actions) ================"
echo "LWS_HOST :"
echo "$ip"
echo
echo "LWS_KNOWN_HOSTS :"
ssh-keyscan -t ed25519 localhost 2>/dev/null | sed "s/^localhost/$ip/"
echo
echo "LWS_SSH_KEY (tout le bloc, lignes BEGIN et END comprises) :"
cat "$cle"
echo "=================================================================================================="
