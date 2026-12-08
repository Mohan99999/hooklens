#!/usr/bin/env bash
# Installs Docker Engine and the Compose plugin from Ubuntu's own repositories.
set -euo pipefail
sudo apt-get update
sudo apt-get install -y docker.io docker-compose-v2
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
echo "Done. Log out and back in (or run: newgrp docker) so the docker group applies."
