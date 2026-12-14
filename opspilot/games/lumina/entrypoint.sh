#!/bin/sh
# Wait for the portal gateway to publish its Ed25519 PUBLIC key to the shared
# volume, load it as PORTAL_PUBLIC_KEY, then start the realm in portal mode.
set -e
KEY="${LUMINA_PUBKEY_PATH:-/lumina-pub/public.pem}"
i=0
while [ ! -s "$KEY" ]; do
  i=$((i + 1))
  if [ "$i" -gt 90 ]; then
    echo "lumina: gateway public key never appeared at $KEY — exiting so the deploy retries" >&2
    exit 1
  fi
  echo "lumina: waiting for gateway public key at $KEY ($i)"
  sleep 2
done
PORTAL_PUBLIC_KEY="$(cat "$KEY")"
export PORTAL_PUBLIC_KEY
echo "lumina: gateway public key loaded; starting realm in portal mode"
exec node realm/server.mjs
