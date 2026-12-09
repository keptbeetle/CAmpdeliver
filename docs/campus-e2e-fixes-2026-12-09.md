# Campus E2E findings: fixes and verification

Branch: `codex/fix-campus-e2e-findings`. Baseline: main merge `60d2c47`.

The original two-emulator run found 24 failed checks across ten findings.
The changes below are implemented. Native acceptance remains pending until the
rebuilt APK completes the campus suite, including the untouched 30-minute test.

| Finding                                                    | Change                                                                                                                                                       | Focused verification                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Cached presence decides alerts after movement              | Opted-in background recipients always perform a live eligibility check                                                                                       | Eight eligibility tests passed                                                                                                    |
| No alert when entering a canteen with a pending quest      | Register selected canteen geofences; query pending eligible quests on entry and foreground location changes; share per-account deduplication with push       | Thirteen client tests and ten private-QA API checks passed                                                                        |
| Transient location failure drops a background alert        | Request a fresh precise fix, with three bounded attempts and backoff                                                                                         | Six location adapter tests passed; aged native verification pending                                                               |
| Client broadcasts rejected by private-channel write policy | Authorized API mutations publish private database broadcasts after commit; clients subscribe without direct publishing                                       | Four mapping tests and seven live transport/API checks passed                                                                     |
| Terminal orders accept chat messages through the API       | Lock and verify active assigned order status before inserting a message                                                                                      | Nine private-QA API checks passed                                                                                                 |
| Timestamps shift with server time zone                     | Match the twelve legacy UTC timestamp columns to their actual PostgreSQL type                                                                                | Three time-zone tests and five live API comparisons passed; no stored data altered                                                |
| Android reports no dialer                                  | Add a scoped `VIEW` / `tel` package visibility query                                                                                                         | Three plugin tests and Expo manifest introspection passed; APK dialer check pending                                               |
| Unknown canteen appears active                             | Resolve catalog loading, errors and missing IDs before rendering menu or checkout                                                                            | Typecheck and targeted lint passed; native link check pending                                                                     |
| Admin sign-out intermittently loops navigation             | Root protected routes own signed-out removal; cancel identity queries and clear cache after old screens unmount; remove competing sign-in/sign-out redirects | Typecheck and targeted lint passed; repeated native sign-out pending                                                              |
| Admin closure deadlocks during GPS updates                 | GPS writes take the same order lock as closure; retry whole rolled-back admin transactions for deadlock/serialization failures; coalesce client updates      | Three retry tests and four live concurrent closures passed (32 GPS requests, eight admin requests, one closure audit record each) |

The concurrent checks accept GPS rejection after an order becomes terminal.
They do not treat that rejection as a failed delivery. The precise historical
three-process deadlock sequence and the original intermittent navigation loop
were not independently reproduced during these focused checks.

## Verification boundaries

- Tests use five synthetic accounts in private QA schemas, with the current six
  real IIITDM Jabalpur campus canteens, thirteen products and six hostel locations.
- The fixed-build rerun has a fresh schema and separate result directory. The
  original evidence is preserved. No real campus orders or money transfers are
  created by these tests.
- The local APK uses a loopback API and is for emulator testing. The production
  branch and production database schema are not changed by this rerun.
- Android force-stop requires manual reopening. A transport outage is recorded
  separately from a business-alert failure using a visible push control.
- A successful unit or API check is not evidence that Android delivered an
  aged background notification. That requires the timed native observation.

Focused evidence is under `test-results/fixes-2026-12-09`; the fixed native rerun
is under `test-results/emulator-e2e-fixed-2026-12-09`. These ignored directories
also contain private fixture material and must not be bulk committed.
