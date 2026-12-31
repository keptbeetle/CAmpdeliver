# Screenshot gallery

The root README embeds mobile browser captures of the shared Expo application at 390 × 844 CSS pixels. These are actual UI renders from the current v95 web export, rather than design mockups. Android uses the same screen components, with platform-specific maps, permissions, notifications, keyboards, and system chrome.

Student and administrator screens use synthetic local responses for profiles, canteens, dishes, orders, sessions, and messages. Requests to real account and order services are intercepted during capture. Administrator access in the screenshot harness is a local fixture and does not create an administrator account. The sign-in and public demo captures use the existing authentication form and local simulation.

The gallery covers every current screen route, the account-menu dashboard, all four Student support tabs, and both public demo roles. Light and dark home captures illustrate the appearance options. Screenshots are viewport captures, so a long screen may have additional controls below the fold. Dynamic route instances and every order state or modal are not individually duplicated.

## Map limitation

The live-tracking image records the current tile provider returning **API KEY REQUIRED** during capture. Markers and the refresh notice remain visible. This is a capture finding and requires separate map-provider verification. It is not evidence of successful live tracking or map availability on a real device.

## Data and privacy

All names, contact values, locations attached to sample orders, prices, times, and conversations in these images are demonstration fixtures. No production accounts were created or changed for the screenshots. Public demo credentials in the root README select a local simulation and provide no production session.

To refresh the gallery, export the current Expo web app, render its routes with synthetic responses, capture both public demo roles through the ordinary sign-in form, and review images for loading failures, private information, and missing assets. Keep the map limitation current and update screenshots when the UI changes.
