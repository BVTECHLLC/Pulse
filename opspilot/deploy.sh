#!/usr/bin/env bash
# BVTech OpsPilot — self-healing auto-deploy.
#
# Converges the running app to the latest main: it redeploys whenever new commits
# exist OR the running version != the committed version (so a half-failed deploy
# self-heals on the next run instead of wedging). Rebuilds the API and changed game services
# (never the proxy/db), logs every step, and never `set -e`-aborts mid-way.
#
# One-time install of the 2-minute poller (run as root on the server):
#   chmod +x /opt/bvtech-portal/opspilot/deploy.sh
#   ( crontab -l 2>/dev/null | grep -v deploy.sh; \
#     echo '*/2 * * * * /opt/bvtech-portal/opspilot/deploy.sh >> /var/log/opspilot-deploy.log 2>&1' ) | crontab -
set -uo pipefail

REPO_DIR="${OPSPILOT_REPO_DIR:-/opt/bvtech-portal}"
COMPOSE_DIR="$REPO_DIR/opspilot"
log(){ echo "[$(date -u +%FT%TZ)] $*"; }

cd "$REPO_DIR" || { log "ERROR: repo dir $REPO_DIR not found"; exit 1; }

# ── SINGLE-RUN LOCK (prevents the OOM death-spiral) ────────────────────────
# The 2-minute cron must NEVER overlap itself. A build+smoke that outlasts the
# 2-min interval used to let the next tick start a SECOND heavyweight run while
# the first was still going — on a small box those stack until the kernel
# OOM-kills python over and over, which freezes deploys AND starves the live
# api. flock makes any concurrent run exit immediately. (Override with nothing —
# this is non-negotiable safety.)
exec 9>"/var/tmp/opspilot-deploy.lock"
if ! flock -n 9; then
  log "deploy already running (lock held) — skipping this tick to avoid a memory pileup."
  exit 0
fi

# v1.149: SELF-INSTALL the 2-minute poller so auto-deploy becomes PERMANENT after
# a single manual run — after this, every push to main goes live on its own with
# no further server access. Idempotent: only adds the cron line if it's missing.
# Disable with OPSPILOT_NO_CRON=1 (e.g. if you manage the schedule elsewhere).
SELF="$COMPOSE_DIR/deploy.sh"
if [ "${OPSPILOT_NO_CRON:-0}" != "1" ] && command -v crontab >/dev/null 2>&1; then
  if ! crontab -l 2>/dev/null | grep -qF "$SELF"; then
    ( crontab -l 2>/dev/null; \
      echo "*/2 * * * * $SELF >> /var/log/opspilot-deploy.log 2>&1" ) | crontab - \
      && log "INSTALLED 2-minute auto-deploy cron — push-to-live is now automatic." \
      || log "WARN: could not install cron (need a user crontab); add it by hand once."
  fi
fi

# Retry the fetch (transient network) and FAIL LOUDLY if it can't reach GitHub —
# a silently-failing fetch is how the box wedged on stale code for hours. If the
# box's stored GitHub credential expired, this is where it shows up.
FETCH_OK=0
for _try in 1 2 3; do
  if git fetch origin main --quiet; then FETCH_OK=1; break; fi
  log "WARN: git fetch attempt $_try failed — retrying in 5s"; sleep 5
done
if [ "$FETCH_OK" != "1" ]; then
  log "ERROR: git fetch origin main FAILED 3x — the box cannot pull new code."
  log "  -> Most likely the stored GitHub credential expired. Fix on the box:"
  log "     git -C $REPO_DIR remote set-url origin https://<GITHUB_PAT>@github.com/BVTECHLLC/Pulse.git"
  log "     then re-run this script. (Deploys are FROZEN until the fetch works.)"
fi
LOCAL=$(git rev-parse HEAD 2>/dev/null)
REMOTE=$(git rev-parse origin/main 2>/dev/null)
REPO_VER=$(grep -oP 'APP_VERSION: str = "\K[^"]+' "$COMPOSE_DIR/app/core/config.py" 2>/dev/null)

