import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = readFileSync(require.resolve("expo-task-manager"), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    allowJs: true,
  },
}).outputText;

test("native-owned Expo headless keeper stays pending until native task completion", async () => {
  const registrations = new Map();
  const dependencies = {
    "react-native": {
      AppRegistry: {
        registerHeadlessTask: (name, provider) =>
          registrations.set(name, provider),
      },
    },
    "expo-modules-core": {
      Platform: { OS: "android" },
      LegacyEventEmitter: class {
        addListener() {}
      },
      UnavailabilityError: class extends Error {},
    },
    "./ExpoTaskManager": {},
  };
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    require: (name) => {
      assert.ok(name in dependencies, name);
      return dependencies[name];
    },
  });
  const provider = registrations.get("expo-task-manager");
  assert.equal(typeof provider, "function");
  let finished = false;
  const keeper = provider()();
  keeper.then(() => {
    finished = true;
  });
  await Promise.resolve();
  await Promise.resolve();
  // React Native auto-finishes resolved JS tasks, which would pause timers
  // before Expo's own asynchronous notification/location executor finishes.
  assert.equal(finished, false);
});
