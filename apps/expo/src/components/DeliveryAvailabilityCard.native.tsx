import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  StyleSheet,
  Switch,
  View,
} from "react-native";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { syncQuestGeofences } from "~/background/quest-geofence-task.native";
import { ensureQuestNotificationTaskRegistered } from "~/background/quest-notification-task";
import {
  hasQuestLocationConsent,
  setQuestLocationConsent,
  syncQuestPresence,
} from "~/background/quest-presence-task";
import { radius } from "~/components/app/theme";
import { Text } from "~/components/app/Typography";
import { InlineNotice, SectionCard } from "~/components/app/ui";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { confirmAppAction, showAppAlert } from "~/utils/dialog";
import { CanteenWatches } from "./CanteenWatches";

export function DeliveryAvailabilityCard() {
  const { styles, colors } = useStyles();

  const queryClient = useQueryClient();
  const { data: profile } = useQuery(trpc.auth.getMyProfile.queryOptions());
  const { data: canteens, isLoading: canteensLoading } = useQuery(
    trpc.canteen.listActive.queryOptions(),
  );
  const [ready, setReady] = useState<boolean | null>(null);
  const [configuring, setConfiguring] = useState(false);
  const lock = useRef(false);
  const userId = profile?.id;
  const active = Boolean(profile?.deliveryNotificationsEnabled);
  const selectedCanteenIds = (profile?.deliveryCanteenIds ?? []).filter((id) =>
    canteens?.some((c) => c.id === id),
  );
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const inspect = async () => {
      const [consent, notifications, location, background, services] =
        await Promise.all([
          hasQuestLocationConsent(userId),
          Notifications.getPermissionsAsync(),
          Location.getForegroundPermissionsAsync(),
          Location.getBackgroundPermissionsAsync(),
          Location.hasServicesEnabledAsync(),
        ]);
      if (!cancelled)
        setReady(
          Boolean(
            (Platform.OS !== "android" || consent) &&
              notifications.granted &&
              location.granted &&
              background.granted &&
              services &&
              location.android?.accuracy !== "coarse",
          ),
        );
    };
    function check() {
      void inspect().catch(() => {
        if (!cancelled) setReady(false);
      });
    }
    check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [userId, active]);

  const availabilityMutation = useMutation(
    trpc.auth.updateDeliveryAvailability.mutationOptions(),
  );

  const persist = async (enabled: boolean, canteenIds: string[]) => {
    if (!profile) return;
    if (!enabled && active) {
      await setQuestLocationConsent(profile.id, false);
      await syncQuestGeofences(null);
      setReady(false);
    }
    await availabilityMutation.mutateAsync({
      enabled,
      canteenIds,
      nearbyQuestAlertsEnabled: enabled,
    });
    const key = trpc.auth.getMyProfile.queryKey();
    await queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData(key, {
      ...profile,
      deliveryCanteenIds: canteenIds,
      deliveryNotificationsEnabled: enabled,
      nearbyQuestAlertsEnabled: enabled,
    });
    void queryClient.invalidateQueries({
      queryKey: trpc.order.availableQuests.queryKey(),
    });
    if (enabled && Platform.OS === "android") {
      await setQuestLocationConsent(profile.id, true);
      const started = await syncQuestPresence(profile.id, true);
      setReady(started);
      if (!started)
        throw new Error(
          "Location monitoring is paused. Check permissions, then turn alerts off and back on.",
        );
    }
  };

  const setDeliveryAvailability = async (enabled: boolean) => {
    const fallbackIds = (canteens ?? []).map((canteen) => canteen.id);
    const canteenIds =
      enabled && selectedCanteenIds.length === 0
        ? fallbackIds
        : selectedCanteenIds;

    if (enabled && canteenIds.length === 0) {
      showAppAlert(
        "No active canteens",
        "Availability can be enabled when at least one canteen is active.",
      );
      return;
    }

    if (enabled) {
      const existingPermission = await Notifications.getPermissionsAsync();
      const notificationPermission =
        existingPermission.status ===
        Notifications.PermissionStatus.UNDETERMINED
          ? await Notifications.requestPermissionsAsync()
          : existingPermission;

      if (
        notificationPermission.status !== Notifications.PermissionStatus.GRANTED
      ) {
        showAppAlert(
          "Notifications are required",
          "Enable notifications in system settings before marking yourself available for delivery quests.",
        );
        return;
      }

      const currentLocationPermission =
        await Location.getForegroundPermissionsAsync();
      const locationPermission =
        currentLocationPermission.status === Location.PermissionStatus.GRANTED
          ? currentLocationPermission
          : await Location.requestForegroundPermissionsAsync();
      if (locationPermission.status !== Location.PermissionStatus.GRANTED) {
        showAppAlert(
          "Location is required",
          "Allow location while using CAmpDeliver so the server can verify that you are actually inside a selected canteen's pickup radius.",
        );
        return;
      }

      if (
        locationPermission.android?.accuracy === "coarse" ||
        !(await Location.hasServicesEnabledAsync())
      ) {
        confirmAppAction({
          title: "Precise location needed",
          message:
            "Turn on location services and allow precise location to check your pickup area.",
          cancelLabel: "Not now",
          confirmLabel: "Settings",
          onConfirm: () => void Linking.openSettings(),
        });
        return;
      }
      const currentBackgroundPermission =
        await Location.getBackgroundPermissionsAsync();
      const backgroundPermission =
        currentBackgroundPermission.status === Location.PermissionStatus.GRANTED
          ? currentBackgroundPermission
          : await Location.requestBackgroundPermissionsAsync();
      if (backgroundPermission.status !== Location.PermissionStatus.GRANTED) {
        confirmAppAction({
          title: "Background location is required for quest alerts",
          message:
            'Set Location to "Allow all the time" for nearby quest alerts. On Android, enabling alerts keeps location active while you are available and shows an ongoing notification. Turn Quest alerts off to stop.',
          cancelLabel: "Not now",
          confirmLabel: "Open settings",
          onConfirm: () => void Linking.openSettings(),
        });
        return;
      }

      try {
        await ensureQuestNotificationTaskRegistered();
      } catch (error) {
        console.warn("Background quest task registration failed:", error);
        showAppAlert(
          "Background alerts could not be enabled",
          "CAmpDeliver could not finish Android background notification setup. Please try again.",
        );
        return;
      }
    }

    await persist(
      enabled,
      enabled ? canteenIds : (profile?.deliveryCanteenIds ?? []),
    );
  };

  const configureAvailability = async (enabled: boolean, ids?: string[]) => {
    if (lock.current) return;
    lock.current = true;
    setConfiguring(true);
    try {
      if (ids) await persist(enabled, ids);
      else await setDeliveryAvailability(enabled);
    } catch (error) {
      showAppAlert(
        "Quest alerts could not be configured",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      lock.current = false;
      setConfiguring(false);
      void queryClient.invalidateQueries({
        queryKey: trpc.auth.getMyProfile.queryKey(),
      });
    }
  };

  const toggleCanteen = (canteenId: string) => {
    const next = selectedCanteenIds.includes(canteenId)
      ? selectedCanteenIds.filter((id) => id !== canteenId)
      : [...selectedCanteenIds, canteenId];

    if (!next.length) {
      showAppAlert(
        "Choose at least one canteen",
        "Select another canteen first, or switch off nearby alerts.",
      );
      return;
    }
    void configureAvailability(active, next);
  };

  const isSaving = configuring || availabilityMutation.isPending;

  return (
    <SectionCard style={styles.card}>
      <View style={styles.heading}>
        <View style={styles.icon}>
          <Feather name="bell" size={18} color={colors.primary} />
        </View>
        <View style={styles.headingCopy}>
          <Text style={styles.title}>Quest alerts</Text>
          <Text style={styles.copy}>
            {selectedCanteenIds.length
              ? "Your pickup list follows your canteen choices."
              : "Watch nearby canteens for new pickups."}
          </Text>
        </View>
        {isSaving ? (
          <ActivityIndicator color={colors.primary} size="small" />
        ) : null}
      </View>

      <View style={styles.row}>
        <View style={styles.rowCopy}>
          <Text style={styles.rowTitle}>Nearby requests</Text>
          <Text style={styles.rowDescription}>
            {Platform.OS === "android"
              ? "Get alerts even with the app closed. This keeps location on, uses extra battery and shows an Android status notification."
              : "Get alerts when a selected canteen broadcasts nearby or you enter its pickup area while a quest is available."}
          </Text>
        </View>
        <Switch
          accessibilityLabel="Notify me about nearby delivery quests"
          disabled={isSaving || !profile || (!active && canteensLoading)}
          onValueChange={(enabled) => void configureAvailability(enabled)}
          hitSlop={10}
          thumbColor={colors.white}
          trackColor={{ false: colors.borderStrong, true: colors.primary }}
          value={active}
        />
      </View>

      {active && (ready === false || !profile?.nearbyQuestAlertsEnabled) ? (
        <InlineNotice
          tone="warning"
          icon="alert-circle"
          title="Background alerts need setup"
          copy="Check location and notification permissions, then switch alerts off and back on."
        />
      ) : null}
      {active || selectedCanteenIds.length > 0 ? (
        <>
          <CanteenWatches
            canteens={canteens ?? []}
            selectedCanteenIds={selectedCanteenIds}
            toggleCanteen={toggleCanteen}
            disabled={
              isSaving ||
              (active && (!ready || !profile?.nearbyQuestAlertsEnabled))
            }
          />
          {!canteensLoading && !canteens?.length && (
            <InlineNotice
              tone="warning"
              title="No canteens available"
              copy="Pull down to refresh the list."
            />
          )}
        </>
      ) : (
        <InlineNotice
          icon="moon"
          title="Quest alerts are off"
          copy="You can still open Quests and accept a request when your current location is inside its canteen pickup radius."
        />
      )}
    </SectionCard>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    card: {
      gap: 15,
      marginBottom: 16,
    },
    copy: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17,
    },
    heading: {
      alignItems: "center",
      flexDirection: "row",
      gap: 10,
    },
    headingCopy: {
      flex: 1,
      gap: 2,
    },
    icon: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
      height: 40,
      justifyContent: "center",
      width: 40,
    },
    row: {
      alignItems: "center",
      flexDirection: "row",
      gap: 12,
    },
    rowCopy: {
      flex: 1,
      gap: 3,
    },
    rowDescription: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17,
    },
    rowTitle: {
      color: colors.text,
      fontSize: 13,
      fontWeight: "800",
    },
    title: {
      color: colors.text,
      fontSize: 15,
      fontWeight: "900",
    },
  }),
);
