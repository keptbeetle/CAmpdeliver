import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = ts.transpileModule(
  readFileSync(
    new URL("../src/background/quest-location.native.ts", import.meta.url),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
const fix = (overrides = {}) => ({
  timestamp: Date.now(),
  coords: { latitude: 23.176, longitude: 80.027, accuracy: 5 },
  ...overrides,
});
function fixture(getPosition) {
  let attempts = 0;
  const module = { exports: {} };
  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    Date,
    Error,
    Number,
    Promise,
    Math,
    clearTimeout,
    setTimeout: (fn, delay) => setTimeout(fn, Math.min(delay, 8)),
    require: (name) => {
      assert.equal(name, "expo-location");
      return {
        Accuracy: { High: 4 },
        getCurrentPositionAsync: async (options) => {
          assert.equal(options.mayShowUserSettingsDialog, false);
          assert.equal(options.timeInterval, 0);
          return getPosition(++attempts);
        },
      };
    },
  });
  return { get: module.exports.getQuestLocation, attempts: () => attempts };
}
test("a fresh precise fix succeeds on the first request", async () => {
  const f = fixture(async () => fix());
  assert.equal((await f.get()).coords.latitude, 23.176);
  assert.equal(f.attempts(), 1);
});
test("a transient background-provider failure is retried", async () => {
  const f = fixture(async (attempt) => {
    if (attempt === 1) throw new Error("Current location is unavailable");
    return fix();
  });
  await f.get();
  assert.equal(f.attempts(), 2);
});
test("a stale inside fix cannot replace a current outside fix", async () => {
  const f = fixture(async (attempt) =>
    attempt === 1
      ? fix({ timestamp: Date.now() - 30000 })
      : fix({ coords: { latitude: 23.18, longitude: 80.03, accuracy: 5 } }),
  );
  assert.equal((await f.get()).coords.latitude, 23.18);
  assert.equal(f.attempts(), 2);
});
test("poor accuracy triggers a new fix instead of a potentially wrong alert", async () => {
  const f = fixture(async (attempt) =>
    attempt === 1
      ? fix({ coords: { latitude: 0, longitude: 0, accuracy: 500 } })
      : fix(),
  );
  assert.equal((await f.get()).coords.accuracy, 5);
  assert.equal(f.attempts(), 2);
});
test("unresponsive native requests are bounded to three attempts", async () => {
  const f = fixture(() => new Promise(() => {}));
  await assert.rejects(f.get(), /timed out/);
  assert.equal(f.attempts(), 3);
});
test("invalid fixes cannot escape the location boundary", async () => {
  const f = fixture(async () => fix({ timestamp: NaN }));
  await assert.rejects(f.get(), /fresh, accurate/);
  assert.equal(f.attempts(), 3);
});
