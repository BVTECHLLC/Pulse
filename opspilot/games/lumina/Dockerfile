# Realm of Lumina — internal-only multiplayer realm for the BVTech portal.
# Built + started by the portal's deploy (never exposed publicly). The portal api
# container writes the gateway's PUBLIC key to a shared volume; the entrypoint
# waits for it and runs the realm in portal mode.
FROM node:24-bookworm-slim
WORKDIR /game
COPY --chown=node:node moderation.mjs package.json ./
COPY --chown=node:node realm/ ./realm/
COPY --chown=node:node vale/ ./vale/
COPY --chown=node:node accord/dist/ ./accord/dist/
COPY --chown=node:node accord/mount.mjs ./accord/mount.mjs
COPY --chown=node:node ops/backup.mjs ops/private-player.mjs ./ops/
COPY --chown=node:node entrypoint.sh ./entrypoint.sh
RUN chmod +x /game/entrypoint.sh && mkdir -m 700 /game/data && chown node:node /game/data
USER node
# PUBLIC_ORIGIN, AUTH_MODE, PORTAL_ISSUER/AUDIENCE come from compose env.
# PORTAL_PUBLIC_KEY is loaded from the shared volume by the entrypoint.
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3210 DATA_DIR=/game/data \
    BASE_PATH=/arcade/lumina/ TRUST_PROXY=true \
    LUMINA_PUBKEY_PATH=/lumina-pub/public.pem
ENTRYPOINT ["/game/entrypoint.sh"]
