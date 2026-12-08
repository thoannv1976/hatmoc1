# Deployment and verification

This repository contains the educational order application and its deployment scripts.
Operational cloud identifiers, billing settings and account credentials are kept in
private handover documentation.

## Deployment

Use the existing Google Cloud project with Firebase enabled. Register a Firebase
Web app, enable Email/Password and provision Firestore Standard in the selected
region if it does not exist. Deploy the supplied Firestore Rules and indexes before
creating demo data. Use explicit project and region arguments for all cloud commands.

Configure the four public Firebase web settings through environment variables.
Set VITE_USE_EMULATOR=false for cloud deployment. Use dedicated build/runtime
identities, keep runtime privileges minimal, and configure cost alerts privately.
Never commit passwords, account keys, private environment files or operational logs.

Build with npm ci and npm run build, then use the deployment script after reviewing
its target settings. Authorize the exact deployed hostname in Authentication.
Do not run the seed script again just to update the website.

## Verification

The production build passed. The deployed site was verified with 13 live Firebase
checks and 13 live browser checks. Both order indexes reached READY. Synthetic
orders created by these checks were removed. See DEPLOYMENT-RESULTS.md.

The original emulator suites did not complete during this deployment because the
Firestore Emulator transfer was too slow. Historical test results are not counted
as fresh deployment checks.

## Updating and rollback

Review and pull changes, run appropriate checks and create a new Cloud Run revision.
Retain the previous healthy revision and redirect traffic to it if necessary.
Restore Firestore Rules separately from the corresponding reviewed Git commit.
Container rollback does not restore database contents.

This remains an educational COD simulation. Server-side product price validation
is required before accepting real commercial orders.
