# フロントエンドのビルド（共通版）
FROM node:22-bookworm-slim AS frontend-build

WORKDIR /app/frontend-common

COPY frontend-common/package*.json ./
RUN npm ci

COPY frontend-common/ ./
RUN npm run build


# 管理APIのビルド（Firestore版）
FROM node:22-bookworm-slim AS api-build

# 共通パッケージ（firebase-auth）のコピーとビルド
WORKDIR /app/firebase-auth
COPY firebase-auth/package*.json ./
RUN npm ci
COPY firebase-auth/ ./
RUN npm run build --if-present

# backend-firestore のセットアップ
WORKDIR /app/backend-firestore
COPY backend-firestore/package*.json ./
RUN npm ci

COPY backend-firestore/ ./
RUN npm run build
RUN npm prune --omit=dev


# 実行用コンテナ
FROM node:22-bookworm-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3100

# 共通パッケージ（firebase-auth）
COPY --from=api-build /app/firebase-auth ./firebase-auth

# 管理API
COPY --from=api-build /app/backend-firestore/package*.json ./backend-firestore/
COPY --from=api-build /app/backend-firestore/node_modules ./backend-firestore/node_modules
COPY --from=api-build /app/backend-firestore/dist ./backend-firestore/dist

# 共通フロントエンド（今回の変更箇所）
COPY --from=frontend-build /app/frontend-common/dist ./frontend-common/dist

WORKDIR /app/backend-firestore

EXPOSE 3100

CMD ["node", "dist/index.js"]