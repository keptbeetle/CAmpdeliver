const { withAndroidManifest } = require("expo/config-plugins");

function addDialerQuery(androidManifest) {
  const manifest = androidManifest.manifest;
  const queries = manifest.queries ?? [];
  const exists = queries.some((query) =>
    query.intent?.some(
      (intent) =>
        intent.action?.some(
          (action) =>
            action.$?.["android:name"] === "android.intent.action.VIEW",
        ) && intent.data?.some((data) => data.$?.["android:scheme"] === "tel"),
    ),
  );
  if (!exists) {
    queries.push({
      intent: [
        {
          action: [{ $: { "android:name": "android.intent.action.VIEW" } }],
          data: [{ $: { "android:scheme": "tel" } }],
        },
      ],
    });
  }
  manifest.queries = queries;
  return androidManifest;
}

module.exports = (config) =>
  withAndroidManifest(config, (mod) => {
    mod.modResults = addDialerQuery(mod.modResults);
    return mod;
  });
module.exports.addDialerQuery = addDialerQuery;