cd "$COMPOSE_DIR" || { log "ERROR: compose dir not found"; exit 1; }
ver(){ docker compose exec -T api python -c "import app.core.config as c;print(c.get_settings().APP_VERSION)" 2>/dev/null | tr -d '\r\n '; }
# v1.175: the version the LIVE server actually ANSWERS with (the same /api/health
# the Docker HEALTHCHECK probes) — not merely the code on disk. "Already deployed"
# must mean the running process serves the committed version, so a half-failed
# deploy (new code present, old process still serving) is NOT mistaken for current
# and gets re-converged on the next tick instead of silently wedging on stale code.
served_ver(){
  docker compose exec -T api python - <<'PYSV' 2>/dev/null | tr -d '\r\n '
import json, urllib.request
try:
    with urllib.request.urlopen("http://127.0.0.1:8000/api/health", timeout=5) as _r:
        print(json.loads(_r.read().decode() or "{}").get("version", ""))
except Exception:
    print("")
PYSV
}
RUN_VER=$(served_ver); [ -n "$RUN_VER" ] || RUN_VER=$(ver)

# v1.150: don't re-smoke a commit we already rejected — a failing push would
# otherwise rebuild + re-test every 2 minutes forever. Wait for a NEW push.
FAILED_SHA_FILE="/var/tmp/opspilot-smoke-failed-sha"
if [ "${OPSPILOT_FORCE:-0}" != "1" ] && [ "${OPSPILOT_SKIP_SMOKE:-0}" != "1" ] && [ "$(cat "$FAILED_SHA_FILE" 2>/dev/null)" = "$REMOTE" ]; then
  exit 0   # this exact commit already failed the smoke gate; nothing to do (OPSPILOT_FORCE=1 overrides)
fi

# The client is a bind mount, but the race service runs a separate image.
# Reconcile it even on the first tick after an older deploy script pulls this file.
sync_volt(){
  [ -f games/volt-rush/server/race.js ] || return 0
  local revision stamp=/var/tmp/opspilot-volt-live expected
  revision=$(git ls-tree -r HEAD -- games/volt-rush/{server,src/shared,Dockerfile,.dockerignore,package.json,package-lock.json} | git hash-object --stdin) || return 1
  expected=$(sed -n 's/^export const NET_PROTOCOL=\([0-9]*\);.*/\1/p' games/volt-rush/src/shared/sim.js)
  [ -n "$expected" ] || return 1
  if [ "$(cat "$stamp" 2>/dev/null)" = "$revision" ]; then return 0; fi
  log "Deploying Volt Rush race service for protocol $expected"
  docker compose up -d --build --no-deps volt-rush 2>&1 | tail -5 || return 1
  for _ in {1..12}; do
    if docker compose exec -T volt-rush node -e "fetch('http://127.0.0.1:3108/kart/health',{signal:AbortSignal.timeout(2500)}).then(r=>r.json()).then(h=>process.exit(h.ok && h.protocol===$expected ? 0 : 1)).catch(()=>process.exit(1))"; then
      printf '%s\n' "$revision" > "$stamp"
      log "Volt Rush ready"
      return 0
    fi
    sleep 2
  done
  return 1
}

if [ "${OPSPILOT_FORCE:-0}" != "1" ] && [ "$LOCAL" = "$REMOTE" ] && [ -n "$RUN_VER" ] && [ "$RUN_VER" = "$REPO_VER" ]; then
  sync_volt || { log "Volt Rush deploy incomplete, will retry"; exit 1; }
  exit 0   # already serving the committed version — nothing to do (OPSPILOT_FORCE=1 overrides)
fi

log "DEPLOY: git ${LOCAL:0:8}->${REMOTE:0:8} | running=${RUN_VER:-none} repo=${REPO_VER:-?}"
cd "$REPO_DIR"
# v1.41.2: self-heal ANY git wedge — wrong branch, local commits, dirty tree.
# `git pull --ff-only` fails forever once the mirror diverges, and the old
# script then quietly rebuilt STALE code every 2 minutes. The deploy mirror
# must exactly track origin/main, unconditionally.
git checkout -f main 2>/dev/null || git checkout -B main origin/main 2>&1 | sed 's/^/  /'
git reset --hard origin/main 2>&1 | sed 's/^/  /' || log "WARN: git reset failed"
REPO_VER=$(grep -oP 'APP_VERSION: str = "\K[^"]+' "$COMPOSE_DIR/app/core/config.py" 2>/dev/null)  # re-read AFTER reset
cd "$COMPOSE_DIR"
# v2.4 KEEP DISK HEALTHY — the real cause of the "10-minute cold rebuild + 502"
# spiral. Each `docker compose build api` leaves the PREVIOUS api image dangling;
# those pile up until the disk fills, Docker evicts the cached pip-install layer,
# and the NEXT build re-installs every dependency from scratch (minutes + heavy
# RAM) which starves the live container → Cloudflare 502. Pruning dangling images
# every deploy keeps the cache warm so code-only builds stay a few seconds. The
# Postgres volume is never touched. Deep-prune only as a last resort when disk is
# already tight (a slow build beats a failed one).
FREE_MB=$(( $(df -Pk "$REPO_DIR" | awk 'NR==2{print $4}') / 1024 ))
log "disk free: ${FREE_MB} MB"
docker image prune -f >/dev/null 2>&1 || true            # routine: drop old/dangling api images
if [ "${FREE_MB:-9999}" -lt 2500 ]; then
  log "LOW DISK (<2.5 GB) — deep-pruning unused images + stale build cache to recover"
  docker image prune -af >/dev/null 2>&1 || true
  docker builder prune -f >/dev/null 2>&1 || true
  docker container prune -f >/dev/null 2>&1 || true
