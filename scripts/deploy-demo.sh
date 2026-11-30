#!/usr/bin/env bash
# Déploiement de l'instance de dev/test de la démonstration
# urban-dmn — UNIQUE source de la logique de déploiement, conformément
# au STANDARD « Instance de dev/test : déploiement par script unique
# idempotent (dev-deploy.sh) » du workspace globals.
#
# Les shims (dev-deploy.sh à la racine) posent COMPOSE_FILE / APP_DIR
# puis délèguent ici. Écarts au standard, assumés pour cette stack
# minimale (une app sans état) et consignés ici :
#   - pas d'install.sh ni de CA : l'instance n'a aucune donnée ;
#   - pas de projet compose « annexes » : rien dont l'état ait de la
#     valeur ;
#   - pas de --resetdb / --delete-user : pas de base, pas de comptes ;
#   - la déclaration d'exposition est un hook best-effort : elle ne
#     s'exécute que si DECLARER_EXPOSITION_SH, EXPOSE_PORTAL_URL,
#     EXPOSE_WORKSPACE et EXPOSE_HOST sont posés.

set -euo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
COMPOSE_FILE="${COMPOSE_FILE:-${APP_DIR}/demo/docker-compose.dev.yml}"
ENV_FILE="${ENV_FILE:-${APP_DIR}/demo/.env}"
BRANCH="${1:-${URBAN_DMN_BRANCH:-main}}"

cd "${APP_DIR}"

# --- 1. Repo : pull, et ré-exécution si le pull a changé le dépôt ---
if [ -d .git ] && [ "${URBAN_DMN_DEPLOY_REEXEC:-}" != "1" ]; then
  git fetch origin "${BRANCH}"
  git checkout "${BRANCH}"
  AVANT="$(git rev-parse HEAD)"
  git pull --ff-only origin "${BRANCH}"
  APRES="$(git rev-parse HEAD)"
  if [ "${AVANT}" != "${APRES}" ]; then
    echo "dépôt mis à jour (${AVANT:0:8} → ${APRES:0:8}) : ré-exécution"
    URBAN_DMN_DEPLOY_REEXEC=1 exec bash "${BASH_SOURCE[0]}" "${BRANCH}"
  fi
fi

# --- 2. Complétion du .env (valeurs manquantes seulement, jamais
#        d'écrasement ; aucun secret nécessaire pour cette stack) ---
touch "${ENV_FILE}"
sed -i 's/\r$//' "${ENV_FILE}"
poser_si_absent() {
  grep -q "^${1}=" "${ENV_FILE}" || echo "${1}=${2}" >> "${ENV_FILE}"
}
poser_si_absent COMPOSE_PROJECT_NAME "urban-dmn-demo"
poser_si_absent URBAN_DMN_DEV_PORT "8321"
set -a; . "${ENV_FILE}"; set +a

# --- 3. Build + up (stack applicative seulement) ---
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" build
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" up -d

# --- 4. Smoke : /health doit répondre, sinon le déploiement a raté ---
URL="http://localhost:${URBAN_DMN_DEV_PORT}/health"
for essai in $(seq 1 30); do
  if curl -fsS "${URL}" > /dev/null 2>&1; then
    echo "smoke OK : ${URL}"
    SMOKE_OK=1
    break
  fi
  sleep 2
done
if [ "${SMOKE_OK:-}" != "1" ]; then
  echo "ÉCHEC : ${URL} ne répond pas — voir les logs :" >&2
  docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" logs --tail 50 >&2
  exit 1
fi

# --- 5. Déclaration du service exposé (best-effort, après le smoke).
#        Une entrée par service ; silencieux si non configuré. ---
if [ -n "${DECLARER_EXPOSITION_SH:-}" ] && [ -n "${EXPOSE_PORTAL_URL:-}" ] \
   && [ -n "${EXPOSE_WORKSPACE:-}" ] && [ -n "${EXPOSE_HOST:-}" ]; then
  IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
  PORTAL_TOKEN="${PORTAL_TOKEN:-}" bash "${DECLARER_EXPOSITION_SH}" \
    --portal "${EXPOSE_PORTAL_URL}" \
    --workspace "${EXPOSE_WORKSPACE}" \
    --service "${COMPOSE_PROJECT_NAME}" \
    --target-host "${IP}" \
    --target-port "${URBAN_DMN_DEV_PORT}" \
    --host "${EXPOSE_HOST}" || true
fi

echo "déploiement terminé : http://localhost:${URBAN_DMN_DEV_PORT}/"
