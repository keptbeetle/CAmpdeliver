import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const code = ts.transpileModule(
  readFileSync(
    new URL("../src/background/quest-alerts.native.ts", import.meta.url),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;

function fixture({
  permission = "granted",
  session = () => "user-a",
  candidates = [],
  consent = () => null,
} = {}) {
  const requests = [],
    delivered = [];
  const dependencies = {
    "expo-notifications": {
      PermissionStatus: { GRANTED: "granted" },
      getPermissionsAsync: async () => ({ status: permission }),
    },
    "expo-secure-store": { getItemAsync: async () => consent() },
    "./quest-location-consent": {
      questLocationConsentKey: (id) => `consent.${id}`,
    },
    "~/platform/push-registration": {},
    "~/utils/auth": {
      supabase: {
        auth: {
          getSession: async () => ({
            data: { session: { user: { id: session() } } },
          }),
        },
      },
    },
    "~/utils/api-client": {
      apiClient: {
        order: {
          nearbyQuestAlerts: {
            query: async (input) => {
              // Model the server's strict input boundary, including native-only fields.
              assert.deepEqual(Object.keys(input).sort(), [
                "canteenId",
                "latitude",
                "longitude",
              ]);
              requests.push(JSON.parse(JSON.stringify(input)));
              return candidates;
            },
          },
        },
      },
    },
    "./quest-alert-delivery": {
      createQuestAlertDelivery: () => async (_userId, candidate) => {
        delivered.push(candidate.orderId);
        return true;
      },
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    Date,
    require: (name) => {
      assert.ok(name in dependencies, "Unexpected dependency " + name);
      return dependencies[name];
    },
  });
  return { check: module.exports.checkNearbyQuestAlerts, requests, delivered };
}

test("projects a complete Expo location into the strict API coordinate contract", async () => {
  const f = fixture();
  const coordinates = {
    latitude: 23.176,
    longitude: 80.027,
    accuracy: 5,
    altitude: 420,
    altitudeAccuracy: 10,
    heading: -1,
    speed: 0,
  };
  const original = { ...coordinates };
  await f.check(coordinates, { canteenId: "amul", orderId: "quest-a" });
  assert.deepEqual(f.requests, [
    { latitude: 23.176, longitude: 80.027, canteenId: "amul" },
  ]);
  assert.deepEqual(coordinates, original);
});

test("a callback for a different account cannot query or deliver alerts", async () => {
  const f = fixture();
  assert.equal(
    await f.check(
      { latitude: 23.176, longitude: 80.027 },
      { userId: "user-b" },
    ),
    0,
  );
  assert.equal(f.requests.length, 0);
});

test("denied notification permission prevents the API check", async () => {
  const f = fixture({ permission: "denied" });
  assert.equal(await f.check({ latitude: 23.176, longitude: 80.027 }), 0);
  assert.equal(f.requests.length, 0);
});

test("local opt-out suppresses alerts even before server preferences update", async () => {
  const f = fixture({
    consent: () => "disabled",
    candidates: [{ orderId: "quest-a" }],
  });
  assert.equal(await f.check({ latitude: 23.176, longitude: 80.027 }), 0);
  assert.equal(f.requests.length, 0);
  assert.equal(f.delivered.length, 0);
});

test("opting out during an API request suppresses its returned candidates", async () => {
  let reads = 0;
  const f = fixture({
    consent: () => (++reads > 1 ? "disabled" : null),
    candidates: [{ orderId: "quest-a" }],
  });
  assert.equal(await f.check({ latitude: 23.176, longitude: 80.027 }), 0);
  assert.equal(f.requests.length, 1);
  assert.equal(f.delivered.length, 0);
});

test("push recovery only delivers the requested order after rechecking identity", async () => {
  const f = fixture({
    candidates: [{ orderId: "quest-a" }, { orderId: "quest-b" }],
  });
  assert.equal(
    await f.check(
      { latitude: 23.176, longitude: 80.027 },
      { orderId: "quest-b" },
    ),
    1,
  );
  assert.deepEqual(f.delivered, ["quest-b"]);
  let reads = 0;
  const changed = fixture({
    session: () => (++reads === 1 ? "user-a" : "user-b"),
    candidates: [{ orderId: "quest-a" }],
  });
  assert.equal(await changed.check({ latitude: 23.176, longitude: 80.027 }), 0);
  assert.deepEqual(changed.delivered, []);
});
