# Production image for the shell: build with the locked pnpm version, serve with nginx.
FROM node:24-bookworm-slim AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /src
RUN corepack enable pnpm
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm exec ng build shell

FROM nginxinc/nginx-unprivileged:stable-alpine-slim
# Pick up Alpine security fixes released after the base image was built.
USER root
RUN apk upgrade --no-cache
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist/shell/browser /usr/share/nginx/html
USER 101
EXPOSE 8080
