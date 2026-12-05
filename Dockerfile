# Contexto de build: la raíz de este repositorio.
# El build de Vue corre en la arquitectura de quien construye ($BUILDPLATFORM): su resultado son archivos estáticos que
# valen para cualquiera, y así la imagen de arm64 del CI no necesita emular Node.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /src
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# La API y el servicio de vídeo se sirven en el mismo origen (Nginx reenvía /api y /media a sus contenedores): las
# llamadas son relativas.
ARG VITE_API_URL=
ARG VITE_MEDIA_URL=
ENV VITE_API_URL=${VITE_API_URL} VITE_MEDIA_URL=${VITE_MEDIA_URL}
RUN pnpm build
# Orígenes de más para los vídeos en la CSP (media-src), además de R2: solo para probar con un S3 local, p. ej.
# http://127.0.0.1:8333. En los entornos de verdad va vacío.
ARG TT_EXTRA_MEDIA_SRC=
RUN if [ -n "$TT_EXTRA_MEDIA_SRC" ]; then sed -i "s#media-src 'self' blob:#media-src 'self' blob: $TT_EXTRA_MEDIA_SRC#" nginx-security-headers.inc; fi

FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/nginx-security-headers.inc /etc/nginx/conf.d/security-headers.inc
COPY --from=build /src/dist/ /usr/share/nginx/html/
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["nginx", "-g", "daemon off;"]
