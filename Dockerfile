# Offizielles Node-Image über den Amazon-Spiegel, Docker Hub drosselt GitHub-Builds.
FROM public.ecr.aws/docker/library/node:22-alpine
WORKDIR /app
COPY server ./server
COPY app/src/main/assets/logic.js app/src/main/assets/globus.js app/src/main/assets/sortiment.js app/src/main/assets/sync.js app/src/main/assets/planbild.js app/src/main/assets/plan.svg ./shared/
ARG VERSION=dev
ENV APP_DIR=/apps NODE_ENV=production SHARED_DIR=/app/shared DATA_DIR=/data PORT=8098 APP_VERSION=$VERSION
LABEL org.opencontainers.image.source=https://github.com/dfechner1980-png/einkaufen_globus_toenisforst
VOLUME /data
EXPOSE 8098
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:8098/api/hello || exit 1
CMD ["node", "server/server.js"]
