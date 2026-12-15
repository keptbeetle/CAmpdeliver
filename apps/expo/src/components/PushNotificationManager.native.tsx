import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";

import { authStorage } from "~/platform/auth-storage";
import {
  ensureAndroidNotificationChannel,
  getAuthorizedExpoPushToken,
} from "~/platform/push-registration";
import { useAuthSession } from "~/providers/AuthSessionProvider";
import { queryClient, trpc } from "~/utils/api";
import {
  deviceAlert,
  deviceAlertsKey,
  readDeviceAlerts,
} from "~/utils/device-alerts";

Notifications.setNotificationHandler({
  // eslint-disable-next-line @typescript-eslint/require-await
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

interface NotificationData {
  orderId?: string;
  type?: string;
  url?: string;
}

function notificationData(
  notification: Notifications.Notification,
): NotificationData | undefined {
  return notification.request.content.data as NotificationData | undefined;
}

function notificationRoute(response: Notifications.NotificationResponse) {
  const data = notificationData(response.notification);

  if (data?.url?.startsWith("/")) return data.url;
  if (data?.orderId) return `/orders/${data.orderId}/status`;
  return null;
}

let saving = Promise.resolve();

function refreshNotificationData(
  notification: Notifications.Notification,
  userId: string,
) {
  const data = notificationData(notification);
  const event = deviceAlert(data?.type, data?.orderId, notification.date);
  if (event) {
    const key = deviceAlertsKey(userId);
    saving = saving
      .then(async () => {
        const saved = readDeviceAlerts(await authStorage.getItem(key));
        const next = [
          event,
          ...saved.filter(([type, id]) => event[0] !== type || event[1] !== id),
        ].slice(0, 20);
        await authStorage.setItem(key, JSON.stringify(next));
        await queryClient.invalidateQueries({
          queryKey: ["inbox", "device", userId],
        });
      })
      .catch(() =>
        console.warn("Could not save the notification to the inbox."),
      );
  }
  if (data?.type === "NEW_QUEST") {
    void queryClient.invalidateQueries({
      queryKey: trpc.order.availableQuests.queryKey(),
    });
  }
  if (data?.orderId) {
    void queryClient.invalidateQueries({
      queryKey: trpc.order.myOrders.queryKey(),
    });
  }
}

export function PushNotificationManager() {
  const router = useRouter();
  const { isLoading, session } = useAuthSession();
  const { mutateAsync: updatePushToken } = useMutation(
    trpc.auth.updatePushToken.mutationOptions(),
  );
  const latestToken = useRef<string | null>(null);

  useEffect(() => {
    if (isLoading || !session) return;

    const navigate = (response: Notifications.NotificationResponse) => {
      refreshNotificationData(response.notification, session.user.id);
      const route = notificationRoute(response);
      if (route) router.push(route as never);
    };

    const receivedSubscription = Notifications.addNotificationReceivedListener(
      (notification) => refreshNotificationData(notification, session.user.id),
    );
    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener(navigate);
    let active = true;
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!active || !response) return;
      navigate(response);
      Notifications.clearLastNotificationResponse();
    });

    return () => {
      active = false;
      receivedSubscription.remove();
      responseSubscription.remove();
    };
  }, [isLoading, router, session]);

  useEffect(() => {
    if (isLoading || !session) {
      latestToken.current = null;
      return;
    }

    let cancelled = false;
    let registrationInFlight: Promise<void> | null = null;
    let permissionRetryTimer: ReturnType<typeof setTimeout> | null = null;

    const registerDevice = () => {
      if (registrationInFlight) return registrationInFlight;

      registrationInFlight = (async () => {
        try {
          await ensureAndroidNotificationChannel();
          const permissions = await Notifications.getPermissionsAsync();

          if (permissions.status !== Notifications.PermissionStatus.GRANTED) {
            // The authenticated tabs own the user-facing permission prompt. If
            // this is a first login/signup, quietly wait for that prompt instead
            // of interrupting OTP/profile creation from the root manager.
            if (
              permissions.status ===
                Notifications.PermissionStatus.UNDETERMINED &&
              !cancelled &&
              !permissionRetryTimer
            ) {
              permissionRetryTimer = setTimeout(() => {
                permissionRetryTimer = null;
                void registerDevice();
              }, 1000);
            }
            return;
          }

          const token = await getAuthorizedExpoPushToken();
          if (!token || cancelled) return;

          // Re-submit on every foreground transition. This repairs a missing
          // server-side token without requiring the user to sign in again.
          if (
            token !== latestToken.current ||
            AppState.currentState === "active"
          ) {
            await updatePushToken({ pushToken: token });
            latestToken.current = token;
          }
        } catch (error) {
          console.warn("Push token registration failed:", error);
        } finally {
          registrationInFlight = null;
        }
      })();

      return registrationInFlight;
    };

    void registerDevice();

    const appStateSubscription = AppState.addEventListener(
      "change",
      (state) => {
        if (state === "active") void registerDevice();
      },
    );
    const tokenSubscription = Notifications.addPushTokenListener(() => {
      latestToken.current = null;
      void registerDevice();
    });

    return () => {
      cancelled = true;
      if (permissionRetryTimer) clearTimeout(permissionRetryTimer);
      appStateSubscription.remove();
      tokenSubscription.remove();
    };
  }, [isLoading, session, updatePushToken]);

  return null;
}
