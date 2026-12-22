# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS base
# OpenSSL : requis par le moteur de migrations Prisma
RUN apt-get update -q && apt-get install -y -q --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Secret factice, utile seulement pendant la construction (le vrai vient de deploy/.env)
ENV NEXT_TELEMETRY_DISABLED=1 BETTER_AUTH_SECRET=construction-uniquement-0000000000000000
RUN npx prisma generate && npm run build

FROM base AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN useradd --system --uid 1001 app
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# Outils pour appliquer les migrations au démarrage
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts ./prisma.config.ts
USER app
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && node server.js"]
