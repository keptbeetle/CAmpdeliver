const { withAppBuildGradle } = require("expo/config-plugins");

// Expo dev launcher only uses the QR scanner in its debug source set.
// The release runtime otherwise ships ML Kit and libbarhopper for every ABI.
const packaging = `
// CampDeliver APK packaging
configurations.matching { it.name == "releaseRuntimeClasspath" }.configureEach {
    exclude group: "com.google.mlkit", module: "barcode-scanning"
    exclude group: "com.google.android.gms", module: "play-services-code-scanner"
}

// End CampDeliver APK packaging
`;

module.exports = (config) =>
  withAppBuildGradle(config, (mod) => {
    const previous =
      /\n\/\/ CampDeliver APK packaging[\s\S]*?\/\/ End CampDeliver APK packaging\n/;
    mod.modResults.contents =
      mod.modResults.contents.replace(previous, "") + packaging;
    return mod;
  });
