import * as Location from "expo-location";

async function requestFreshFix() {
  const startedAt = Date.now();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const position = await Promise.race([
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
        // Expo Android maps this to CurrentLocationRequest.maxUpdateAgeMillis.
        // A cached inside fix must not be reused after the user has moved out.
        timeInterval: 0,
        mayShowUserSettingsDialog: false,
      }),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("Fresh quest location timed out")),
          6_000,
        );
      }),
    ]);
    const { latitude, longitude, accuracy } = position.coords;
    if (
      !Number.isFinite(latitude) ||
      Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) ||
      Math.abs(longitude) > 180 ||
      accuracy === null ||
      !Number.isFinite(accuracy) ||
      accuracy < 0 ||
      accuracy > 50 ||
      !Number.isFinite(position.timestamp) ||
      position.timestamp < startedAt - 1_000
    ) {
      throw new Error("A fresh, accurate quest location is unavailable");
    }
    return position;
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}

export async function getQuestLocation() {
  let failure: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await requestFreshFix();
    } catch (error) {
      failure = error;
    }
    if (attempt < 2) {
      await new Promise<void>((resolve) =>
        setTimeout(resolve, 1_000 * (attempt + 1)),
      );
    }
  }
  // The server retains unnotified quests until expiry. A later foreground or
  // geofence callback can recover them without trusting an obsolete GPS fix.
  throw failure;
}