fi
log "building api image..."
docker compose build api 2>&1 | tail -3 | sed 's/^/  /' || log "WARN: build failed"
# v1.150 SMOKE GATE: run the FULL suite against the freshly-built image in a
# throwaway sqlite container BEFORE swapping the live one. A failing push never
# reaches production — the running container keeps serving (latency, not
# downtime), the bad commit is remembered so it is not re-tested every 2 min, and
# the failure is logged loudly. Bypass in an emergency with OPSPILOT_SKIP_SMOKE=1.
if [ "${OPSPILOT_BOX_SMOKE:-0}" = "1" ]; then
  log "smoke-gating ${REMOTE:0:8} on the box (OPSPILOT_BOX_SMOKE=1 — heavy; GitHub CI already runs the identical suite on every push before this deploys)..."
  if docker compose run --rm -T \
       -e DATABASE_URL="sqlite:////tmp/deploy-smoke.db" \
       -e SECRET_KEY="deploy-smoke-secret-key-aaaaaaaaaaaaaaaaaaaaaa" \
       -e AGENT_ENROLL_SECRET="deploy-smoke-enroll-key-bbbbbbbbbbbbbbbb" \
       -e COOKIE_SECURE=false \
       -e BOOTSTRAP_ADMIN_EMAIL=admin@bvtech.org \
       -e BOOTSTRAP_ADMIN_PASSWORD='DeploySmoke!2026xyzABC' \
       -e PULSE_DISABLE_KEV_TICKER=1 -e PULSE_DISABLE_SITE_REPAIR=1 \
       api python scripts/smoke_test.py > /var/tmp/opspilot-deploy-smoke.log 2>&1; then
    log "  smoke PASSED — promoting the new version."
    rm -f "$FAILED_SHA_FILE"
  else
    echo "$REMOTE" > "$FAILED_SHA_FILE"
    log "ERROR: SMOKE FAILED on ${REMOTE:0:8} — NOT deploying; live version kept. Last lines: $(tail -3 /var/tmp/opspilot-deploy-smoke.log 2>/dev/null | tr '\n' ' ')"
    exit 1
  fi
fi
docker compose up -d api 2>&1 | tail -3 | sed 's/^/  /' || log "WARN: up failed"
# v1.108: the games (/arena, /signal) are static WASM bundles bind-mounted into
# the api container, so rebuilding api above already picks up new game builds.
# Stop the retired Signal 199X node service if it is still running (idempotent).
docker compose stop game 2>/dev/null; docker compose rm -f game 2>/dev/null || true
log "applying migrations..."
docker compose exec -T api alembic upgrade head 2>&1 | tail -5 | sed 's/^/  /' || log "WARN: alembic failed"
docker compose restart api >/dev/null 2>&1 || log "WARN: restart failed"
# v1.175 VERIFY-OR-FAIL: a deploy is NOT "done" until the box actually SERVES the
# new version. Poll the live /api/health (a cold reload needs a moment) for up to
# ~75s and require it to report REPO_VER. If it never does, exit non-zero so the
# push-deploy job turns RED and the operator is alerted — instead of reporting
# green over stale code (the deploy-side version of the "looks live but isn't" bug).
HEALTH_VER=""
if [ -n "$REPO_VER" ]; then
  for _vtry in $(seq 1 25); do
    HEALTH_VER=$(served_ver)
    [ "$HEALTH_VER" = "$REPO_VER" ] && break
    sleep 3
  done
