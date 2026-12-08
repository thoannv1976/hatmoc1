#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
readonly PROJECT=hatmoc1 REGION=asia-southeast1 SERVICE=hatmoc-order
for name in VITE_FIREBASE_API_KEY VITE_FIREBASE_AUTH_DOMAIN VITE_FIREBASE_PROJECT_ID VITE_FIREBASE_APP_ID; do
  if [[ -z "${!name:-}" ]]; then printf 'Missing %s\n' "$name" >&2; exit 1; fi
done
[[ "$VITE_FIREBASE_PROJECT_ID" == "$PROJECT" ]] || { echo 'Wrong Firebase project' >&2; exit 1; }
[[ "${VITE_USE_EMULATOR:-false}" != true ]] || { echo 'Emulator must be off' >&2; exit 1; }
gcloud run deploy "$SERVICE" --project "$PROJECT" --region "$REGION" \
  --source . --allow-unauthenticated --port 8080 \
  --service-account "hatmoc-web@${PROJECT}.iam.gserviceaccount.com" \
  --build-service-account "projects/${PROJECT}/serviceAccounts/hatmoc-build@${PROJECT}.iam.gserviceaccount.com" \
  --cpu 1 --memory 256Mi --min 0 --max 2 --concurrency 80 --timeout 60 \
  --set-env-vars "VITE_FIREBASE_API_KEY=$VITE_FIREBASE_API_KEY,VITE_FIREBASE_AUTH_DOMAIN=$VITE_FIREBASE_AUTH_DOMAIN,VITE_FIREBASE_PROJECT_ID=$VITE_FIREBASE_PROJECT_ID,VITE_FIREBASE_APP_ID=$VITE_FIREBASE_APP_ID,VITE_USE_EMULATOR=false"
gcloud run services describe "$SERVICE" --project "$PROJECT" --region "$REGION" --format='value(status.url)'
