import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const taskName = "CAMPDELIVER_QUEST_PRESENCE_V1";
const configKey = "campdeliver.quest-presence.v1";
const consentKey = (id) => `campdeliver.quest-location-consent.v1.${id}`;
const code = ts.transpileModule(
  readFileSync(
    new URL("../src/background/quest-presence-task.native.ts", import.meta.url),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;

function fixture({ permission = "granted", start, mutate } = {}) {
  const storage = new Map(),
    tasks = new Map(),
    starts = [],
    updates = [],
    checks = [];
  const appState = { currentState: "active" };
  let started = false,
    now = 50_000,
    userId = "user-a";
  const deps = {
    "react-native": { Platform: { OS: "android" }, AppState: appState },
    "expo-location": {
      PermissionStatus: { GRANTED: "granted" },
      Accuracy: { High: 4 },
      getForegroundPermissionsAsync: async () => ({ status: permission }),
      getBackgroundPermissionsAsync: async () => ({ status: permission }),
      hasStartedLocationUpdatesAsync: async () => started,
      stopLocationUpdatesAsync: async () => {
        started = false;
      },
      startLocationUpdatesAsync: async (name, options) => {
        if (start) await start();
        assert.equal(name, taskName);
        starts.push(options);
        started = true;
      },
    },
    "expo-notifications": {
      PermissionStatus: { GRANTED: "granted" },
      getPermissionsAsync: async () => ({ status: permission }),
    },
    "expo-secure-store": {
      getItemAsync: async (key) => storage.get(key) ?? null,
      setItemAsync: async (key, value) => {
        storage.set(key, value);
      },
      deleteItemAsync: async (key) => {
        storage.delete(key);
      },
    },
    "expo-task-manager": {
      isTaskDefined: (name) => tasks.has(name),
      isTaskRegisteredAsync: async () => started,
      defineTask: (name, handler) => tasks.set(name, handler),
    },
    "~/utils/auth": {
      supabase: {
        auth: {
          getSession: async () => ({
            data: { session: userId ? { user: { id: userId } } : null },
          }),
        },
      },
    },
    "~/utils/api-client": {
      apiClient: {
        auth: {
          updateDeliveryPresence: {
            mutate: async (input) => {
              updates.push(input);
              return mutate
                ? await mutate(input)
                : { accepted: true, backgroundMonitoringEnabled: true };
            },
          },
        },
      },
    },
    "./quest-alerts.native": {
      checkNearbyQuestAlerts: async (...args) => {
        checks.push(args);
      },
    },
    "./quest-location-consent": { questLocationConsentKey: consentKey },
  };
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    Date,
    console,
    performance: { now: () => now },
    require: (name) => {
      assert.ok(name in deps, name);
      return deps[name];
    },
    // Intentionally no JS timers: native location callbacks must drive work.
  });
  const fix = (changes = {}) => ({
    timestamp: Date.now(),
    coords: { latitude: 23.176, longitude: 80.027, accuracy: 5 },
    ...changes,
  });
  return {
    api: module.exports,
    storage,
    starts,
    updates,
    checks,
    appState,
    fix,
    event: (locations = [fix()]) =>
      tasks.get(taskName)({ data: { locations }, error: null }),
    tick: () => {
      now += 10_000;
    },
    user: (id) => {
      userId = id;
    },
    started: () => started,
    async enable() {
      await module.exports.setQuestLocationConsent("user-a", true);
      return module.exports.syncQuestPresence("user-a", true);
    },
  };
}

test("legacy availability alone never starts ongoing location", async () => {
  const f = fixture();
  assert.equal(await f.api.syncQuestPresence("user-a", true), false);
  assert.equal(f.starts.length, 0);
});

test("explicit foreground opt-in starts a persistent visible location service", async () => {
  const f = fixture();
  assert.equal(await f.enable(), true);
  assert.equal(f.starts[0].foregroundService.killServiceOnDestroy, false);
  assert.match(f.starts[0].foregroundService.notificationTitle, /quest alerts/);
  assert.equal(f.starts[0].accuracy, 4);
  assert.equal(f.starts[0].timeInterval, 5000);
});

