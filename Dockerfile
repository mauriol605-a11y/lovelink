# LoveLink : image de production (site compilé + serveur)
#   docker build -t lovelink .
#   docker run -p 3001:3001 -e MONGODB_URI=... -e PUBLIC_URL=https://... lovelink

# 1) Compilation du site
FROM node:22-alpine AS build
# le MongoDB de développement (très volumineux) n'est pas nécessaire pour compiler le site
ENV MONGOMS_DISABLE_POSTINSTALL=1
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# 2) Image finale : uniquement le serveur, ses dépendances de production et le site compilé
FROM node:22-alpine
ENV NODE_ENV=production PORT=3001
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3001/api/health || exit 1
CMD ["node", "server/index.js", "--prod"]
