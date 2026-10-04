# Build: docker build -t markdown-reader .
# Run:   docker run -p 3000:3000 -e ADMIN_PASSWORD=... -v markdown-data:/app/.data markdown-reader
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
# `output: "standalone"` bundles only what the server needs.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# Docs, folders, images and sessions live here: keep it on a volume.
VOLUME /app/.data
EXPOSE 3000
CMD ["node", "server.js"]
