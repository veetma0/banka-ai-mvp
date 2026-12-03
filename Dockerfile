FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0
COPY package.json model-config.mjs catalog.mjs engine.mjs server.mjs shared.mjs ./
COPY public ./public
COPY scripts ./scripts
EXPOSE 3000
CMD ["node", "server.mjs"]
