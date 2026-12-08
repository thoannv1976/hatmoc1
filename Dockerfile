# Bước 1: build web app tĩnh bằng Vite
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Bước 2: phục vụ bằng Nginx trên cổng $PORT mà Cloud Run cấp (mặc định 8080)
FROM nginx:1.27-alpine
ENV PORT=8080
COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY docker/40-env-config.sh /docker-entrypoint.d/40-env-config.sh
RUN chmod +x /docker-entrypoint.d/40-env-config.sh
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
