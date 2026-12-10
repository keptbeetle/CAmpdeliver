import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";

import type { AppCoordinates } from "~/platform/location.types";
import { ensureAndroidNotificationChannel } from "~/platform/push-registration";
import { apiClient } from "~/utils/api-client";
import { supabase } from "~/utils/auth";
import { createQuestAlertDelivery } from "./quest-alert-delivery";
import { questLocationConsentKey } from "./quest-location-consent";

const ledgerKey = (userId: string) => `campdeliver.quest-alerts.v2.${userId}`;

const deliver = createQuestAlertDelivery({
  now: Date.now,
  read: (userId) => SecureStore.getItemAsync(ledgerKey(userId)),
  write: (userId, ledger) =>
    SecureStore.setItemAsync(ledgerKey(userId), ledger),
  async schedule(userId, alert) {
    await ensureAndroidNotificationChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: `quest-${userId}-${alert.orderId}`,
      content: {
        title: "New delivery quest",
        body: `Pickup at ${alert.canteenName}. Earn ₹${(alert.deliveryFeePaise / 100).toFixed(2)}.`,
        data: {
          orderId: alert.orderId,
          canteenId: alert.canteenId,
          type: "NEW_QUEST",
          url: "/quests",
        },
        sound: "default",
      },
      trigger: { channelId: "default" },
    });
  },
});

export async function checkNearbyQuestAlerts(
  coordinates: AppCoordinates,
  options: { userId?: string; canteenId?: string; orderId?: string } = {},
) {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const userId = data.session?.user.id;
  if (!userId || (options.userId && userId !== options.userId)) return 0;
  const optedOut = async () =>
    (await SecureStore.getItemAsync(questLocationConsentKey(userId))) ===
    "disabled";
  if (await optedOut()) return 0;
  const permission = await Notifications.getPermissionsAsync();
  if (permission.status !== Notifications.PermissionStatus.GRANTED) return 0;

  const candidates = await apiClient.order.nearbyQuestAlerts.query({
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
    canteenId: options.canteenId,
  });
  let notified = 0;
  for (const candidate of candidates) {
    if (options.orderId && candidate.orderId !== options.orderId) continue;
    // A sign-out or account switch can happen while the request is in flight.
    const current = await supabase.auth.getSession();
    if (current.data.session?.user.id !== userId || (await optedOut())) break;
    if (await deliver(userId, candidate)) notified++;
  }
  return notified;
}
