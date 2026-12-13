#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

git_cfg() {
  git -C "$ROOT_DIR" config --get "$1" 2>/dev/null || true
}

DEPLOY_HOST="${DEPLOY_HOST:-$(git_cfg deploy.sshHost)}"
DEPLOY_PUBLIC_URL="${DEPLOY_PUBLIC_URL:-$(git_cfg deploy.publicUrl)}"
DEPLOY_PUBLIC_URL="${DEPLOY_PUBLIC_URL%/}"
DEPLOY_USER="${DEPLOY_USER:-$(git_cfg deploy.remoteUser)}"
DEPLOY_USER="${DEPLOY_USER:-pokemon}"

APP_DIR="${DEPLOY_APP_DIR:-/opt/pokemon-guess}"
DATA_DIR="${DEPLOY_DATA_DIR:-/srv/pokemon-guess}"
ENV_DIR="${DEPLOY_ENV_DIR:-/etc/pokemon-guess}"
ENV_FILE="${ENV_DIR}/env"
SERVICE_NAME="${DEPLOY_SERVICE_NAME:-pokemon-guess.service}"
SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}"
LOCAL_PORT="${DEPLOY_PORT:-18100}"

if [[ -z "$DEPLOY_HOST" || -z "$DEPLOY_PUBLIC_URL" ]]; then
  cat >&2 <<'USAGE'
ERROR: Missing deployment target configuration.

Provide target settings via environment variables or local git config (not tracked by git):
  git config deploy.sshHost <ssh-host-alias-or-user@host>
  git config deploy.publicUrl https://your-domain.example.com
  git config deploy.remoteUser <linux-service-user>   # optional, defaults to "pokemon"

Or invoke with environment variables:
  DEPLOY_HOST=my-vps DEPLOY_PUBLIC_URL=https://your-domain.example.com bash scripts/deploy.sh
USAGE
  exit 1
fi

echo "==> Building workspace locally"
(cd "$ROOT_DIR" && pnpm -r build)

echo "==> Ensuring remote directories on target host"
ssh "$DEPLOY_HOST" "bash -euo pipefail -c '
  install -d -o ${DEPLOY_USER} -g ${DEPLOY_USER} -m 0755 ${APP_DIR}
  install -d -o ${DEPLOY_USER} -g ${DEPLOY_USER} -m 0755 ${DATA_DIR}
  install -d -o ${DEPLOY_USER} -g ${DEPLOY_USER} -m 0755 ${DATA_DIR}/assets ${DATA_DIR}/assets/base ${DATA_DIR}/assets/custom ${DATA_DIR}/assets/cache
  install -d -o ${DEPLOY_USER} -g ${DEPLOY_USER} -m 0755 ${DATA_DIR}/www
  install -d -o root -g ${DEPLOY_USER} -m 0750 ${ENV_DIR}
'"

echo "==> Ensuring remote environment file (${ENV_FILE})"
if ssh "$DEPLOY_HOST" "test -s '${ENV_FILE}'"; then
  echo "    Existing ${ENV_FILE} found; preserving existing secrets and enforcing permissions."
  ssh "$DEPLOY_HOST" "chown ${DEPLOY_USER}:${DEPLOY_USER} '${ENV_FILE}' && chmod 0600 '${ENV_FILE}'"
else
  LOCAL_ENV="${ROOT_DIR}/.env"
  if [[ ! -f "$LOCAL_ENV" ]]; then
    echo "ERROR: ${ENV_FILE} does not exist on target host and local ${LOCAL_ENV} is missing." >&2
    exit 1
  fi

  read -r -d '' REMOTE_INIT_SCRIPT <<'EOS' || true
set -euo pipefail
umask 077
IFS= read -r DISCORD_CLIENT_ID || true
IFS= read -r DISCORD_CLIENT_SECRET || true
IFS= read -r DISCORD_GUILD_ID || true
IFS= read -r ADMIN_DISCORD_USER_IDS || true

SESSION_SECRET="$(openssl rand -hex 32)"
DAILY_SECRET="$(openssl rand -hex 32)"
ADMIN_API_KEY="$(openssl rand -hex 32)"
TMP_ENV="$(mktemp "${ENV_DIR}/.env.tmp.XXXXXX")"
trap 'rm -f "$TMP_ENV"' EXIT

{
  printf '%s\n' \
    "NODE_ENV=production" \
    "PORT=${LOCAL_PORT}" \
    "FRONTEND_URL=${DEPLOY_PUBLIC_URL}" \
    "DB_PATH=${DATA_DIR}/pokemon.db" \
    "ASSETS_DIR=${DATA_DIR}/assets" \
    "ASSET_PROVIDER=local" \
    "MEDIA_SEED_PATH=${APP_DIR}/data/seeds/media-appearances.json" \
    "DISCORD_REDIRECT_URI=${DEPLOY_PUBLIC_URL}/api/auth/discord/callback" \
    "SESSION_SECRET=${SESSION_SECRET}" \
    "DAILY_SECRET=${DAILY_SECRET}" \
    "ADMIN_API_KEY=${ADMIN_API_KEY}"
  [[ -n "$DISCORD_CLIENT_ID" ]] && printf 'DISCORD_CLIENT_ID=%s\n' "$DISCORD_CLIENT_ID"
  [[ -n "$DISCORD_CLIENT_SECRET" ]] && printf 'DISCORD_CLIENT_SECRET=%s\n' "$DISCORD_CLIENT_SECRET"
  [[ -n "$DISCORD_GUILD_ID" ]] && printf 'DISCORD_GUILD_ID=%s\n' "$DISCORD_GUILD_ID"
  [[ -n "$ADMIN_DISCORD_USER_IDS" ]] && printf 'ADMIN_DISCORD_USER_IDS=%s\n' "$ADMIN_DISCORD_USER_IDS"
} > "$TMP_ENV"

