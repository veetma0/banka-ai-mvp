FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0
ADD banka-source.tar.gz /app/
EXPOSE 3000
CMD ["node", "server.mjs"]
