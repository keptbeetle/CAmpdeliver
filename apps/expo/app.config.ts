import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "CAmpDeliver",
  slug: "campdeliver",
  scheme: "campdeliver",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/brand/bao-light.png",
  userInterfaceStyle: "light",
  updates: {
    fallbackToCacheTimeout: 0,
  },
  newArchEnabled: true,
  assetBundlePatterns: ["**/*"],
  ios: {
    bundleIdentifier: "com.campdeliver.app",
    supportsTablet: true,
    icon: {
      light: "./assets/brand/bao-light.png",
      dark: "./assets/brand/bao-dark.png",
    },
  },
  web: {
    bundler: "metro",
    output: "single",
    favicon: "./assets/brand/bao-light.png",
  },
  android: {
    package: "com.campdeliver.app",
    versionCode: Number(process.env.CAMPDELIVER_ANDROID_VERSION_CODE ?? 78),
    googleServicesFile: "./google-services.json",
    permissions: ["android.permission.POST_NOTIFICATIONS"],
    adaptiveIcon: {
      foregroundImage: "./assets/brand/bao-adaptive.png",
      monochromeImage: "./assets/brand/bao-monochrome.png",
      backgroundColor: "#EDF7FF",
    },
    edgeToEdgeEnabled: true,
  },
  extra: {
    eas: {
      projectId: "b658b0d5-1c62-4f07-8329-38563db9dfa3",
    },
    apiUrl:
      process.env.EXPO_PUBLIC_API_URL ||
      "https://c-ampdeliver-nextjs.vercel.app",
  },
  experiments: {
    tsconfigPaths: true,
    typedRoutes: true,
    reactCanary: true,
    reactCompiler: true,
  },
  plugins: [
    "./plugins/with-vercel-dns-fallback.cjs",
    "./plugins/with-dialer-queries.cjs",
    "./plugins/with-android-apks.cjs",
    "expo-router",
    "expo-font",
    "expo-secure-store",
    "expo-web-browser",
    [
      "@maplibre/maplibre-react-native",
      {
        android: {
          locationEngine: "default",
        },
      },
    ],
    [
      "expo-splash-screen",
      {
        backgroundColor: "#EDF7FF",
        image: "./assets/brand/bao.png",
        dark: {
          backgroundColor: "#091A30",
          image: "./assets/brand/bao.png",
        },
      },
    ],
    [
      "expo-location",
      {
        locationWhenInUsePermission:
          "CampDeliver uses your location to check campus delivery coverage, confirm your drop-off, find nearby quests and track deliveries.",
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ],
    [
      "expo-notifications",
      {
        icon: "./assets/brand/bao-notification.png",
        color: "#2459B6",
        defaultChannel: "default",
        enableBackgroundRemoteNotifications: true,
      },
    ],
  ],
});
