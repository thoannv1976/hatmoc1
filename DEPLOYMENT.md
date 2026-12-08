# Hat Moc deployment

Approved target: Google Cloud/Firebase project `hatmoc1`, Cloud Run service
`hatmoc-order`, region `asia-southeast1`, GitHub `thoannv1976/hatmoc1`.

This is an educational COD simulation. Order prices are submitted by the browser;
the current rules do not verify individual prices against the product catalogue.
Use synthetic customer information only. A server-side checkout is required before
accepting real commercial orders.

## Validate

Use Node.js 22.12+ and Java 21. Run `npm ci`, `npm run test:rules`.
For end-to-end testing, start Auth/Firestore emulators, run `npm run seed:emulator`,
build with `VITE_USE_EMULATOR=true` and project `demo-hatmoc`, serve with
`npm run preview`, then run `npm run test:e2e`. Use isolated emulator data.
Historical screenshots/results in the original submission are not deployment tests.

## Cloud setup

Add Firebase to the existing project, register a Web app, enable Email/Password,
and create Firestore Standard `(default)` in Singapore only if no database exists.
Deploy rules and indexes before seeding. Wait for both order indexes to be READY.
Set a project-scoped USD 10/month alerts-only budget at 50%, 90%, and 100%.
An alerts-only budget does not cap spending.

Enable Cloud Run, Cloud Build, Artifact Registry, Firestore, Identity Toolkit,
and Firebase APIs as needed. Use a dedicated Cloud Run runtime service account
with no database/admin roles: the container serves static assets only.
Create `hatmoc-web@hatmoc1.iam.gserviceaccount.com` for this runtime and
`hatmoc-build@hatmoc1.iam.gserviceaccount.com` with `roles/run.builder` for builds.

## Deploy

Run `bash scripts/deploy-cloud-run.sh` in an authenticated Cloud Shell after
Firebase setup. Export the four public Firebase web configuration variables first.
The script validates them and deploys with explicit project and region.
Firebase web configuration is public; never pass service-account keys or passwords.

Deploy rules with `firebase deploy --project hatmoc1 --only firestore:rules,firestore:indexes`.
For seed data, set DEMO_PASSWORD privately and use Application Default Credentials;
run `npm run seed -- --project hatmoc1` only after verifying the database is empty.
Do not repeat seed on an established database: existing demo products/profiles can
be overwritten. Do not commit credentials or demo account passwords.

Add the exact Cloud Run hostname to Firebase Auth authorized domains. Test login,
registration, checkout, persisted orders, customer isolation and admin access online.
The full E2E suite changes demo catalogue data; run it against emulators, then use
limited smoke checks on the deployed demo.

## Roll back

Keep the previous image/revision and record the Git commit of each release.
Use Cloud Run traffic management to send traffic back to the previous healthy
revision. Roll back Firestore rules separately from the matching reviewed commit.
Rolling back the web container does not restore Firestore data.

## Initial execution status

Firebase was added to `hatmoc1` on 2026-12-08. Local dependency installation could
not complete because the managed terminal could not resolve registry.npmjs.org.
Local Docker engine was not running. Dependencies were installed and the Vite
production build passed in Google Cloud Shell. Firebase Email/Password was enabled,
the Web app registered, and Firestore Standard created in `asia-southeast1`.
Rules tests and cloud smoke checks must be completed and recorded before declaring
deployment successful.