test("restoring consent in background cannot start a forbidden foreground service", async () => {
  const f = fixture();
  f.appState.currentState = "background";
  assert.equal(await f.enable(), false);
  assert.equal(f.starts.length, 0);
});

test("foreground transitions do not repost the Android location notice", async () => {
  const f = fixture();
  await f.enable();
  await f.api.syncQuestPresence("user-a", true);
  assert.equal(f.starts.length, 1);
  f.appState.currentState = "background";
  assert.equal(await f.api.syncQuestPresence("user-a", true), true);
  assert.equal(f.starts.length, 1);
});

test("same-user UI restore preserves native monitoring; logout revokes it", async () => {
  const f = fixture();
  await f.enable();
  f.appState.currentState = "background";
  await f.api.reconcileQuestPresenceIdentity("user-a");
  assert.equal(f.started(), true);
  await f.api.reconcileQuestPresenceIdentity(null);
  assert.equal(f.started(), false);
  assert.equal(await f.api.hasQuestLocationConsent("user-a"), false);
  assert.equal(f.storage.has(configKey), false);
});

test("account change stops the old service without consenting for the new user", async () => {
  const f = fixture();
  await f.enable();
  await f.api.reconcileQuestPresenceIdentity("user-b");
  assert.equal(f.started(), false);
  assert.equal(await f.api.hasQuestLocationConsent("user-b"), false);
});

test("denied permissions cannot start the service", async () => {
  const f = fixture({ permission: "denied" });
  assert.equal(await f.enable(), false);
  assert.equal(f.started(), false);
});

test("native background fixes publish strict coordinates and recover nearby alerts without JS timers", async () => {
  const f = fixture();
  await f.enable();
  f.appState.currentState = "background";
  await f.event();
  assert.equal(f.updates.length, 1);
  assert.deepEqual(Object.keys(f.updates[0]).sort(), ["latitude", "longitude"]);
  assert.equal(f.checks[0][1].userId, "user-a");
  await f.event();
  assert.equal(f.updates.length, 1);
  f.tick();
  await f.event();
  assert.equal(f.updates.length, 2);
});

test("stale, future and imprecise native fixes never publish presence", async () => {
  const f = fixture();
  await f.enable();
  f.appState.currentState = "background";
  await f.event([f.fix({ timestamp: Date.now() - 16_000 })]);
  await f.event([f.fix({ timestamp: Date.now() + 10_000 })]);
  await f.event([
    f.fix({ coords: { latitude: 23.176, longitude: 80.027, accuracy: 100 } }),
  ]);
  assert.equal(f.updates.length, 0);
});

test("foreground UI leaves publication to its existing watch", async () => {
  const f = fixture();
  await f.enable();
  await f.event();
  assert.equal(f.updates.length, 0);
});

test("remote opt-out stops monitoring and cannot deliver an alert", async () => {
  const f = fixture({
    mutate: async () => ({
      accepted: false,
      backgroundMonitoringEnabled: false,
    }),
  });
  await f.enable();
  f.appState.currentState = "background";
  await f.event();
  assert.equal(f.started(), false);
  assert.equal(f.checks.length, 0);
});

test("an old queued location callback cannot act as a newly signed-in user", async () => {
  const f = fixture();
  await f.enable();
  f.user("user-b");
  f.appState.currentState = "background";
  await f.event();
  assert.equal(f.started(), false);
  assert.equal(f.updates.length, 0);
});

test("opting out while registration is in flight wins over the pending start", async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const f = fixture({ start: () => gate });
  const enabling = f.enable();
  await Promise.resolve();
  const disabling = f.api.setQuestLocationConsent("user-a", false);
  release();
  await Promise.all([enabling, disabling]);
  assert.equal(f.started(), false);
  assert.equal(await f.api.hasQuestLocationConsent("user-a"), false);
});

test("only the initial service start explains alerts, even after opt out and restart", async () => {
  const f = fixture();
  await f.enable();
  await f.api.setQuestLocationConsent("user-a", false);
  await f.enable();
  assert.equal(f.starts.length, 2);
  assert.equal(
    f.starts[1].foregroundService.notificationTitle,
    "Nearby quests",
  );
});
