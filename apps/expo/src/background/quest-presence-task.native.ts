import { AppState, Platform } from "react-native";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";

import { apiClient } from "~/utils/api-client";
import { supabase } from "~/utils/auth";
import { checkNearbyQuestAlerts } from "./quest-alerts.native";
import { questLocationConsentKey } from "./quest-location-consent";

const TASK = "CAMPDELIVER_QUEST_PRESENCE_V1";
const CONFIG_KEY = "campdeliver.quest-presence.v1";

// Expo persists task registration across process restarts, even when the
// Android service needs restoring. Only reapply once per running process.
let runningVersion: string | undefined;
const EXPLAINED = "campdeliver.quest-presence.explained.v1";
interface Configuration {
  userId: string;
  version: string;
}
let queue: Promise<unknown> = Promise.resolve();
function serialize<T>(operation: () => Promise<T>) {
  const result = queue.then(operation);
  queue = result.catch(() => undefined);
  return result;
}
async function configuration(): Promise<Configuration | null> {
  const raw = await SecureStore.getItemAsync(CONFIG_KEY);
  return raw ? (JSON.parse(raw) as Configuration) : null;
}
async function stop() {
  runningVersion = undefined;
  await SecureStore.deleteItemAsync(CONFIG_KEY);
  if (await TaskManager.isTaskRegisteredAsync(TASK)) {
    await Location.stopLocationUpdatesAsync(TASK);
  }
}

export function hasQuestLocationConsent(userId: string) {
  return SecureStore.getItemAsync(questLocationConsentKey(userId)).then(
    (value) => value === "enabled",
  );
}

export function setQuestLocationConsent(userId: string, enabled: boolean) {
  return serialize(async () => {
    await SecureStore.setItemAsync(
      questLocationConsentKey(userId),
      enabled ? "enabled" : "disabled",
    );
    if (!enabled) await stop();
  });
}

/** Only a visible, explicitly opted-in app may start the Android service. */
export function syncQuestPresence(userId: string, enabled: boolean) {
  return serialize(async () => {
    if (Platform.OS !== "android") return false;
    if (!enabled || !(await hasQuestLocationConsent(userId))) {
      await stop();
      return false;
    }
    const [location, background, notifications] = await Promise.all([
      Location.getForegroundPermissionsAsync(),
      Location.getBackgroundPermissionsAsync(),
      Notifications.getPermissionsAsync(),
    ]);
    if (
      location.status !== Location.PermissionStatus.GRANTED ||
      background.status !== Location.PermissionStatus.GRANTED ||
      notifications.status !== Notifications.PermissionStatus.GRANTED
    ) {
      await stop();
      return false;
    }
    const current = await configuration();
    const started = await Location.hasStartedLocationUpdatesAsync(TASK);
    const sameRegistration = started && current?.userId === userId;
    if (AppState.currentState !== "active") return sameRegistration;
    if (sameRegistration && runningVersion === current.version) return true;
    const version = sameRegistration
      ? current.version
      : `${Date.now()}-${Math.random()}`;
    if (!sameRegistration) {
      await stop();
      await SecureStore.setItemAsync(
        CONFIG_KEY,
        JSON.stringify({
          userId,
          version,
        } satisfies Configuration),
      );
    }
    try {
      const explained = await SecureStore.getItemAsync(EXPLAINED);
      await Location.startLocationUpdatesAsync(TASK, {
        accuracy: Location.Accuracy.High,
        mayShowUserSettingsDialog: false,
        timeInterval: 5000,
        distanceInterval: 0,
        deferredUpdatesInterval: 5000,
        foregroundService: {
          notificationTitle: explained
            ? "Nearby quests"
            : "Campus quest alerts are active",
          notificationBody: explained
            ? "Checking pickup areas using location"
            : "Location stays on while you are available. Turn Quest alerts off to stop.",
          notificationColor: "#2459B6",
          killServiceOnDestroy: false,
        },
      });
      runningVersion = version;
      if (!explained) await SecureStore.setItemAsync(EXPLAINED, "1");
      return true;
    } catch (error) {
      await stop();
      throw error;
    }
  });
}

/** Preserve monitoring when the same user closes/reopens the UI. */
export function reconcileQuestPresenceIdentity(userId: string | null) {
  return serialize(async () => {
    if (Platform.OS !== "android") return;
    const current = await configuration();
    if (current && current.userId !== userId) {
      await SecureStore.setItemAsync(
        questLocationConsentKey(current.userId),
        "disabled",
      );
      await stop();
    }
  });
}

let sending = false;
let lastStartedAt = -Infinity;
if (Platform.OS === "android" && !TaskManager.isTaskDefined(TASK)) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(
    TASK,
    async ({ data, error }) => {
      if (error || AppState.currentState === "active" || sending) return;
      const fix = data.locations.at(-1);
      if (
        !fix ||
        !Number.isFinite(fix.timestamp) ||
        Date.now() - fix.timestamp > 15_000 ||
        fix.timestamp > Date.now() + 1000
      )
        return;
      const { latitude, longitude, accuracy } = fix.coords;
      if (
        !Number.isFinite(latitude) ||
        Math.abs(latitude) > 90 ||
        !Number.isFinite(longitude) ||
        Math.abs(longitude) > 180 ||
        accuracy === null ||
        !Number.isFinite(accuracy) ||
        accuracy < 0 ||
        accuracy > 50
      )
        return;
      // Native location events drive retries. JS timers can pause with the UI.
      const now = performance.now();
      if (now - lastStartedAt < 10_000) return;
      sending = true;
      lastStartedAt = now;
      try {
        const config = await configuration();
        if (!config) return;
        if (!(await hasQuestLocationConsent(config.userId))) return;
        const { data: auth, error: authError } =
          await supabase.auth.getSession();
        if (authError || auth.session?.user.id !== config.userId) {
          await reconcileQuestPresenceIdentity(
            authError ? null : (auth.session?.user.id ?? null),
          );
          return;
        }
        const coords = { latitude, longitude };
        const result =
          await apiClient.auth.updateDeliveryPresence.mutate(coords);
        if (!result.accepted || !result.backgroundMonitoringEnabled) {
          await serialize(async () => {
            if ((await configuration())?.version === config.version)
              await stop();
          });
          return;
        }
        if ((await configuration())?.version !== config.version) return;
        await checkNearbyQuestAlerts(coords, { userId: config.userId });
      } catch (taskError) {
        console.warn("Could not refresh closed-app quest alerts:", taskError);
      } finally {
        sending = false;
      }
    },
  );
}
