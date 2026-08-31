# syntax=docker/dockerfile:1

# The previous single-stage build ran `npm ci --only=production` and then
# `npm run build`, which could never work: tsc is a devDependency. Splitting the
# build from the runtime fixes that and keeps dev tooling out of the final image.

# ---- deps: full dependency tree, needed to compile ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- build: emit dist/ ----
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json tsconfig.json ./
COPY src ./src
RUN npm run build

# ---- runtime: production dependencies plus compiled output ----
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist ./dist
COPY docs ./docs

USER node
EXPOSE 4000

# Uses the /health route; no curl in the image, so call it from node itself.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Same image for API and worker. Set PROCESS_ROLE=worker on the worker service.
CMD ["sh", "-c", "if [ \"$PROCESS_ROLE\" = \"worker\" ]; then node dist/queue/worker.js; else node dist/index.js; fi"]
