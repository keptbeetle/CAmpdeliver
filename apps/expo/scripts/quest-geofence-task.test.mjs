import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const code = ts.transpileModule(
  readFileSync(
    new URL("../src/background/quest-geofence-task.native.ts", import.meta.url),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
const config = {
  userId: "user-a",
  regions: [
    { identifier: "amul", latitude: 23.176, longitude: 80.027, radius: 100 },
  ],
};

function fixture({ permission = "granted", start } = {}) {
  const storage = new Map(),
    checks = [],
    tasks = new Map();
  let regions = [],
    started = false,
    locationReads = 0;
  const dependencies = {
    "react-native": { Platform: { OS: "android" } },
    "expo-location": {
      GeofencingEventType: { Enter: 1, Exit: 2 },
      PermissionStatus: { GRANTED: "granted" },
      getBackgroundPermissionsAsync: async () => ({ status: permission }),
      hasStartedGeofencingAsync: async () => started,
      startGeofencingAsync: async (_name, next) => {
        if (start) await start();
        started = true;
        regions = next;
      },
      stopGeofencingAsync: async () => {
        started = false;
      },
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
      isTaskRegisteredAsync: async () => started,
      isTaskDefined: (name) => tasks.has(name),
      defineTask: (name, fn) => tasks.set(name, fn),
    },
    "./quest-alerts.native": {
      checkNearbyQuestAlerts: async (...args) => {
        checks.push(args);
      },
    },
    "./quest-location-consent": {
      questLocationConsentKey: (id) => `consent.${id}`,
    },
    "./quest-location.native": {
      getQuestLocation: async () => {
        locationReads++;
        return { coords: { latitude: 23.17601, longitude: 80.02701 } };
      },
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    require: (name) => {
      if (!(name in dependencies))
        throw new Error("Unexpected native dependency: " + name);
      return dependencies[name];
    },
    console,
  });
  const event = async (eventType, identifier = "amul") =>
    tasks
      .values()
      .next()
      .value({ data: { eventType, region: { identifier } }, error: null });
  return {
    api: module.exports,
    event,
    storage,
    checks,
    state: () => ({ started, regions, locationReads }),
  };
}

test("registers the actual selected campus pickup regions", async () => {
  const f = fixture();
  await f.api.syncQuestGeofences(config);
  assert.equal(f.state().started, true);
  assert.equal(f.state().regions[0].radius, 100);
  assert.equal(f.state().regions[0].identifier, "amul");
});

test("entry rechecks pending quests at the device fix, never at the region center", async () => {
  const f = fixture();
  await f.api.syncQuestGeofences(config);
  await f.event(1);
  assert.equal(f.checks.length, 1);
  assert.equal(f.checks[0][0].latitude, 23.17601);
  assert.equal(f.checks[0][1].userId, "user-a");
  assert.equal(f.checks[0][1].canteenId, "amul");
});

test("exit and unselected-region callbacks cannot produce alerts", async () => {
  const f = fixture();
  await f.api.syncQuestGeofences(config);
  await f.event(2);
  await f.event(1, "nescafe");
  assert.equal(f.checks.length, 0);
  assert.equal(f.state().locationReads, 0);
});

test("opting out removes regions and blocks queued entry events", async () => {
  const f = fixture();
  await f.api.syncQuestGeofences(config);
  await f.api.syncQuestGeofences(null);
  await f.event(1);
  assert.equal(f.state().started, false);
  assert.equal(f.storage.size, 0);
  assert.equal(f.checks.length, 0);
});

test("denied background permission does not retain alert configuration", async () => {
  const f = fixture({ permission: "denied" });
  await f.api.syncQuestGeofences(config);
  await f.event(1);
  assert.equal(f.state().started, false);
  assert.equal(f.storage.size, 0);
  assert.equal(f.checks.length, 0);
});

test("a pending registration cannot undo a later logout", async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const f = fixture({ start: () => gate });
  const enabling = f.api.syncQuestGeofences(config);
  const disabling = f.api.syncQuestGeofences(null);
  release();
  await Promise.all([enabling, disabling]);
  await f.event(1);
  assert.equal(f.state().started, false);
  assert.equal(f.storage.size, 0);
  assert.equal(f.checks.length, 0);
});

test("same-user restore retains geofences, but an identity change removes them", async () => {
  const f = fixture();
  await f.api.syncQuestGeofences(config);
  await f.api.reconcileQuestGeofenceIdentity("user-a");
  assert.equal(f.state().started, true);
  await f.api.reconcileQuestGeofenceIdentity("user-b");
  await f.event(1);
  assert.equal(f.state().started, false);
  assert.equal(f.checks.length, 0);
});

test("local opt-out blocks a queued entry before reading GPS", async () => {
  const f = fixture();
  await f.api.syncQuestGeofences(config);
  f.storage.set("consent.user-a", "disabled");
  await f.event(1);
  assert.equal(f.state().locationReads, 0);
  assert.equal(f.checks.length, 0);
});
