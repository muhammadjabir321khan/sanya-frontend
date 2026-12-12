# syntax=docker/dockerfile:1.7
# SaniyaParts web (Nuxt 4 SSR). Runtime config comes from the environment:
#   NUXT_PUBLIC_API_BASE  public API address used by browsers
#   NUXT_API_BASE_SERVER  internal API address used during SSR (optional)
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.output ./.output
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
