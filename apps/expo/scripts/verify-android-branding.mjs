import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { getConfig } = createRequire(import.meta.url)("expo/config");

const root = new URL("../", import.meta.url);
const { exp } = getConfig(fileURLToPath(root));
const adaptive = exp.android?.adaptiveIcon;
const options = (name) =>
  exp.plugins.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === name,
  )?.[1];
const splash = options("expo-splash-screen");

assert.equal(exp.android?.icon ?? exp.icon, "./assets/brand/bao-light.png");
assert.equal(adaptive?.foregroundImage, "./assets/brand/bao-adaptive.png");
assert.equal(adaptive?.monochromeImage, "./assets/brand/bao-monochrome.png");
assert.equal(
  options("expo-notifications")?.icon,
  "./assets/brand/bao-notification.png",
);
assert.equal(splash?.image, "./assets/brand/bao.png");
assert.equal(splash?.dark?.image, splash.image);

const res = new URL("android/app/src/main/res/", root);
function checkResource(path) {
  assert.ok(
    statSync(new URL(path, res)).size > 0,
    "Empty Android icon " + path,
  );
}
for (const density of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
  for (const suffix of ["", "_round", "_foreground", "_monochrome"]) {
    checkResource("mipmap-" + density + "/ic_launcher" + suffix + ".webp");
  }
  checkResource("drawable-" + density + "/notification_icon.png");
  checkResource("drawable-" + density + "/splashscreen_logo.png");
  checkResource("drawable-night-" + density + "/splashscreen_logo.png");
}
console.log(
  "Verified Bao launcher, splash and notification assets across five Android densities.",
);
