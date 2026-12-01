# フロントエンドのビルド
FROM node:22-bookworm-slim AS frontend-build

WORKDIR /app/frontend

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build


# 管理APIのビルド
FROM node:22-bookworm-slim AS api-build

WORKDIR /app/admin-api

COPY admin-api/package*.json ./
RUN npm ci

COPY admin-api/ ./
RUN npm run build
RUN npm prune --omit=dev


# 実行用コンテナ
FROM node:22-bookworm-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3100

# 管理API
COPY --from=api-build /app/admin-api/package*.json ./admin-api/
COPY --from=api-build /app/admin-api/node_modules ./admin-api/node_modules
COPY --from=api-build /app/admin-api/dist ./admin-api/dist

# フロントエンド
COPY --from=frontend-build /app/frontend/dist ./frontend/dist

WORKDIR /app/admin-api

EXPOSE 3100

CMD ["node", "dist/index.js"]