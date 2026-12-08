#!/bin/sh
# Sinh /env-config.js từ biến môi trường của Cloud Run (đặt bằng --set-env-vars).
# Chỉ đưa cấu hình web công khai của Firebase; không đặt khóa bí mật ở đây.
cat > /usr/share/nginx/html/env-config.js <<EOT
window.__ENV = {
  VITE_FIREBASE_API_KEY: "${VITE_FIREBASE_API_KEY}",
  VITE_FIREBASE_AUTH_DOMAIN: "${VITE_FIREBASE_AUTH_DOMAIN}",
  VITE_FIREBASE_PROJECT_ID: "${VITE_FIREBASE_PROJECT_ID}",
  VITE_FIREBASE_APP_ID: "${VITE_FIREBASE_APP_ID}",
  VITE_USE_EMULATOR: "false"
};
EOT
