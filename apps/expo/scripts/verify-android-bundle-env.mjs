import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const bundlePath = resolve(
  process.cwd(),
  process.argv[2] ??
    "android/app/build/generated/assets/createBundleReleaseJsAndAssets/index.android.bundle",
);
const requiredVariables = [
  "EXPO_PUBLIC_API_URL",
  "EXPO_PUBLIC_SUPABASE_ANON_KEY",
  "EXPO_PUBLIC_SUPABASE_URL",
];

const missingVariables = requiredVariables.filter((name) => !process.env[name]);
if (missingVariables.length > 0) {
  console.error(
    `Cannot verify Android bundle; missing environment variables: ${missingVariables.join(", ")}`,
  );
  process.exit(1);
}

const bundle = readFileSync(bundlePath);
const omittedVariables = requiredVariables.filter((name) => {
  const value = process.env[name];
  return value === undefined || !bundle.includes(Buffer.from(value, "utf8"));
});

if (omittedVariables.length > 0) {
  console.error(
    `Android bundle omitted required Expo public variables: ${omittedVariables.join(", ")}`,
  );
  process.exit(1);
}

console.log(
  `Verified ${requiredVariables.length} required Expo public variables in the Android bundle.`,
);

if (process.argv[3]) {
  const config = JSON.parse(readFileSync(process.argv[3], "utf8"));
  assert.equal(config.extra.apiUrl, process.env.EXPO_PUBLIC_API_URL);
  assert.equal(config.android.package, "com.campdeliver.app");
  assert.equal(
    config.android.versionCode,
    Number(process.env.CAMPDELIVER_ANDROID_VERSION_CODE),
  );
  for (const marker of [
    "Dish type, ",
    "Include all dish types",
    "cycle through Veg, All and Non-veg",
    "Send feedback",
    "App feedback",
    "Pure veg canteens only",
    "Dish type (required)",
    "Non-veg",
    "pureVeg",
    "nonVeg",
    "Edit profile",
    "Ask Bao",
    "campdeliver.bao.tour.v1.",
    "Your first delivery",
    "Map refreshes automatically every 10 seconds",
    "Choose on campus map",
    "Nearby requests",
    "Support message",
    "clientMessageId",
    "ORDER_CHAT",
    "SUPPORT_REPLY",
    "ADMIN_SUPPORT",
    "NEW_QUEST",
    "CANTEEN_AVAILABLE",
    "buyer@campdeliver.test",
    "BuyerDemo1!",
    "deliverer@campdeliver.test",
    "DelivererDemo2!",
    "PUBLIC DEMO",
    "Exit demo",
    "Restart demo",
    "Simulate Arjun accepting",
    "Confirm simulated cash",
    "Verify demo code",
  ]) {
    assert.ok(bundle.includes(marker), `Missing Android feature: ${marker}`);
  }
  console.log(
    "Verified packaged app version, backend, both demo logins, feedback, dietary filters, pure veg, Bao, chat and notification routes.",
  );
}

assert.ok(
  !bundle.includes("Show all dish types"),
  "Obsolete separate Show all button",
);
assert.ok(
  !bundle.includes("Try a demo account"),
  "Obsolete demo login buttons",
);
