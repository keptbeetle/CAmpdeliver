import { useEffect } from "react";
import { AppState } from "react-native";
import * as Location from "expo-location";
import { useMutation, useQuery } from "@tanstack/react-query";

import type { LocationSubscription } from "~/platform/location.types";
import { checkNearbyQuestAlerts } from "~/background/quest-alerts.native";
import { syncQuestGeofences } from "~/background/quest-geofence-task.native";
import { syncQuestPresence } from "~/background/quest-presence-task.native";
import { locationService } from "~/platform/location";
import { useAuthSession } from "~/providers/AuthSessionProvider";
import { trpc } from "~/utils/api";
import { createLocationPublisher } from "~/utils/location-publisher";

const PRESENCE_REFRESH_MS = 10_000;
const LEGACY_GEOFENCE_TASK_NAME = "LOCATION_GEOFENCE_TASK";

export function DeliveryPresenceManager() {
  const { session } = useAuthSession();
  const { data: profile } = useQuery({
    ...trpc.auth.getMyProfile.queryOptions(),
    enabled: Boolean(session),
  });
  const { data: canteens } = useQuery({
    ...trpc.canteen.listActive.queryOptions(),
    enabled: Boolean(session),
  });
  const { mutateAsync: updatePresence } = useMutation(
    trpc.auth.updateDeliveryPresence.mutationOptions(),
  );
  const userId = session?.user.id;
  const selection = profile?.deliveryCanteenIds.join(",") ?? "";
  const profileLoaded = Boolean(profile);

  useEffect(() => {
    // Initial query loading is not an opt-out. Keep native monitoring alive
    // through UI restarts until the restored identity/preferences are known.
    if (!userId || !profileLoaded || !canteens) return;
    const selected = new Set(selection.split(","));
    const enabled =
      userId &&
      profile?.deliveryNotificationsEnabled &&
      profile.nearbyQuestAlertsEnabled;
    const config = enabled
      ? {
          userId,
          regions: canteens
            .filter((c) => selected.has(c.id))
            .map((c) => ({
              identifier: c.id,
              latitude: c.latitude,
              longitude: c.longitude,
              radius: c.radius,
              notifyOnEnter: true,
              notifyOnExit: false,
            })),
        }
      : null;
    const configure = () => {
      void syncQuestGeofences(config).catch((error: unknown) =>
        console.warn("Could not configure quest entry alerts:", error),
      );
      void syncQuestPresence(userId, Boolean(enabled)).catch((error: unknown) =>
        console.warn("Could not configure closed-app quest alerts:", error),
      );
    };
    configure();
    const foregroundSubscription = AppState.addEventListener(
      "change",
      (state) => {
        if (state === "active") configure();
      },
    );
    return () => {
      foregroundSubscription.remove();
    };
  }, [
    canteens,
    selection,
    userId,
    profileLoaded,
    profile?.deliveryNotificationsEnabled,
    profile?.nearbyQuestAlertsEnabled,
  ]);

  useEffect(() => {
    let cancelled = false;
    void Location.hasStartedGeofencingAsync(LEGACY_GEOFENCE_TASK_NAME)
      .then(async (started) => {
        if (started && !cancelled) {
          await Location.stopGeofencingAsync(LEGACY_GEOFENCE_TASK_NAME);
        }
      })
      .catch((error: unknown) =>
        console.warn("Could not remove the legacy nearby geofence:", error),
      );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!session || !profile?.deliveryNotificationsEnabled) return;

    let cancelled = false;
    let watch: LocationSubscription | null = null;
    let publisher: ReturnType<typeof createLocationPublisher> | null = null;
    let startTimer: ReturnType<typeof setTimeout> | null = null;
    let permissionRetryUsed = false;
    let generation = 0;

    const stopWatch = () => {
      generation++;
      publisher?.stop();
      publisher = null;
      watch?.remove();
      watch = null;
      if (startTimer) {
        clearTimeout(startTimer);
        startTimer = null;
      }
    };

    const startWatch = async () => {
      stopWatch();
      const startedGeneration = generation;
      const inactive = () =>
        cancelled ||
        generation !== startedGeneration ||
        AppState.currentState !== "active";
      if (inactive()) return;

      const hasPermission = await locationService.hasForegroundPermission();
      if (inactive()) return;
      if (!hasPermission) {
        if (!permissionRetryUsed) {
          permissionRetryUsed = true;
          startTimer = setTimeout(() => void startWatch(), 1500);
        }
        return;
      }

      const current = await locationService.getCurrentPosition({
        highAccuracy: true,
      });
      if (inactive()) return;
      const activePublisher = createLocationPublisher({
        intervalMs: PRESENCE_REFRESH_MS,
        async send(coords) {
          await updatePresence(coords);
          if (!inactive() && profile.nearbyQuestAlertsEnabled) {
            await checkNearbyQuestAlerts(coords, {
              userId: session.user.id,
            }).catch((error: unknown) =>
              console.warn("Could not check nearby quest alerts:", error),
            );
          }
        },
        onError: (error) =>
          console.warn("Could not refresh delivery presence:", error),
      });
      publisher = activePublisher;
      activePublisher.publish(current);
      const subscription = await locationService.watchPosition(
        {
          highAccuracy: true,
          timeInterval: PRESENCE_REFRESH_MS,
          distanceInterval: 0,
        },
        (coords) => activePublisher.publish(coords),
      );
      if (inactive()) {
        subscription.remove();
        activePublisher.stop();
        return;
      }
      watch = subscription;
    };

    void startWatch().catch((error: unknown) =>
      console.warn("Could not start delivery presence tracking:", error),
    );

    const appStateSubscription = AppState.addEventListener(
      "change",
      (state) => {
        if (state === "active") {
          permissionRetryUsed = false;
          void startWatch().catch((error: unknown) =>
            console.warn("Could not resume delivery presence tracking:", error),
          );
        } else {
          stopWatch();
        }
      },
    );

    return () => {
      cancelled = true;
      stopWatch();
      appStateSubscription.remove();
    };
  }, [
    profile?.deliveryNotificationsEnabled,
    profile?.nearbyQuestAlertsEnabled,
    session,
    updatePresence,
  ]);

  return null;
}
