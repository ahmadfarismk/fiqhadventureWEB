# Fiqh Adventure relay. Works on Render (Docker runtime), Fly.io and Railway; or skip Docker and use plain Node there.
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY index.js ./
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
USER node
CMD ["node", "index.js"]
