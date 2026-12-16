import * as Location from "expo-location";

import type { LocationService } from "./location.types";

export const locationService: LocationService = {
  async requestForegroundPermission() {
    const existing = await Location.getForegroundPermissionsAsync();
    if (existing.status === Location.PermissionStatus.GRANTED) return true;

    if (!existing.canAskAgain) return false;
    const requested = await Location.requestForegroundPermissionsAsync();
    return requested.status === Location.PermissionStatus.GRANTED;
  },
  async hasForegroundPermission() {
    const { status } = await Location.getForegroundPermissionsAsync();
    return status === Location.PermissionStatus.GRANTED;
  },
  async getCurrentPosition(options) {
    const highAccuracy = options?.highAccuracy ?? false;
    const accuracy = highAccuracy
      ? Location.Accuracy.High
      : Location.Accuracy.Balanced;
    // Declining Android's provider dialog resumes the app. Auto-refresh on
    // resume must not open the dialog again or return an old fix as current.
    if (!(await Location.hasServicesEnabledAsync())) {
      throw new Error("Location services are turned off.");
    }
    const recent = options?.requireFreshFix
      ? null
      : await Location.getLastKnownPositionAsync({
          maxAge: 10_000,
          requiredAccuracy: highAccuracy ? 50 : 100,
        });
    if (recent) {
      return {
        latitude: recent.coords.latitude,
        longitude: recent.coords.longitude,
      };
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      let subscription: Location.LocationSubscription | null = null;
      const signal = options?.signal;
      const timeout = setTimeout(() => {
        fail(
          new Error(
            "Current location timed out. Move to an open area and try again.",
          ),
        );
      }, 10_000);
      function finish() {
        settled = true;
        clearTimeout(timeout);
        signal?.removeEventListener("abort", cancel);
        subscription?.remove();
      }
      function fail(error: Error) {
        if (settled) return;
        finish();
        reject(error);
      }
      function cancel() {
        fail(new Error("Location check cancelled."));
      }
      if (signal?.aborted) {
        cancel();
        return;
      }
      signal?.addEventListener("abort", cancel);

      void Location.watchPositionAsync(
        {
          accuracy,
          mayShowUserSettingsDialog: false,
          timeInterval: 0,
          distanceInterval: 0,
        },
        (location) => {
          if (settled) return;
          if (
            options?.requireFreshFix &&
            (!Number.isFinite(location.timestamp) ||
              Date.now() - location.timestamp > 10_000 ||
              location.timestamp > Date.now() + 1000)
          )
            return;
          finish();
          resolve({
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            ...(options?.requireFreshFix && {
              accuracy: location.coords.accuracy,
            }),
          });
        },
      )
        .then((createdSubscription) => {
          subscription = createdSubscription;
          if (settled) subscription.remove();
        })
        .catch((error: unknown) => {
          fail(
            error instanceof Error
              ? error
              : new Error("Unable to read location."),
          );
        });
    });
  },
  async watchPosition(options, callback) {
    if (!(await Location.hasServicesEnabledAsync())) {
      throw new Error("Location services are turned off.");
    }
    const subscription = await Location.watchPositionAsync(
      {
        mayShowUserSettingsDialog: false,
        accuracy: options.highAccuracy
          ? Location.Accuracy.High
          : Location.Accuracy.Balanced,
        timeInterval: options.timeInterval,
        distanceInterval: options.distanceInterval,
      },
      (location) =>
        callback({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        }),
    );
    return { remove: () => subscription.remove() };
  },
};