fi
NOW_VER=$(ver)
log "DEPLOY COMPLETE — code=${NOW_VER:-unknown} | live /api/health=${HEALTH_VER:-unreachable} | repo=${REPO_VER:-?}"
if [ -n "$REPO_VER" ] && [ "$HEALTH_VER" != "$REPO_VER" ]; then
  log "ERROR: the box did NOT converge to $REPO_VER — the live server reports '${HEALTH_VER:-unreachable}'. Recent api logs:"
  docker compose logs --tail 30 api 2>&1 | sed 's/^/  /'
  # Tell the operator through the app's own notifier (best-effort; never masks the exit).
  docker compose exec -T api python - <<'PYNOTE' 2>/dev/null | sed 's/^/  /' || true
from app.core.db import SessionLocal
from app.models import Notification
_db = SessionLocal()
try:
    _db.add(Notification(client_id=None, target_user_id=None, kind="deploy", severity="critical",
        message=("🚨 Deploy did NOT converge — the box is still serving the OLD version. "
                 "Check /var/log/opspilot-deploy.log and 'docker compose logs api' on the box.")))
    _db.commit()
finally:
    _db.close()
PYNOTE
  exit 1   # <-- turns the GitHub "Deploy to production" job RED instead of a green lie
fi

sync_volt || { log "Volt Rush deploy incomplete, will retry"; exit 1; }

# v1.124: bust Cloudflare's edge cache on every real deploy. The portal and
# bvtech.org both sit behind Cloudflare, whose edge kept serving OLD /kart/,
# /explore/, and lead-form HTML for hours after a deploy (reads as "I pushed
# but the site didn't change"). A full-zone purge on bvtech.org clears the
# portal.bvtech.org subdomain too, so the game, explore, and forms all go
# fresh at once. Best-effort: a missing/invalid token just logs and moves on.
# REALM OF LUMINA — bring up the internal multiplayer realm at /arcade/lumina/.
# Like volt-rush this is NOT part of the api-only rebuild above, so start it here
# so a push goes live without manual box access. The api container (just
# deployed) writes the gateway's PUBLIC key to the shared volume on startup; we
# re-ensure it here, then build + start the realm. Best-effort — it can never
# break the core deploy. Opt out with OPSPILOT_LUMINA=0.
if [ "${OPSPILOT_LUMINA:-1}" = "1" ] && [ -f "$COMPOSE_DIR/games/lumina/realm/server.mjs" ]; then
  log "Realm of Lumina: ensuring gateway key + bringing up the realm..."
  docker compose exec -T api python -c "from app.services import lumina_keys; print('lumina gateway key ready' if lumina_keys.ensure_keys() else 'lumina gateway key FAILED')" 2>&1 | sed 's/^/  /' || log "WARN: lumina key ensure failed"
  docker compose up -d --build lumina 2>&1 | tail -3 | sed 's/^/  /' || log "WARN: lumina up failed"
fi

log "purging Cloudflare edge cache (bvtech + jp zones)..."
docker compose exec -T api python - <<'PYPURGE' 2>&1 | sed 's/^/  /' || log "WARN: cache purge step failed"
from app.core.db import SessionLocal
from app.services import cloudflare
db = SessionLocal()
try:
    for site in ("bvtech", "jp"):
        try:
            r = cloudflare.purge_everything(db, site)
            print(f"{site}: {r.get('detail')}")
        except Exception as e:
            print(f"{site}: purge error {e}")
finally:
    db.close()
PYPURGE

# v1.149: AUTO-PUBLISH the static site so SITE changes (nav, tools, the captcha
# sweep across every form, new pages) go live automatically too — not just the
# API container. destination.publish is idempotent (commits only changed files)
# and resilient (chunked GitLab commits), but it is heavier than a redeploy, so
# we throttle it to at most once per 30 min and run it best-effort AFTER the api
# is already up (it can never break the deploy). Opt out with OPSPILOT_AUTO_PUBLISH=0.
STAMP="/var/tmp/opspilot-last-publish"
PUB_AGE=$(( $(date +%s) - $(stat -c %Y "$STAMP" 2>/dev/null || echo 0) ))
if [ "${OPSPILOT_AUTO_PUBLISH:-1}" = "1" ] && [ "$PUB_AGE" -gt 1800 ]; then
  log "publishing static site (destination.publish) so site changes go live..."
  docker compose exec -T api python - <<'PYPUB' 2>&1 | sed 's/^/  /' || log "WARN: site publish step failed"
from app.core.db import SessionLocal
from app.services import destination
db = SessionLocal()
try:
    r = destination.publish(db)
    print(f"publish ok={r.get('ok')} pages={len(r.get('pages', []))}")
except Exception as e:
    print(f"publish error: {e}")
finally:
    db.close()
PYPUB
  touch "$STAMP"
fi
log "DONE."
