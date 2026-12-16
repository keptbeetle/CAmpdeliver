import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

import { toggleWatched, watchedIds } from "../src/utils/canteen-watch.ts";
import {
  apiFetch,
  networkState,
  observeNetwork,
} from "../src/utils/network.ts";
import { questRemaining } from "../src/utils/quest-time.ts";

test("quest TTL is anchored to server time, resumes after sleep and stops at zero", () => {
  assert.deepEqual(questRemaining(66000, 1000, 500000, 500000), {
    seconds: 65,
    label: "1:05 left",
  });
  assert.equal(questRemaining(66000, 1000, 500000, 513000).label, "0:52 left");
  assert.equal(questRemaining(66000, 1000, 500000, 567000).label, "Expired");
  assert.equal(questRemaining(undefined, 1000, 1, 2), null);
});
test("slow writes time out once without replay, then successful reads restore connection", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const states = [];
  const unsubscribe = observeNetwork(() => states.push(networkState()));
  const transport = t.mock.method(
    globalThis,
    "fetch",
    (_url, init) =>
      new Promise((_, reject) => {
        init.signal.addEventListener("abort", () =>
          reject(new Error("timeout")),
        );
      }),
  );
  const pending = apiFetch("https://example.invalid", { method: "POST" });
  t.mock.timers.tick(4000);
  assert.equal(networkState(), "slow");
  t.mock.timers.tick(21000);
  await assert.rejects(pending, /reach CampDeliver/);
  assert.equal(transport.mock.callCount(), 1);
  transport.mock.mockImplementation(async () => new Response("ok"));
  await apiFetch("https://example.invalid");
  unsubscribe();
  assert.deepEqual(states, ["slow", "unreachable", "ok"]);
});
test("cancelling a query is not a network failure", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    (_url, init) =>
      new Promise((_, reject) => {
        init.signal.addEventListener("abort", () =>
          reject(new Error("cancelled")),
        );
      }),
  );
  const controller = new AbortController();
  const pending = apiFetch("https://example.invalid", {
    signal: controller.signal,
  });
  controller.abort();
  await assert.rejects(pending, /cancelled/);
  assert.equal(networkState(), "ok");
});

test("automatic location checks do not trap students in Android's GPS prompt", async () => {
  const source = readFileSync(
    new URL("../src/platform/location.native.ts", import.meta.url),
    "utf8",
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  let enabled = false;
  const options = [];
  const location = {
    Accuracy: { High: 6, Balanced: 3 },
    hasServicesEnabledAsync: async () => enabled,
    watchPositionAsync: async (params, report) => {
      options.push(params.mayShowUserSettingsDialog);
      report({
        timestamp: Date.now(),
        coords: { latitude: 1, longitude: 2, accuracy: 5 },
      });
      return { remove() {} };
    },
  };
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require: () => location,
    setTimeout,
    clearTimeout,
  });
  const service = exports.locationService;
  await assert.rejects(service.getCurrentPosition({}), /turned off/);
  await assert.rejects(
    service.watchPosition({}, () => {}),
    /turned off/,
  );
  assert.deepEqual(options, []);
  enabled = true;
  await service.getCurrentPosition({ requireFreshFix: true });
  await service.watchPosition({}, () => {});
  assert.deepEqual(options, [false, false]);
});

test("system notifications only interrupt the user in the background", async () => {
  const source = readFileSync(
    new URL(
      "../src/components/PushNotificationManager.native.tsx",
      import.meta.url,
    ),
    "utf8",
  );
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const AppState = { currentState: "active" };
  let handle;
  vm.runInNewContext(code, {
    exports: {},
    require(id) {
      if (id === "react-native") return { AppState };
      if (id === "expo-notifications")
        return {
          setNotificationHandler(handler) {
            handle = handler.handleNotification;
          },
        };
      return {};
    },
  });
  for (const state of ["active", "inactive", "background", "active"]) {
    AppState.currentState = state;
    const result = await handle();
    for (const key of [
      "shouldShowAlert",
      "shouldPlaySound",
      "shouldShowBanner",
      "shouldShowList",
    ])
      assert.equal(result[key], state === "background");
    assert.equal(result.shouldSetBadge, false);
  }
});

test("the default selects all active canteens and the first tap removes only its target", () => {
  const stores = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const initial = watchedIds(stores, []);
  assert.deepEqual(initial, ["a", "b", "c"]);
  const next = toggleWatched(initial, "b");
  assert.deepEqual(next, ["a", "c"]);
  assert.deepEqual(watchedIds(stores, toggleWatched(next, "b")), initial);
  assert.deepEqual(watchedIds(stores, ["b", "inactive"]), ["b"]);
  assert.deepEqual(watchedIds(stores, ["inactive"]), []);
  assert.deepEqual(toggleWatched(["a"], "a"), []);
});
