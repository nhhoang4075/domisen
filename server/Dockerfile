FROM oven/bun:1.4.3-slim

WORKDIR /app
ENV NODE_ENV=production

COPY package.json bun.lock ./
COPY server/package.json server/
COPY web/package.json web/
RUN bun install --frozen-lockfile --production

COPY server server
COPY web web
USER bun
CMD ["bun", "server/src/main.ts"]
