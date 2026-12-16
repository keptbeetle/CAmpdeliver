import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import * as Notifications from "expo-notifications";
import { useNavigationContainerRef, usePathname, useRouter } from "expo-router";
import { useMutation, useQuery } from "@tanstack/react-query";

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
import { notificationRoute, validId } from "~/utils/notification-route";

Notifications.setNotificationHandler({
  handleNotification: () => {
    // Keep the receive listener (inbox and live queries) active without interrupting the open app.
    const show = AppState.currentState === "background";
    return Promise.resolve({
      shouldShowAlert: show,
      shouldPlaySound: show,
      shouldSetBadge: false,
      shouldShowBanner: show,
      shouldShowList: show,
    });
  },
});

function notificationData(
  notification: Notifications.Notification,
): Record<string, unknown> {
  const payload: unknown = notification.request.content.data;
  return payload && typeof payload === "object"
    ? (payload as Record<string, unknown>)
    : {};
}

let lastHandled = "";
let saving = Promise.resolve();

function refreshNotificationData(
  notification: Notifications.Notification,
  userId: string,
) {
  const data = notificationData(notification);
  if (data.recipientId && data.recipientId !== userId) return;
  const home = notificationRoute(data, false) === "/";
  const event = deviceAlert(
    home && data.type !== "CANTEEN_UNAVAILABLE"
      ? "CANTEEN_AVAILABLE"
      : data.type,
    home ? data.canteenId : data.orderId,
    notification.date,
  );
  if (home)
    void queryClient.invalidateQueries({ queryKey: trpc.canteen.pathKey() });
  if (data.type === "SUPPORT_REPLY" || data.type === "ADMIN_SUPPORT") {
    void queryClient.invalidateQueries({ queryKey: trpc.support.pathKey() });
  }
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
  if (notificationRoute(data, false) === "/quests") {
    void queryClient.invalidateQueries({
      queryKey: trpc.order.availableQuests.queryKey(),
    });
  }
  if (validId(data.orderId)) {
    void queryClient.invalidateQueries({
      queryKey: trpc.chat.getMessages.queryKey({ orderId: data.orderId }),
    });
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
  const path = usePathname();
  const navigation = useNavigationContainerRef();
  const profile = useQuery({
    ...trpc.auth.getMyProfile.queryOptions(),
    enabled: Boolean(session) && !isLoading,
  });
  const latestToken = useRef<string | null>(null);

  useEffect(() => {
    if (isLoading || !session) return;

    let active = true;
    const navigate = (response: Notifications.NotificationResponse) => {
      // Expo retains the last tap while the protected stack / login restores.
      if (
        !active ||
        !navigation.isReady() ||
        path === "/auth" ||
        profile.isPending
      )
        return;
      const notification = response.notification;
      const key = [
        notification.request.identifier,
        notification.date,
        response.actionIdentifier,
      ].join(":");
      if (lastHandled === key) return;
      lastHandled = key;
      Notifications.clearLastNotificationResponse();
      const data = notificationData(notification);
      if (data.recipientId && data.recipientId !== session.user.id) return;
      refreshNotificationData(notification, session.user.id);
      const route = notificationRoute(data, profile.data?.role === "ADMIN");
      if (path !== route) router.navigate(route as never);
    };

    const receivedSubscription = Notifications.addNotificationReceivedListener(
      (notification) => refreshNotificationData(notification, session.user.id),
    );
    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener(navigate);
    const checkTap = () => {
      void Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          if (response) navigate(response);
        })
        .catch(() => console.warn("Could not read the last notification tap."));
    };
    const unsubscribe = navigation.addListener("ready", checkTap);
    if (navigation.isReady()) checkTap();

    return () => {
      active = false;
      unsubscribe();
      receivedSubscription.remove();
      responseSubscription.remove();
    };
  }, [
    isLoading,
    router,
    session,
    navigation,
    path,
    profile.data?.role,
    profile.isPending,
  ]);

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
