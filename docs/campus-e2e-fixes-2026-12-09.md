# Campus E2E findings: fixes and verification

Branch: `codex/fix-campus-e2e-findings`. Baseline: main merge `60d2c47`.
Review: [PR #19](https://github.com/keptbeetle/CAmpdeliver/pull/19).

The original two-emulator run recorded 24 failed checks across ten findings.
All twelve tracked findings, including two additional startup/presence findings,
have implemented fixes and passing verification within the build scopes below.
The completed rerun on 2026-12-10 records 374 passing checks, zero current failures
and one expected Android Force-stop block, plus 159 passing unit/helper tests.

## Causes, solutions and verification

| Finding                                         | Cause and solution                                                                                                                                                                            | Verification                                                                                                                                                                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cached coordinates decide alerts after movement | Cached presence survived movement. Require fresh precise GPS and server eligibility checks for background candidates.                                                                         | Native cached-inside/leave and cached-outside/enter checks pass; unselected-canteen and opt-out suppression pass.                                                                                                    |
| No alert on entry with a pending quest          | Entry recovery was absent, and SDK job rescheduling could starve background callbacks. Register selected regions, query pending quests and preserve queued native jobs.                       | Entry checks across six canteens pass. The final APK passes outside suppression and background pending-entry within the original 35-second window, before reopening.                                                 |
| Background GPS and aged alerts                  | Pushes reached the app, but fresh acquisition and JavaScript timeout work stalled with the UI closed. Add explicitly consented ongoing location and pinned native lifecycle/scheduling fixes. | Six background canteen controls pass with exactly one alert each. Native monitoring lifecycle passes. Both phones receive exactly one alert after more than 30 minutes untouched; independent push probes also pass. |
| Private realtime publication rejected           | Client publication conflicted with the private write policy. Publish authorized changes from the API after commit and retain protected subscriptions.                                         | Both members receive location, chat and order events; outsider membership and client publication remain denied.                                                                                                      |
| Terminal order chat accepted                    | The API did not enforce terminal status under the order lock. Check active assignment and status before inserting.                                                                            | Nine focused API checks pass, including terminal-state rejection.                                                                                                                                                    |
| Timestamp drift                                 | Legacy UTC columns were mapped to the wrong PostgreSQL timestamp type. Match the actual twelve column types without rewriting stored data.                                                    | Three time-zone tests and five live API comparisons pass.                                                                                                                                                            |
| Android reports no dialer                       | The manifest omitted scoped package visibility for the dialer intent. Add the `VIEW` / `tel` query.                                                                                           | Native dialer opening and current authorized QA number prefill pass; no call placed.                                                                                                                                 |
| Missing canteen appears active                  | Loading/error/missing catalog responses reached menu rendering. Resolve these states before menu and checkout.                                                                                | Native invalid-canteen link, lint and typecheck pass.                                                                                                                                                                |
| Admin logout navigation races                   | Competing redirects and old identity caches raced. Let protected routes own removal, cancel identity queries and clear caches after unmount. Stop old-account monitoring.                     | Five repeated native admin sign-outs, student sign-out and identity restoration pass.                                                                                                                                |
| Admin closure conflicts with GPS                | GPS and admin transactions locked inconsistently. Share the order lock and retry whole rolled-back transactions after deadlock/serialization errors.                                          | Four focused closures with 32 GPS and eight admin requests pass, with one closure audit each. Native exception resolution also passes.                                                                               |
| Saved-session cold links disappear              | Early redirects replaced the requested route before identity/cache restoration. Wait for readiness and redirect only from focused auth screens.                                               | Native cold Quests, canteen and order-history links pass.                                                                                                                                                            |
| Last foreground location sample is lost         | Rate limiting dropped the final movement sample. Coalesce the latest sample and cancel stale watches and queued work.                                                                         | Six scheduler tests and six native inside/outside checks pass at Amul, Hall-1 and Nescafe.                                                                                                                           |

## Ongoing quest monitoring

The user explicitly selected an ongoing Android service while Quest alerts are
enabled. Fresh on-device consent is required; existing availability flags do not
silently enable continuous location. The app explains the visible notification,
background location and battery use. Native callbacks publish precise fresh
presence and check eligible pending quests while the UI is closed.

Opt-out stops local monitoring before updating network preferences. Logout and
identity changes stop the old account's tasks; logout also clears server
availability, presence and push registration. Same-account UI recreation retains
monitoring, and foreground restoration reapplies a persisted native registration.
Native checks verify the visible notification, service removal on opt-out,
logout cleanup and sign-in restoration with monitoring off.

This mode retains an active location service while the UI is closed. It does not
establish killed-process or FCM-only business-alert delivery. Android Force stop
is tested separately and requires manual reopening.

## Native dependency fixes

Diagnostic traces identified collected React contexts, headless lifetime/timer
problems and an SDK cancel/reschedule loop that withheld JavaScript dispatch even
though native location intents continued. SDK 54 backports cover application
context ownership, pending headless work, manager lifetime, callback release,
notification-tap recovery and job scheduling. Upstream references and the React
Native 0.81 adaptation are documented in [patches/README.md](../patches/README.md).

The affected modules compile from source through explicit Expo autolinking
configuration; SDK prebuilt archives would bypass these patches. The APK DEX and
staged dependencies were checked for the compiled backports. An installed-package
regression check verifies the pending headless Promise rather than just a local
copy of the source.

The first ongoing APK passed all six background broadcasts but failed pending
Nescafe entry. That failure and its diagnostic evidence remain archived. After
the scheduling fix, the focused entry test passed within the same window, then
all six background and four movement/preference checks passed again.

## Verification

There are 159 passing unit/helper tests: API 63, database 32, notification 47 and
Android helpers 17. Workspace lint/typecheck completed 21 successful tasks;
existing Next.js image warnings remain. API/database builds, native Android
source compilation, CI client builds and the universal Android APK build pass.

Campus verification includes six fully native deliveries with 89 step checks,
36 API canteen/hostel routes, 48 direct-payment/role checks, 21 API smoke checks,
17 admin CRUD checks, 11 auth/inventory/concurrency checks and 17 alternate API
checks. Native catalog, negative authentication, admin, exception, cancellation,
permission-denial and monitoring lifecycle checks also pass. No live email OTP
was sent, and the dialer check placed no call.

Both emulators passed recent-background quest controls and have distinct push
registrations. The real screen-off experiment passed after 1,814 seconds with the
deliverer UI removed from Recents and 1,801 seconds with the buyer UI on Home.
The opted-in location services were still active, and each phone received exactly
one matching fresh-order quest alert before waking. Independent visible push
transport probes also passed on both phones. No clock acceleration or forced
Doze was used. One emulator's wall clock drifted, so elapsed idle uses a host
monotonic clock and alert matching uses the unique order identifier; wall clocks
are not subtracted to claim exact delivery latency.

The first notification-opening attempts selected collapsed Android group
summaries. Those attempts and a transient followup network failure are retained.
The corrected harness explicitly expands the group and selects the actual quest
child. Fresh followups passed on both phones, opening Quests with the saved
session. These are navigation followups, not claims that the original aged
notifications were successfully tapped.

Android Force stop produced no alert while `stopped=true`, as expected. Manual
reopening restored monitoring, and a new order produced exactly one quest alert.
All six buyer status notifications passed while Home-backgrounded: assignment,
item availability, on the way, nearby arrival, OTP verified and completion.

All ten final audit checks passed. No public campus test orders were created;
the six canteens, thirteen products and twelve landmarks are unchanged. The five
synthetic public accounts retain no admin role or push registration, and private
QA push registrations, availability and live presence are cleared. All QA orders
are terminal. Every completed delivery has OTP and payment evidence, no legacy
settlements were created, all six native hostel GPS endpoints match, and API
earnings reconcile with completed fees. These are simulated direct-payment
acknowledgements; no real transfer occurred.

The tested background APK is `ad481f12b70ba9d93f2cbab7800d0e125f34241d6b8ef74bb55e5a2b3104d4b7`,
reviewed against product revision `fd10ce4`. CI lint, formatting, typecheck,
client builds and the universal Android APK build passed on that revision.

## Evidence and boundaries

- Five synthetic accounts and isolated QA orders use the current six real IIITDM
  Jabalpur canteens, thirteen products and six hostel coordinates. The final audit
  verifies all twelve campus landmarks and the public catalog against the snapshot.
- Six native deliveries use the recorded native-journey APK. Foreground alerts
  and startup/presence followups use another recorded build; exception, contact,
  admin, auth and permissions include intermediate builds. The final background,
  movement, service lifecycle and aged checks use the scheduler-fixed APK. The
  report records these scopes rather than treating all checks as one binary run.
- The local x86_64 APK uses a loopback QA API. Embedded public configuration and
  absence of database/service credentials were checked. Production deployment is
  outside this acceptance run; main is unchanged by the fix branch.
- Cloud private-channel membership policies reference public orders. Private QA
  native chat/maps include API recovery polling. Independent protected WebSocket
  tests use an existing synthetic public-order channel without creating or
  modifying public campus orders.
- The exact historical three-process deadlock and intermittent navigation race
  were not independently reproduced. Focused concurrent closures and repeated
  native logouts validate the implemented changes.
- Original failures and corrected harness attempts remain in the evidence. These
  include the inactive-canteen error expectation, OTP-lock counter expectation,
  Android 16 resumed-activity labels and a concurrent-producer setup collision.
- No real money transfer, live email OTP delivery, physical-device/OEM battery
  behavior, iOS runtime or production deployment is established by these results.

Focused evidence is under `test-results/fixes-2026-12-09`; native rerun evidence
and the generated HTML/JSON report are under
`test-results/emulator-e2e-fixed-2026-12-09`. These ignored directories also hold
private fixture material and must not be bulk committed.
