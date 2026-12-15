import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  View,
} from "react-native";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ensureQuestNotificationTaskRegistered } from "~/background/quest-notification-task";
import {
  hasQuestLocationConsent,
  setQuestLocationConsent,
  syncQuestPresence,
} from "~/background/quest-presence-task";
import { radius } from "~/components/app/theme";
import { Text } from "~/components/app/Typography";
import { AppButton, InlineNotice, SectionCard } from "~/components/app/ui";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { confirmAppAction, showAppAlert } from "~/utils/dialog";

export function DeliveryAvailabilityCard() {
  const { styles, colors } = useStyles();

  const queryClient = useQueryClient();
  const { data: profile } = useQuery(trpc.auth.getMyProfile.queryOptions());
  const { data: canteens, isLoading: canteensLoading } = useQuery(
    trpc.canteen.listActive.queryOptions(),
  );
  const [userSelectedCanteenIds, setUserSelectedCanteenIds] = useState<
    string[] | null
  >(null);
  const [closedAppConsent, setClosedAppConsent] = useState(false);
  const [configuring, setConfiguring] = useState(false);
  useEffect(() => {
    let cancelled = false;
    if (profile?.id) {
      void hasQuestLocationConsent(profile.id).then((enabled) => {
        if (!cancelled) setClosedAppConsent(enabled);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [profile?.id]);

  const selectedCanteenIds =
    userSelectedCanteenIds ?? profile?.deliveryCanteenIds ?? [];
  const active = profile?.deliveryNotificationsEnabled ?? false;
  const backgroundAlertsCapable = profile?.nearbyQuestAlertsEnabled ?? false;

  const availabilityMutation = useMutation(
    trpc.auth.updateDeliveryAvailability.mutationOptions(),
  );

  const persist = async (
    enabled: boolean,
    canteenIds: string[],
    backgroundAlertsEnabled: boolean,
    explicitClosedAppConsent = false,
  ) => {
    try {
      if (!profile) return;
      // A local opt-out must take effect even when the server is unreachable.
      if (!enabled || canteenIds.length === 0) {
        await setQuestLocationConsent(profile.id, false);
        setClosedAppConsent(false);
      }
      await availabilityMutation.mutateAsync({
        enabled,
        canteenIds,
        nearbyQuestAlertsEnabled:
          enabled && canteenIds.length > 0 && backgroundAlertsEnabled,
      });
      setUserSelectedCanteenIds(canteenIds);
      if (explicitClosedAppConsent && Platform.OS === "android") {
        await setQuestLocationConsent(profile.id, true);
        setClosedAppConsent(true);
      }
      await syncQuestPresence(
        profile.id,
        enabled && backgroundAlertsEnabled && canteenIds.length > 0,
      );
      await queryClient.invalidateQueries({
        queryKey: trpc.auth.getMyProfile.queryKey(),
      });
    } catch (error) {
      showAppAlert(
        "Availability not updated",
        error instanceof Error ? error.message : "Please try again.",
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

    let backgroundAlertsEnabled = false;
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
      backgroundAlertsEnabled = true;
    }

    await persist(enabled, canteenIds, backgroundAlertsEnabled, enabled);
  };

  const configureAvailability = async (enabled: boolean) => {
    if (configuring) return;
    setConfiguring(true);
    try {
      await setDeliveryAvailability(enabled);
    } catch (error) {
      showAppAlert(
        "Quest alerts could not be configured",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setConfiguring(false);
    }
  };

  const toggleCanteen = (canteenId: string) => {
    const next = selectedCanteenIds.includes(canteenId)
      ? selectedCanteenIds.filter((id) => id !== canteenId)
      : [...selectedCanteenIds, canteenId];

    // An empty list is semantically unavailable.
    if (next.length === 0) {
      void persist(false, next, false);
      return;
    }

    void persist(active, next, active && backgroundAlertsCapable);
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
            Choose which canteens may notify you while you are nearby.
          </Text>
        </View>
        {isSaving ? (
          <ActivityIndicator color={colors.primary} size="small" />
        ) : null}
      </View>

      <View style={styles.row}>
        <View style={styles.rowCopy}>
          <Text style={styles.rowTitle}>Notify me about nearby quests</Text>
          <Text style={styles.rowDescription}>
            {Platform.OS === "android"
              ? "Enabling keeps location active while available, including with the app closed. Android shows an ongoing notification. Turn this off to stop; this uses more battery."
              : "Get alerts when a selected canteen broadcasts nearby or you enter its pickup area while a quest is available."}
          </Text>
        </View>
        <Switch
          accessibilityLabel="Notify me about nearby delivery quests"
          disabled={isSaving || canteensLoading}
          onValueChange={(enabled) => void configureAvailability(enabled)}
          thumbColor={colors.white}
          trackColor={{ false: colors.borderStrong, true: colors.primary }}
          value={active}
        />
      </View>

      {active ? (
        <>
          <View style={styles.selectionHeader}>
            <Text style={styles.selectionLabel}>Canteens to watch</Text>
            <Text style={styles.selectionCount}>
              {selectedCanteenIds.length} selected
            </Text>
          </View>
          <View style={styles.canteens}>
            {(canteens ?? []).map((canteen) => {
              const selected = selectedCanteenIds.includes(canteen.id);
              return (
                <Pressable
                  key={canteen.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  disabled={isSaving}
                  onPress={() => toggleCanteen(canteen.id)}
                  style={({ pressed }) => [
                    styles.canteenChip,
                    selected && styles.canteenChipSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <Feather
                    color={selected ? colors.primary : colors.faint}
                    name={selected ? "check-circle" : "circle"}
                    size={15}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.canteenName,
                      selected && styles.canteenNameSelected,
                    ]}
                  >
                    {canteen.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <InlineNotice
            tone="success"
            icon="crosshair"
            title={
              closedAppConsent
                ? "Closed-app alerts enabled"
                : "Nearby alerts enabled"
            }
            copy={
              closedAppConsent
                ? "Location stays active while you are available, with an ongoing Android notification. Alerts appear only inside a selected canteen's pickup radius. Turning Quest alerts off or signing out stops monitoring."
                : "Background alerts currently use best-effort location checks. Android may delay them when the app is closed. Ongoing location can improve delivery, with a visible notification and more battery use."
            }
          />
          {Platform.OS === "android" && !closedAppConsent ? (
            <AppButton
              label="Enable alerts with app closed"
              disabled={isSaving}
              onPress={() => void configureAvailability(true)}
            />
          ) : null}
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
    canteenChip: {
      alignItems: "center",
      backgroundColor: colors.bgElevated,
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: 7,
      paddingHorizontal: 11,
      paddingVertical: 9,
    },
    canteenChipSelected: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.border,
    },
    canteenName: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: "700",
      maxWidth: 150,
    },
    canteenNameSelected: {
      color: colors.primaryStrong,
    },
    canteens: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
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
    pressed: {
      opacity: 0.74,
      transform: [{ scale: 0.99 }],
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
      fontSize: 11,
      lineHeight: 16,
    },
    rowTitle: {
      color: colors.text,
      fontSize: 13,
      fontWeight: "800",
    },
    selectionCount: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: "800",
    },
    selectionHeader: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
    },
    selectionLabel: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.5,
      textTransform: "uppercase",
    },
    title: {
      color: colors.text,
      fontSize: 15,
      fontWeight: "900",
    },
  }),
);
