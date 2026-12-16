import assert from "node:assert/strict";
import test from "node:test";

import {
  campus,
  campusCoverage,
  classifyDeliveryQuestAlert,
  distanceMetres,
  isDeliveryQuestEligible,
  landmarkLabel,
  watchesPickup,
} from "../src/services/delivery-eligibility.ts";

test("distanceMetres returns zero for identical coordinates", () => {
  assert.equal(distanceMetres(23.1765, 80.0211, 23.1765, 80.0211), 0);
});

test("delivery quest requires selected canteen availability", () => {
  const base = {
    availabilityEnabled: true,
    selectedCanteenIds: ["canteen-a"],
    canteenId: "canteen-a",
    latitude: 23.1765,
    longitude: 80.0211,
    canteenLatitude: 23.1765,
    canteenLongitude: 80.0211,
    pickupRadiusMetres: 50,
  };

  assert.equal(isDeliveryQuestEligible(base), true);
  assert.equal(
    isDeliveryQuestEligible({ ...base, availabilityEnabled: false }),
    false,
  );
  assert.equal(
    isDeliveryQuestEligible({ ...base, selectedCanteenIds: ["canteen-b"] }),
    false,
  );
  assert.equal(isDeliveryQuestEligible({ ...base, canteenId: null }), false);
});

test("delivery quest eligibility respects the configured pickup radius", () => {
  const canteenLatitude = 23.1765;
  const canteenLongitude = 80.0211;
  const nearLatitude = canteenLatitude + 0.0002;
  const farLatitude = canteenLatitude + 0.001;

  assert.equal(
    isDeliveryQuestEligible({
      availabilityEnabled: true,
      selectedCanteenIds: ["canteen-a"],
      canteenId: "canteen-a",
      latitude: nearLatitude,
      longitude: canteenLongitude,
      canteenLatitude,
      canteenLongitude,
      pickupRadiusMetres: 50,
    }),
    true,
  );

  assert.equal(
    isDeliveryQuestEligible({
      availabilityEnabled: true,
      selectedCanteenIds: ["canteen-a"],
      canteenId: "canteen-a",
      latitude: farLatitude,
      longitude: canteenLongitude,
      canteenLatitude,
      canteenLongitude,
      pickupRadiusMetres: 50,
    }),
    false,
  );
});

test("fresh nearby presence receives the normal visible quest push", () => {
  assert.equal(
    classifyDeliveryQuestAlert({
      canteenLatitude: 23.176019,
      canteenLongitude: 80.02724,
      pickupRadiusMetres: 100,
      latitude: 23.176019,
      longitude: 80.02724,
      presenceUpdatedAt: new Date("2026-09-29T00:00:30Z"),
      presenceCutoff: new Date("2026-09-29T00:00:00Z"),
      backgroundAlertsEnabled: false,
    }),
    "VISIBLE",
  );
});

test("cached outside presence cannot suppress a background user's live check", () => {
  assert.equal(
    classifyDeliveryQuestAlert({
      canteenLatitude: 23.176019,
      canteenLongitude: 80.02724,
      pickupRadiusMetres: 100,
      latitude: 23.18,
      longitude: 80.03,
      presenceUpdatedAt: new Date("2026-09-29T00:00:30Z"),
      presenceCutoff: new Date("2026-09-29T00:00:00Z"),
      backgroundAlertsEnabled: true,
    }),
    "BACKGROUND_CHECK",
  );
});

test("cached inside presence cannot bypass a background user's live check", () => {
  assert.equal(
    classifyDeliveryQuestAlert({
      canteenLatitude: 23.176019,
      canteenLongitude: 80.02724,
      pickupRadiusMetres: 100,
      latitude: 23.176019,
      longitude: 80.02724,
      presenceUpdatedAt: new Date("2026-09-29T00:00:30Z"),
      presenceCutoff: new Date("2026-09-29T00:00:00Z"),
      backgroundAlertsEnabled: true,
    }),
    "BACKGROUND_CHECK",
  );
});