chown "${DEPLOY_USER}:${DEPLOY_USER}" "$TMP_ENV"
chmod 0600 "$TMP_ENV"
mv -f "$TMP_ENV" "${ENV_FILE}"
trap - EXIT
echo "    Initialized ${ENV_FILE} (mode 0600, owner ${DEPLOY_USER}:${DEPLOY_USER})"
EOS

  # Extract optional Discord/Admin values from local .env and stream via stdin only (never echoed or passed as CLI args)
  node -e '
    const fs = require("node:fs");
    const lines = fs.readFileSync(process.argv[1], "utf8").split(/\r?\n/);
    const kv = {};
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("#") || !line.includes("=")) continue;
      const idx = line.indexOf("=");
      const k = line.slice(0, idx).trim();
      let v = line.slice(idx + 1).trim();
      if ((v.startsWith("\"") && v.endsWith("\"")) || (v.startsWith("\x27") && v.endsWith("\x27"))) {
        v = v.slice(1, -1);
      }
      kv[k] = v;
    }
    const fields = [
      kv.DISCORD_CLIENT_ID || "",
      kv.DISCORD_CLIENT_SECRET || "",
      kv.DISCORD_GUILD_ID || "",
      kv.ADMIN_DISCORD_USER_IDS || "",
    ];
    process.stdout.write(fields.join("\n") + "\n");
  ' "$LOCAL_ENV" | ssh "$DEPLOY_HOST" \
    "DEPLOY_USER=$(printf '%q' "$DEPLOY_USER") ENV_DIR=$(printf '%q' "$ENV_DIR") ENV_FILE=$(printf '%q' "$ENV_FILE") LOCAL_PORT=$(printf '%q' "$LOCAL_PORT") DEPLOY_PUBLIC_URL=$(printf '%q' "$DEPLOY_PUBLIC_URL") DATA_DIR=$(printf '%q' "$DATA_DIR") APP_DIR=$(printf '%q' "$APP_DIR") bash -c $(printf '%q' "$REMOTE_INIT_SCRIPT")"
fi

echo "==> Syncing source tree to ${APP_DIR}/"
rsync -az --delete \
  --exclude 'node_modules' \
  --exclude 'dist' \
  --exclude '.git' \
  --exclude '.design' \
  --exclude '.env' \
  --exclude '.env.local' \
  --exclude '.env.*.local' \
  --exclude 'coverage' \
  --exclude '*.tsbuildinfo' \
  --exclude 'data/pokemon.db' \
  --exclude 'data/pokemon.db-*' \
  --exclude 'data/assets/base' \
  --exclude 'data/assets/custom' \
  --exclude 'data/assets/cache' \
  --exclude '.DS_Store' \
  "$ROOT_DIR/" "${DEPLOY_HOST}:${APP_DIR}/"

echo "==> Syncing built web frontend to ${DATA_DIR}/www/"
rsync -az --delete \
  "$ROOT_DIR/apps/web/dist/" "${DEPLOY_HOST}:${DATA_DIR}/www/"

if [[ -d "$ROOT_DIR/data/assets/base" ]] && compgen -G "$ROOT_DIR/data/assets/base/*.png" >/dev/null; then
  echo "==> Seeding local base artwork cache (non-destructive --ignore-existing)"
  rsync -az --ignore-existing \
    "$ROOT_DIR/data/assets/base/" "${DEPLOY_HOST}:${DATA_DIR}/assets/base/"
fi

echo "==> Fixing permissions and building backend on target host as ${DEPLOY_USER}"
ssh "$DEPLOY_HOST" "bash -euo pipefail -c '
  chown -R ${DEPLOY_USER}:${DEPLOY_USER} ${APP_DIR} ${DATA_DIR}
  chmod 0755 ${DATA_DIR} ${DATA_DIR}/www ${DATA_DIR}/assets
  chmod -R a+rX ${DATA_DIR}/www
  sudo -u ${DEPLOY_USER} -H bash -lc \"cd ${APP_DIR} && pnpm install --frozen-lockfile && pnpm -r build\"
'"

echo "==> Installing systemd unit (${SERVICE_FILE})"
ssh "$DEPLOY_HOST" "cat > '${SERVICE_FILE}' && chmod 0644 '${SERVICE_FILE}'" <<EOF
[Unit]
Description=Pokemon Guess Game API
After=network.target

[Service]
Type=simple
User=${DEPLOY_USER}
Group=${DEPLOY_USER}
WorkingDirectory=${APP_DIR}
EnvironmentFile=${ENV_FILE}
ExecStart=/usr/bin/node ${APP_DIR}/apps/api/dist/src/index.js
Restart=on-failure
RestartSec=3
MemoryMax=512M
ProtectSystem=strict
ReadWritePaths=${DATA_DIR}
PrivateTmp=true
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
EOF

echo "==> Enabling and restarting ${SERVICE_NAME}"
ssh "$DEPLOY_HOST" "bash -euo pipefail -c '
  systemctl daemon-reload
  systemctl enable ${SERVICE_NAME}
  systemctl restart ${SERVICE_NAME}
  systemctl is-active ${SERVICE_NAME}
  for i in \$(seq 1 20); do
    if curl -fs http://127.0.0.1:${LOCAL_PORT}/api/health 2>/dev/null; then
      echo \"\"
      exit 0
    fi
    sleep 0.5
  done
  echo \"ERROR: Health check failed on 127.0.0.1:${LOCAL_PORT}\" >&2
  journalctl -u ${SERVICE_NAME} -n 30 --no-pager >&2
  exit 1
'"

echo "==> Deploy complete!"
