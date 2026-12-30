FROM node:24-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/admin/package.json apps/admin/package.json
RUN npm ci --workspace @dgcharge/api --workspace @dgcharge/admin

COPY tsconfig.base.json ./
COPY apps/api apps/api
COPY apps/admin apps/admin
RUN npm run build --workspace @dgcharge/api && npm run build --workspace @dgcharge/admin

FROM node:24-bookworm-slim AS runtime
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
RUN npm ci --omit=dev --workspace @dgcharge/api && npm cache clean --force

COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/admin/dist apps/admin/dist
COPY templates templates
COPY tools/M07-Simulator/simulator.cjs tools/M07-Simulator/simulator.cjs

ENV HOST=0.0.0.0 PORT=3000
EXPOSE 3000
USER node
CMD ["node", "apps/api/dist/main.js"]
