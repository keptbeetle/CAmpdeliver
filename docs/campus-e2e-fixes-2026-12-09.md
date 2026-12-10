# Campus E2E findings: fixes and verification

Branch: `codex/fix-campus-e2e-findings`. Baseline: main merge `60d2c47`.

The original two-emulator run found 24 failed checks across ten findings.
The changes below are implemented. Native acceptance remains pending until the
rebuilt APK completes the campus suite, including the untouched 30-minute test.

| Finding                                                    | Change                                                                                                                                                       | Focused verification                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Cached presence decides alerts after movement              | Opted-in background recipients always perform a live eligibility check                                                                                       | Eight eligibility tests passed                                                                                                    |
| No alert when entering a canteen with a pending quest      | Register selected canteen geofences; query pending eligible quests on entry and foreground location changes; share per-account deduplication with push       | Thirteen entry/deduplication tests, four native-to-API adapter tests and ten private-QA API checks passed                         |
| Transient location failure drops a background alert        | Request a fresh precise fix, with three bounded attempts and backoff                                                                                         | Six location adapter tests passed; aged native verification pending                                                               |
| Client broadcasts rejected by private-channel write policy | Authorized API mutations publish private database broadcasts after commit; clients subscribe without direct publishing                                       | Four mapping tests and seven live transport/API checks passed                                                                     |
| Terminal orders accept chat messages through the API       | Lock and verify active assigned order status before inserting a message                                                                                      | Nine private-QA API checks passed                                                                                                 |
| Timestamps shift with server time zone                     | Match the twelve legacy UTC timestamp columns to their actual PostgreSQL type                                                                                | Three time-zone tests and five live API comparisons passed; no stored data altered                                                |
| Android reports no dialer                                  | Add a scoped `VIEW` / `tel` package visibility query                                                                                                         | Three plugin tests and Expo manifest introspection passed; APK dialer check pending                                               |
| Unknown canteen appears active                             | Resolve catalog loading, errors and missing IDs before rendering menu or checkout                                                                            | Native invalid-link check, typecheck and targeted lint passed                                                                     |
| Admin sign-out intermittently loops navigation             | Root protected routes own signed-out removal; cancel identity queries and clear cache after old screens unmount; remove competing sign-in/sign-out redirects | Five repeated native admin sign-outs, student sign-out, identity restoration, typecheck and targeted lint passed                  |
| Admin closure deadlocks during GPS updates                 | GPS writes take the same order lock as closure; retry whole rolled-back admin transactions for deadlock/serialization failures; coalesce client updates      | Three retry tests and four live concurrent closures passed (32 GPS requests, eight admin requests, one closure audit record each) |

The concurrent checks accept GPS rejection after an order becomes terminal.
They do not treat that rejection as a failed delivery. The precise historical
three-process deadlock sequence and the original intermittent navigation loop
were not independently reproduced during these focused checks.

## Rerun progress

All six native campus deliveries (89 step checks) and all 36 API routes passed.
The 48 direct-payment/role API checks, 17 admin CRUD checks, 21 API smoke checks,
and 11 auth/inventory/concurrency checks passed. The inactive-canteen check
initially expected the wrong error code; its original observation is retained.

A first notification setup attempt changed availability through the API while
the app retained its previous cached preference. It lacked the required native
heartbeat and was archived as invalid setup. Restoring the app established the
precondition and the Amul dwell control passed. Further review caught full Expo
location metadata being passed to a strict API input. The client now sends only
latitude and longitude, covered by four additional adapter tests. The rebuilt
APK is installed for the remaining notification and exception checks.

There are now 135 passing unit/helper tests. The native happy-path journeys and
the subsequent notification phase have separate APK identities in the local
report. The projection change leaves the tested two-field foreground requests
unchanged. Native background/entry, contact, concurrent admin and aged push
acceptance checks remain in progress.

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

## Follow-up verification on 2026-12-10

Cold startup now waits for the saved identity and its query cache before mounting
protected routes. Authentication redirects run only while the auth screen is
focused. Quests, canteen and order-history cold links all passed native checks.

