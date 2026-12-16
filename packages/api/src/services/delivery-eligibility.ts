export function distanceMetres(
  latitudeA: number,
  longitudeA: number,
  latitudeB: number,
  longitudeB: number,
) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const earthRadiusMetres = 6_371_000;
  const phi1 = toRad(latitudeA);
  const phi2 = toRad(latitudeB);
  const deltaPhi = toRad(latitudeB - latitudeA);
  const deltaLambda = toRad(longitudeB - longitudeA);
  const a =
    Math.sin(deltaPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) ** 2;
  return earthRadiusMetres * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Pilot service area around the IIITDMJ map center. Keep pickup radii
// independent: they determine which deliverers can accept a quest.
export const campus = {
  latitude: 23.1765,
  longitude: 80.0211,
  radiusMetres: 1000,
} as const;

export function campusCoverage(
  latitude: number,
  longitude: number,
  accuracyMetres = 0,
): "inside" | "outside" | "uncertain" {
  if (
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180 ||
    !Number.isFinite(accuracyMetres) ||
    accuracyMetres < 0
  )
    return "uncertain";

  const distance = distanceMetres(
    latitude,
    longitude,
    campus.latitude,
    campus.longitude,
  );
  // A fix overlapping the edge isn't proof the student is off campus.
  if (distance - accuracyMetres > campus.radiusMetres) return "outside";
  if (distance + accuracyMetres <= campus.radiusMetres) return "inside";
  return "uncertain";
}

export function isDeliveryQuestEligible({
  availabilityEnabled,
  selectedCanteenIds,
  canteenId,
  latitude,
  longitude,
  canteenLatitude,
  canteenLongitude,
  pickupRadiusMetres,
}: {
  availabilityEnabled: boolean;
  selectedCanteenIds: readonly string[];
  canteenId: string | null;
  latitude: number;
  longitude: number;
  canteenLatitude: number;
  canteenLongitude: number;
  pickupRadiusMetres: number;
}) {
  if (
    !availabilityEnabled ||
    !canteenId ||
    !selectedCanteenIds.includes(canteenId)
  ) {
    return false;
  }
  return (
    distanceMetres(latitude, longitude, canteenLatitude, canteenLongitude) <=
    pickupRadiusMetres
  );
}

export type DeliveryQuestAlertMode = "VISIBLE" | "BACKGROUND_CHECK" | "NONE";

export function classifyDeliveryQuestAlert({
  latitude,
  longitude,
  presenceUpdatedAt,
  presenceCutoff,
  backgroundAlertsEnabled,
  canteenLatitude,
  canteenLongitude,
  pickupRadiusMetres,
}: {
  latitude: number | null;
  longitude: number | null;
  presenceUpdatedAt: Date | null;
  presenceCutoff: Date;
  backgroundAlertsEnabled: boolean;
  canteenLatitude: number;
  canteenLongitude: number;
  pickupRadiusMetres: number;
}): DeliveryQuestAlertMode {
  // A recent foreground fix cannot establish where a backgrounded user is now.
  // Both cached-inside and cached-outside users need the same device check.
  if (backgroundAlertsEnabled) return "BACKGROUND_CHECK";

  const hasFreshPresence =
    latitude !== null &&
    longitude !== null &&
    presenceUpdatedAt !== null &&
    presenceUpdatedAt > presenceCutoff;

  if (!hasFreshPresence) {
    return "NONE";
  }

  return distanceMetres(
    latitude,
    longitude,
    canteenLatitude,
    canteenLongitude,
  ) <= pickupRadiusMetres
    ? "VISIBLE"
    : "NONE";
}

interface CampusPoint {
  latitude: number;
  longitude: number;
}

export function landmarkLabel(
  point: CampusPoint,
  places: readonly (CampusPoint & { name: string; radius: number })[],
) {
  let best = Infinity;
  let label: string | null = null;
  for (const place of places) {
    const name = place.name.trim();
    if (
      !name ||
      Math.abs(place.latitude) > 90 ||
      Math.abs(place.longitude) > 180
    )
      continue;
    const distance = distanceMetres(
      point.latitude,
      point.longitude,
      place.latitude,
      place.longitude,
    );
    if (distance < best) {
      best = distance;
      label = distance <= place.radius ? name : `Near ${name}`;
    }
  }
  return label;
}

// A student who has never configured watches can still browse nearby pickups.
export function watchesPickup(
  selected: readonly string[],
  canteenId: string | null,
) {
  return Boolean(
    canteenId && (!selected.length || selected.includes(canteenId)),
  );
}
