import { useEffect } from "react";
import { Linking } from "react-native";
import * as Notifications from "expo-notifications";
import { useMutation } from "@tanstack/react-query";

import {
  ensureAndroidNotificationChannel,
  getAuthorizedExpoPushToken,
} from "~/platform/push-registration";
import { useAuthSession } from "~/providers/AuthSessionProvider";
import { trpc } from "~/utils/api";
import { confirmAppAction } from "~/utils/dialog";

const prompted = new Set<string>();
export function PermissionOnboardingManager() {
  const { session } = useAuthSession();

  const { mutateAsync: updatePushToken } = useMutation(
    trpc.auth.updatePushToken.mutationOptions(),
  );
  useEffect(() => {
    const userId = session?.user.id ?? null;
    if (!userId || prompted.has(userId)) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      prompted.add(userId);
      void (async () => {
        // Location is optional at signup. Only ask again during a location-dependent action.
        await ensureAndroidNotificationChannel();
        const notificationState = await Notifications.getPermissionsAsync();
        const notificationPermission =
          notificationState.status === Notifications.PermissionStatus.GRANTED
            ? notificationState
            : await Notifications.requestPermissionsAsync();
        if (cancelled) return;

        if (
          notificationPermission.status ===
          Notifications.PermissionStatus.GRANTED
        ) {
          try {
            const token = await getAuthorizedExpoPushToken();
            if (token) {
              await updatePushToken({ pushToken: token });
            }
          } catch (error) {
            console.warn(
              "Could not finish first-run push registration:",
              error,
            );
          }
          return;
        }

        confirmAppAction({
          title: "Enable notifications",
          message:
            "Turn on notifications in Android settings for order updates and nearby quest alerts.",
          cancelLabel: "Not now",
          confirmLabel: "Open settings",
          onConfirm: () => {
            if (!cancelled) void Linking.openSettings();
          },
        });
      })().catch((error: unknown) => {
        console.warn("Permission onboarding failed:", error);
      });
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [session, updatePushToken]);

  return null;
}
