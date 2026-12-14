# Private staging template only. Build context is the extracted project root.
# Use a reviewed, digest-pinned Node 24 image before production.
FROM node:24-bookworm-slim
WORKDIR /game
COPY --chown=node:node moderation.mjs package.json ./
COPY --chown=node:node realm/ ./realm/
COPY --chown=node:node vale/ ./vale/
COPY --chown=node:node ops/backup.mjs ./ops/backup.mjs
RUN mkdir -m 700 /game/data && chown node:node /game/data
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3210 DATA_DIR=/game/data BASE_PATH=/arcade/lumina/ TRUST_PROXY=false
# PUBLIC_ORIGIN must be supplied separately. No published host port.
CMD ["node", "realm/server.mjs"]
