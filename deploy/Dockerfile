FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig.json tsconfig.base.json tsconfig.shared.json tsconfig.client.json tsconfig.server.json ./
COPY scripts ./scripts
COPY shared ./shared
COPY src ./src
COPY server ./server
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080 BIND_ADDRESS=0.0.0.0 UPLOAD_DIR=/data/uploads
RUN mkdir -p /data/uploads && chown -R node:node /data/uploads /app
COPY --chown=node:node package.json package-lock.json ./
USER node
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node --from=build /app/dist ./dist
CMD ["node", "dist/server/index.mjs"]