Foreground presence now coalesces samples during its ten-second rate limit
instead of dropping the last movement sample. Cleanup cancels queued work and
removes late native watch registrations. Six scheduler tests and six native
inside/outside checks at Amul, Hall-1 and Nescafe passed. The notification rerun
also passed the previously failing Amul outside-presence precondition.

The two followups are pushed in `382c375` and `719e763`. All 141 unit/helper
checks, workspace lint and workspace typecheck passed. Background notification,
native exception and aged-push acceptance work is still running.

### Background GPS investigation and opt-in monitoring

All eighteen foreground dwell/outside/entry checks passed across the six campus
canteens. Two Home-background controls still failed. A separate diagnostic build
confirmed the data push was received and parsed, notification/background-location
permissions were granted, and GPS acquisition started but did not complete while
the UI remained backgrounded. A visible push transport control passed. Adding
`_contentAvailable` did not resolve the stalled Android location acquisition.
JavaScript timeout/backoff tests therefore do not establish background reliability.

The fix branch now includes an Android ongoing-location mode that requires fresh,
explicit on-device consent. Existing availability flags do not enable it. The UI
explains the ongoing notification, background location and battery cost. Native
location callbacks publish precise fresh presence and check eligible pending
quests without depending on JavaScript retry timers. Foreground restoration
reapplies the native task so a persisted registration can recover its service.

Opt-out stops local monitoring before the network preference update. Logout and
account changes stop the previous account's native tasks; server logout also
clears availability and presence. Same-account UI recreation retains monitoring.
Queued alert checks honor the local opt-out marker. Lifecycle, identity and
privacy regression checks pass; emulator service and aged-alert acceptance are
still pending. This mode must not be described as a killed-process or FCM-only
delivery result: the visible location service continues while the UI is closed.

Seventeen alternate API workflows passed. The OTP-lock harness initially expected
the failure counter to remain at five; the implementation resets it when the
15-minute lock starts. A focused retest verified the future lock deadline and
rejection of even the correct OTP during that lock, retaining the first result.
The contact harness also required Android 16's current resumed-activity labels;
the actual dialer handoff will be retested before claiming native acceptance.

The dialer handoff subsequently passed against the current API-authorized QA
buyer contact, with no call placed. All eight native exception checks passed,
including note-only review, issue reopening, unpaid failed closure and paid
completion after OTP. A fresh native buyer cancellation also passed. All twelve
native negative authentication checks passed without sending an OTP.

The first ongoing-mode setup exposed a separate native dependency failure:
Expo's process-wide TaskService held a weak reference to a collected React
context, making saved task preferences null. SDK 54 dependency backports now
cover that context lifetime, background JavaScript timers, headless-manager
recovery, completed-callback release and notification-tap recovery. Their upstream
references and React Native 0.81 adaptation are documented in `patches/README.md`.
All 47 notification/helper tests pass, including the installed-package headless
keeper check. Rebuilt native acceptance remains pending.

The backported Java/Kotlin modules compiled successfully from source. The final
APK's DEX contains the headless timer keeper and notification-consumer changes;
the staged dependency files also match the pinned patched packages. The emulator
trace now shows native headless work starting and finishing while backgrounded.
Four live QA API checks passed for enabled monitoring, foreground-only mode,
logout cleanup and rejection of late presence after logout. The six-canteen
background pass and the untouched 30-minute observation are running on this APK.

All six background broadcast controls subsequently passed with exactly one
matching alert each. The two cached-position movement cases, opt-out and
unselected-canteen checks also passed. Nescafe entry with an already-existing
quest still failed its 35-second background window, so the pipeline stopped
before the aged test. That failed result is retained.

A diagnostic build showed precise fresh callbacks while foregrounded, then
continued native location intents without JavaScript job dispatch after Home.
The installed SDK's cancel/reschedule loop matches Expo's upstream #41688
scheduling defect. Its task-manager backport is being added before repeating
background entry and the longer acceptance run. The six broadcast passes alone
are not evidence that this separate entry path is fixed.

The scheduling backport compiled from source and is present in the APK. The
focused rerun passed both outside suppression and pending Nescafe entry within
the original 35-second observation window, with exactly one matching alert before
reopening the UI. The earlier failure remains in the evidence history. Affected
campus background and movement checks are being repeated before aged acceptance.