test("foreground-only users outside the radius still receive no alert", () => {
  assert.equal(
    classifyDeliveryQuestAlert({
      canteenLatitude: 23.176019,
      canteenLongitude: 80.02724,
      pickupRadiusMetres: 100,
      latitude: 23.18,
      longitude: 80.03,
      presenceUpdatedAt: new Date("2026-09-29T00:00:30Z"),
      presenceCutoff: new Date("2026-09-29T00:00:00Z"),
      backgroundAlertsEnabled: false,
    }),
    "NONE",
  );
});

test("stale or missing presence uses one background candidate check", () => {
  const canteen = {
    canteenLatitude: 23.176019,
    canteenLongitude: 80.02724,
    pickupRadiusMetres: 100,
    presenceCutoff: new Date("2026-09-29T00:00:00Z"),
    backgroundAlertsEnabled: true,
  };

  assert.equal(
    classifyDeliveryQuestAlert({
      ...canteen,
      latitude: 23.176019,
      longitude: 80.02724,
      presenceUpdatedAt: new Date("2026-09-28T23:59:59Z"),
    }),
    "BACKGROUND_CHECK",
  );

  assert.equal(
    classifyDeliveryQuestAlert({
      ...canteen,
      latitude: null,
      longitude: null,
      presenceUpdatedAt: null,
    }),
    "BACKGROUND_CHECK",
  );

  assert.equal(
    classifyDeliveryQuestAlert({
      ...canteen,
      backgroundAlertsEnabled: false,
      latitude: 23.176019,
      longitude: 80.02724,
      presenceUpdatedAt: new Date("2026-09-28T23:59:59Z"),
    }),
    "NONE",
  );
});

test("IIITDMJ campus service uses a one-kilometre radius around the map center", () => {
  assert.deepEqual(campus, {
    latitude: 23.1765,
    longitude: 80.0211,
    radiusMetres: 1000,
  });
  const north = (metres) =>
    campus.latitude + ((metres / 6371000) * 180) / Math.PI;
  assert.equal(campusCoverage(north(999), campus.longitude), "inside");
  assert.equal(campusCoverage(north(1001), campus.longitude), "outside");
  assert.equal(campusCoverage(north(990), campus.longitude, 15), "uncertain");
  assert.equal(campusCoverage(north(1010), campus.longitude, 15), "uncertain");
  assert.equal(campusCoverage(north(1100), campus.longitude, 20), "outside");
  assert.equal(campusCoverage(north(500), campus.longitude, 20), "inside");
});

test("invalid campus fixes never count as an inside or outside result", () => {
  assert.equal(campusCoverage(NaN, 80), "uncertain");
  assert.equal(campusCoverage(23, Infinity), "uncertain");
  assert.equal(campusCoverage(23, 181), "uncertain");
  assert.equal(campusCoverage(23, 80, -1), "uncertain");
  assert.equal(campusCoverage(23, 80, NaN), "uncertain");
});

test("home, checkout and quest use the nearest valid landmark and its radius", () => {
  const places = [
    {
      ...campus,
      latitude: campus.latitude + 0.003,
      name: "Library",
      radius: 50,
    },
    { ...campus, name: "Nescafe", radius: 25 },
  ];
  assert.equal(landmarkLabel(campus, places), "Nescafe");
  assert.equal(
    landmarkLabel({ ...campus, latitude: campus.latitude + 0.0005 }, places),
    "Near Nescafe",
  );
  assert.equal(landmarkLabel(places[0], places), "Library");
  assert.equal(landmarkLabel(campus, []), null);
  assert.equal(
    landmarkLabel(campus, [
      { ...places[1], latitude: NaN },
      { ...places[0], name: " " },
    ]),
    null,
  );
});
test("saved watches exclude other canteens even with overlapping pickup areas", () => {
  assert.equal(watchesPickup([], "hexagon"), true);
  assert.equal(watchesPickup(["amul"], "hexagon"), false);
  assert.equal(watchesPickup(["amul"], "amul"), true);
  assert.equal(watchesPickup([], null), false);
});
