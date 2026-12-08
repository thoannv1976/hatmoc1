# Deployment verification results

Deployment and verification completed on 2026-12-08.

| Check | Result |
|---|---|
| JavaScript and JSON syntax | Passed |
| Dependency installation and production build | Passed in Cloud Shell |
| Public HTTPS response | HTTP 200 |
| Catalogue | 12 active products displayed |
| Firestore Rules | Compiled and released |
| Order indexes | Both READY |
| Live Firebase smoke suite | 13/13 passed |
| Live browser smoke suite | 13/13 passed |
| Original Firestore Emulator Rules suite | 12/12 passed |
| Original Auth/Firestore Emulator E2E suite | 14/14 passed |
| Live registration integration check | Passed; profile persisted and subsequent login succeeded |
| Test data cleanup | Synthetic orders and the temporary signup account/profile removed |

Firebase checks covered authentication, public catalogue access, order ownership,
protection against role escalation and price edits, invalid order rejection and
permitted customer/admin order changes.

Browser checks covered catalogue/search/filtering, product details, cart totals,
login, checkout validation, order creation and persistence, admin status updates,
customer status visibility, admin-page protection, mobile layout and logout.

The browser suite waits for sign-out completion before testing protected navigation.
The final run passed all 13 checks.

The original emulator suites were completed in a separate verification session on
2026-12-08, using an isolated temporary copy and the demo-hatmoc project. All 12
Rules tests and 14 E2E tests passed, including two UI authorization checks. Mobile
screens were also captured by the E2E suite. The Vite build passed. No production
catalogue, accounts or orders were changed by these emulator tests.

The E2E runner now returns a nonzero exit code if a recorded check fails.

The existing Cloud Run service was rechecked and was healthy, serving its original
revision. Firestore remained in the expected region, both order indexes were READY,
Email/Password was enabled and the exact public hostname was authorized. The
project-scoped monthly budget and its three alert thresholds were also verified.

Private handover material contains the deployed URL, resource settings, cost-alert
configuration and account access instructions. No passwords are included here.
