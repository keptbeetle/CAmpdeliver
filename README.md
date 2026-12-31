# CampDeliver

Student-to-student food delivery at **IIITDM Jabalpur**. Order from a campus canteen, or accept a nearby delivery request and earn a delivery fee on a trip you are already making.

One account supports buying and delivering. The shared Android and web app includes Bao, the dumpling mascot, animated order progress, light and dark appearances, and campus-specific delivery tools.

[Try the web demo](https://c-ampdeliver-nextjs-94gbi2t9u-keptbeetles-projects.vercel.app/auth) · [Android builds](https://github.com/keptbeetle/CAmpdeliver/actions/workflows/android-apk.yml) · [Screenshots](#screenshots) · [Developer setup](#developer-setup)

## Public demo accounts

Enter either pair in the **normal sign-in form**, then select **Sign In**. No campus location, college email verification, payment, or personal information is needed for the simulation.

| Account           | Email                        | Password          |
| ----------------- | ---------------------------- | ----------------- |
| Maya · Buyer      | `buyer@campdeliver.test`     | `BuyerDemo1!`     |
| Arjun · Deliverer | `deliverer@campdeliver.test` | `DelivererDemo2!` |

These credentials work in the linked web preview and Android v95. Earlier GitHub Actions artifacts may predate the demo feature. The preview URL may change between versions. The session displays **PUBLIC DEMO** after sign-in.

### How to test as a buyer

1. Sign in as Maya, browse sample dishes, and try the All, Veg, and Non-veg filters.
2. Add dishes, adjust quantities, and select **Review cart**.
3. Choose a sample drop-off and place the order.
4. Select **Simulate Arjun accepting**, or switch to Arjun using **Explore the other side**.
5. Follow availability confirmation, buyer approval, pickup, travel, and arrival.
6. Send a sample chat message. Switch roles to see it from the other side.
7. At handover, use the displayed demo code, **4821**, and confirm simulated cash receipt.

### How to test as a deliverer

1. Sign in as Arjun. A sample quest is ready with dishes, a drop-off, charges, and an expiry timer.
2. Select **Accept quest**, then confirm availability.
3. Simulate Maya’s approval, mark the food purchased, start delivery, and mark yourself nearby.
4. Enter the handover code and confirm simulated cash receipt.
5. Use **Restart demo** to repeat, or **Exit demo** to return to sign-in.

### What to test

| Action                                            | Expected result                                                  |
| ------------------------------------------------- | ---------------------------------------------------------------- |
| Add and remove dishes quickly                     | Quantities and totals update within sample limits.               |
| Exceed a dish limit or the ₹500 sample food limit | The app explains the limit and prevents the change.              |
| Submit an empty cart or tap an action repeatedly  | No empty order or duplicate stage transition.                    |
| Switch buyer and deliverer                        | Both roles share the same local simulation.                      |
| Send a message after acceptance                   | It appears immediately and remains visible when switching roles. |
| Enter an incorrect handover code                  | The order stays at handover until the code is correct.           |
| Cancel before purchase approval                   | The eligible order ends. Cancellation closes after approval.     |
| Wait for an unaccepted quest to expire            | The quest expires and can be restarted.                          |
| Choose a sample issue in Student support          | A simulated report confirmation appears.                         |
| Disable internet on the test device               | The local demo remains usable.                                   |
| Exit, reload the web page, or restart the process | Demo cart, order, and messages are discarded.                    |

**Demo boundaries.** Each device or browser tab runs its own in-memory simulation. Separately signed-in phones do not exchange demo orders or messages. Switch roles within one session, or simulate the other participant’s next action. Demo reports never reach administrators, payments collect no money, and activity creates no production history. The demo provides no access to real accounts, orders, menus, administration, GPS tracking, calls, or push delivery. Native demo sessions also close after returning from at least five minutes in the background.

GPS, live maps, notification permissions, coordination between two devices, and administrator operations require the real campus flow with authorised test accounts.

## Functional features

### Buyers

- Browse canteen cards and searchable menus with prices, availability, and Veg or Non-veg labels.
- Cycle the home dietary control through Veg, All, and Non-veg. **All is the default.** Pure-veg canteen badges are derived from menu labels.
- Adjust cart quantities and review item charges and the delivery fee with animated totals.
- Detect a nearby landmark at checkout or choose a drop-off on the campus map. Delivery points must be within **1 km of the configured campus centre**.
- Follow active orders, browse past orders, and chat with the assigned deliverer.
- Pay **cash on delivery**. The deliverer purchases the food first. The current student flow avoids payment gateway charges.

### Deliverers

- Browse nearby quests with ordered dishes, pickup and drop-off details, charges, and expiry timers.
- Choose canteens to watch. The watch list filters eligible requests even with alerts switched off.
- Enable nearby-request alerts with the necessary Android permissions for background proximity monitoring.
- Confirm availability, obtain buyer approval, mark the purchase, and update delivery progress.
- Share location during the delivery. The tracking page refreshes every **10 seconds** and identifies the assigned deliverer.
- Verify the buyer’s four-digit handover code, confirm cash receipt, and review delivery earnings.

### Account and support

- Sign up with an allowed college email and email verification code. A contact phone number is required, with no paid SMS OTP flow.
- Check campus availability early in signup, with registration fallbacks for students temporarily off campus.
- Edit profile details, view signed-in devices, and access privacy and campus usage rules.
- Ask Bao specific questions about dishes and CampDeliver. Questions needing more help can lead to Student support.
- Read FAQs, submit order-linked reports, review submitted reports, chat with administrators, and send app feedback.
- Open the notification inbox and follow notifications to the relevant order, chat, quest, support, or home screen.
- Use light and dark appearances, first-use guidance, animated Bao scenes, quick press feedback, and slow-pulsing loading skeletons.

### Administration and safeguards

- Manage canteens, operating hours, locations, availability, menu prices, dietary labels, and a **maximum quantity per dish**.
- Manage landmarks and review order operations, support conversations, reports, and feedback.
- Enforce server-side pricing, campus boundaries, role checks, participant-only order access, and valid order transitions.
- Start new users at a **₹500 food limit**, with higher trust-based limits after completed paid orders. Delivery is separate. Orders allow up to eight distinct dishes from one canteen.
- Apply rate limits to sensitive or repeated actions, including sign-in, ordering, quest acceptance, chat, reports, and feedback.
- Reconcile interrupted operations and repeated taps using idempotency and pending-action recovery. Slow or lost connectivity shows loading, retry, or recovery states. Real backend operations require connectivity.

Android background alerts depend on permissions and operating-system restrictions. Force-stopping the app blocks background work until it is reopened. Foreground users follow order progress inside the app.

## Screenshots

These captures show the current shared Expo UI at a mobile viewport. Student and administrator pages use **synthetic screenshot fixtures**, including sample names, dishes, orders, and messages. They illustrate the full app and are broader than the public demo. No real student records are shown. See [capture notes](docs/screenshots/README.md) for details. Screenshots show one moment of the animated interface.

### Browse and order

| Home                               | Menu                                               | Checkout                                            |
| ---------------------------------- | -------------------------------------------------- | --------------------------------------------------- |
| ![Home](docs/screenshots/home.png) | ![Canteen menu](docs/screenshots/canteen-menu.png) | ![Cart and checkout](docs/screenshots/checkout.png) |

| Quests                                        | Orders                                                 | Earnings                                            |
| --------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------- |
| ![Nearby quests](docs/screenshots/quests.png) | ![Active and past orders](docs/screenshots/orders.png) | ![Delivery earnings](docs/screenshots/earnings.png) |

| Order status                                         | Live tracking                                        | Order chat                                     |
| ---------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------- |
| ![Order progress](docs/screenshots/order-status.png) | ![Tracking page](docs/screenshots/live-tracking.png) | ![Order chat](docs/screenshots/order-chat.png) |

The live-tracking capture records the tile provider’s **API KEY REQUIRED** response in this environment. Markers and the refresh notice render, but map tiles need separate provider/configuration verification. Public demo testing does not exercise live map tiles.

### Account and help

| Sign in                                         | Signup                                          | Dashboard                                            |
| ----------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------- |
| ![Normal sign-in](docs/screenshots/sign-in.png) | ![Create account](docs/screenshots/sign-up.png) | ![Account dashboard](docs/screenshots/dashboard.png) |

| Profile                                       | Settings and devices                       | Notifications                                             |
| --------------------------------------------- | ------------------------------------------ | --------------------------------------------------------- |
| ![Edit profile](docs/screenshots/profile.png) | ![Settings](docs/screenshots/settings.png) | ![Notification inbox](docs/screenshots/notifications.png) |

| Ask Bao                                    | Privacy                                         | Campus rules                                      |
| ------------------------------------------ | ----------------------------------------------- | ------------------------------------------------- |
| ![Bao help](docs/screenshots/bao-help.png) | ![Privacy notice](docs/screenshots/privacy.png) | ![Usage rules](docs/screenshots/campus-rules.png) |

| Feedback                                   | Support FAQs                              | Report an order                                         |
| ------------------------------------------ | ----------------------------------------- | ------------------------------------------------------- |
| ![Feedback](docs/screenshots/feedback.png) | ![FAQs](docs/screenshots/support-faq.png) | ![Report an order](docs/screenshots/support-report.png) |

| Submitted reports                                            | Chat with admin                                          | Dark appearance                              |
| ------------------------------------------------------------ | -------------------------------------------------------- | -------------------------------------------- |
| ![Submitted reports](docs/screenshots/support-submitted.png) | ![Admin conversation](docs/screenshots/support-chat.png) | ![Dark home](docs/screenshots/home-dark.png) |

### Administration

| Canteens and menus                                     | Landmarks                                                | Order operations                                   | Student support                                      |
| ------------------------------------------------------ | -------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------- |
| ![Admin canteens](docs/screenshots/admin-canteens.png) | ![Admin landmarks](docs/screenshots/admin-landmarks.png) | ![Admin orders](docs/screenshots/admin-orders.png) | ![Admin support](docs/screenshots/admin-support.png) |

### Public simulation

| Buyer demo                                           | Deliverer demo                                               |
| ---------------------------------------------------- | ------------------------------------------------------------ |
| ![Buyer simulation](docs/screenshots/demo-buyer.png) | ![Deliverer simulation](docs/screenshots/demo-deliverer.png) |

## Architecture

| Part                           | Technology                                           |
| ------------------------------ | ---------------------------------------------------- |
| Android and student web        | Expo, React Native, React Native Web, Expo Router    |
| Animation                      | React Native Reanimated and themed shared components |
| API and web administration     | Next.js App Router, tRPC                             |
| Database                       | PostgreSQL, Drizzle ORM                              |
| Authentication and live events | Supabase Auth and Realtime                           |
| Fetching and validation        | TanStack Query, Zod                                  |
| Maps                           | MapLibre Native on Android, Leaflet on web           |
| Workspace, builds, hosting     | pnpm, Turborepo, GitHub Actions, Vercel              |

```text
apps/expo/        Shared student UI, native integration, public simulation
apps/nextjs/      API gateway, hosted student web export, web administration
packages/api/    Authorisation, order workflow, business rules, routers
packages/auth/   Authentication helpers
packages/db/     Drizzle schema and SQL migrations
packages/ui/     Shared UI library
packages/validators/  Shared validation
e2e/             Integration fixtures and scenarios
e2e-expo/        Expo browser scenarios, including public-demo tests
```

## Developer setup

Use Node.js from [.nvmrc](.nvmrc), pnpm from [package.json](package.json), and a configured Supabase project. Android builds also need Java 17 and the Android SDK.

```bash
corepack enable
pnpm install --frozen-lockfile
```

Copy [.env.example](.env.example) to `.env` and configure your database and Supabase values. Keep database passwords and service-role credentials server-side. Review and apply migrations in [packages/db](packages/db) to your development database before using real account flows.

```bash
# API and administration
pnpm --filter @acme/nextjs dev
# Student browser app
pnpm --filter @acme/expo dev:web
# Expo development client
pnpm --filter @acme/expo dev
```

The Expo wrapper resolves a backend for the current branch. For a local API or a deliberate test deployment, set `EXPO_API_URL_OVERRIDE`. An Android emulator reaches a host API at port 3000 through `http://10.0.2.2:3000`. The URL must be reachable by the target device.

```bash
pnpm --filter @acme/expo export:web
pnpm --filter @acme/expo export:android
```

Exports contain JavaScript and assets. An installable APK additionally requires the Android build. A standalone installed APK must be rebuilt or receive a configured compatible update to include JavaScript changes.

## Automated verification

```bash
# Helpers, recovery, notifications, Bao, and demo-state tests
pnpm --filter @acme/expo test:notifications
# API and business rules
pnpm --filter @acme/api test
# Types
pnpm --filter @acme/expo typecheck
pnpm --filter @acme/api typecheck
# Public demo through the ordinary sign-in form
pnpm exec playwright test --config playwright.expo.config.ts public-demo.spec.ts
```

Install Chromium with `pnpm exec playwright install chromium` first. Set `EXPO_E2E_BASE_URL` to target a running app. The demo browser tests intercept backend traffic and check credential routing, cart and delivery progress, chat, incorrect handover codes, simulated payment, session cleanup, and protected navigation. Broader integration scenarios need a dedicated test environment and authorised fixtures.

The v95 checks recorded **81 passing app helper tests**, **76 passing API tests**, and **two passing mobile-browser demo scenarios**. The preview rejected anonymous access to protected catalogue, order, quest, and support endpoints. Android emulator checks in airplane mode covered buyer login, order placement, deliverer login, sample quest acceptance, and clean exit. These results describe that build.

The [Android APK workflow](.github/workflows/android-apk.yml) resolves and verifies its backend, checks Bao branding, and validates packaged configuration and feature markers. Choose the ARM64 phone artifact for a compatible physical device or the universal artifact for phone and emulator testing. Artifact downloads may require GitHub sign-in.

Earlier reports in [docs/reports](docs/reports) apply to their recorded versions.
