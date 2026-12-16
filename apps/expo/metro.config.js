// Learn more: https://docs.expo.dev/guides/monorepos/
const { createHash } = require("node:crypto");
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const { FileStore } = require("metro-cache");
const { withNativewind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// Expo inlines public variables during transformation. A cached module from
// a production build must never send a preview APK to the old backend.
const environmentKey = createHash("sha256")
  .update(
    JSON.stringify([
      process.env.EXPO_PUBLIC_API_URL,
      process.env.EXPO_PUBLIC_SUPABASE_URL,
      process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    ]),
  )
  .digest("hex")
  .slice(0, 16);

config.cacheStores = [
  new FileStore({
    root: path.join(
      __dirname,
      "node_modules",
      ".cache",
      "metro",
      environmentKey,
    ),
  }),
];

/** @type {import('expo/metro-config').MetroConfig} */
module.exports = withNativewind(config);
