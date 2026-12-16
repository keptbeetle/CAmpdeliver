import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../src/", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const home = read("app/(tabs)/index.tsx");
const menu = read("app/canteen/[id].tsx");
const control = read("components/app/Diet.tsx");
assert.match(
  home,
  /useState<Diet \| null>\(null\)/,
  "Home must start with All",
);
assert.match(
  menu,
  /const diet = parseDiet\(dietParam\);/,
  "Direct menus must use All without a diet parameter",
);
assert.match(
  control,
  /value === "veg" \? null : value === null \? "nonVeg" : "veg"/,
  "Cycle must include All",
);
assert.match(
  control,
  /return value === "veg" \|\| value === "nonVeg" \? value : null/,
  "Unset or All parameters must resolve to All",
);
assert.ok(
  !control.includes("ClearDiet") && !control.includes("Show all dish types"),
  "Use only the three-state control",
);
console.log("Verified All defaults and the single Veg, All, Non-veg control.");
