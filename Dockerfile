# Production image for the shell: build with the locked pnpm version, serve with nginx.
FROM node:24-bookworm-slim AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /src
RUN corepack enable pnpm
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# ARKAA_BUILD=demo builds the demo configuration (adds the /kit gallery, WEB-032); default production.
ARG ARKAA_BUILD=production
RUN pnpm exec ng build shell --configuration "$ARKAA_BUILD" && \
    if [ "$ARKAA_BUILD" = demo ]; then rm -rf dist/shell && mv dist/shell-demo dist/shell; fi

# Alpine's own nginx package, so a rebuild picks up every security fix.
FROM alpine:3
RUN apk upgrade --no-cache && apk add --no-cache nginx
COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /src/dist/shell/browser /usr/share/nginx/html
USER nginx
RUN nginx -t
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
