import { Platform } from "react-native";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";

import { supabase } from "~/utils/auth";
import { checkNearbyQuestAlerts } from "./quest-alerts.native";
import { questLocationConsentKey } from "./quest-location-consent";
import { getQuestLocation } from "./quest-location.native";

const QUEST_NOTIFICATION_TASK = "CAMPDELIVER_QUEST_NOTIFICATION_TASK_V1";
interface QuestCandidate {
  type: "NEW_QUEST_CANDIDATE";
  orderId: string;
  canteenId: string;
  canteenName: string;
  canteenLatitude: number;
  canteenLongitude: number;
  pickupRadiusMetres: number;
  deliveryFeePaise: number;
  expiresAtMs: number;
  url: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || value.trim() === "") return null;

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseCandidate(
  payload: Notifications.NotificationTaskPayload,
): QuestCandidate | null {
  if ("actionIdentifier" in payload) return null;

  const dataString = payload.data.dataString;
  if (typeof dataString !== "string") return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(dataString);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.type !== "NEW_QUEST_CANDIDATE") return null;

  const canteenLatitude = finiteNumber(parsed.canteenLatitude);
  const canteenLongitude = finiteNumber(parsed.canteenLongitude);
  const pickupRadiusMetres = finiteNumber(parsed.pickupRadiusMetres);
  const deliveryFeePaise = finiteNumber(parsed.deliveryFeePaise);
  const expiresAtMs = finiteNumber(parsed.expiresAtMs);
  if (
    typeof parsed.orderId !== "string" ||
    typeof parsed.canteenId !== "string" ||
    typeof parsed.canteenName !== "string" ||
    typeof parsed.url !== "string" ||
    canteenLatitude === null ||
    canteenLongitude === null ||
    pickupRadiusMetres === null ||
    deliveryFeePaise === null ||
    expiresAtMs === null
  ) {
    return null;
  }

  return {
    type: "NEW_QUEST_CANDIDATE",
    orderId: parsed.orderId,
    canteenId: parsed.canteenId,
    canteenName: parsed.canteenName,
    canteenLatitude,
    canteenLongitude,
    pickupRadiusMetres,
    deliveryFeePaise,
    expiresAtMs,
    url: parsed.url,
  };
}

if (
  Platform.OS === "android" &&
  !TaskManager.isTaskDefined(QUEST_NOTIFICATION_TASK)
) {
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(
    QUEST_NOTIFICATION_TASK,
    async ({ data, error }) => {
      if (error || Platform.OS !== "android") return;

      const candidate = parseCandidate(data);
      if (!candidate || Date.now() >= candidate.expiresAtMs) return;

      const notificationPermission = await Notifications.getPermissionsAsync();
      if (
        notificationPermission.status !== Notifications.PermissionStatus.GRANTED
      ) {
        return;
      }
      const backgroundLocation = await Location.getBackgroundPermissionsAsync();
      if (backgroundLocation.status !== Location.PermissionStatus.GRANTED)
        return;

      try {
        const { data: auth, error: authError } =
          await supabase.auth.getSession();
        const userId = auth.session?.user.id;
        if (
          authError ||
          !userId ||
          (await SecureStore.getItemAsync(questLocationConsentKey(userId))) ===
            "disabled"
        )
          return;
        const location = await getQuestLocation();
        await checkNearbyQuestAlerts(location.coords, {
          userId,
          canteenId: candidate.canteenId,
          orderId: candidate.orderId,
        });
      } catch (taskError) {
        console.warn("Background quest alert check failed:", taskError);
      }
    },
  );
}

export async function ensureQuestNotificationTaskRegistered() {
  if (Platform.OS !== "android") return;
  await Notifications.registerTaskAsync(QUEST_NOTIFICATION_TASK);
}

if (Platform.OS === "android") {
  void ensureQuestNotificationTaskRegistered().catch((error: unknown) =>
    console.warn(
      "Could not register background quest notification task:",
      error,
    ),
  );
}
