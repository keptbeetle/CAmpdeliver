import { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { usePathname, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { RouterOutputs } from "~/utils/api";
import { ActiveOrderBar } from "~/components/app/ActiveOrderBar";
import { BaoLauncher } from "~/components/app/BaoLauncher";
import { CampusSky } from "~/components/app/CampusSky";
import { DeliveryArt } from "~/components/app/DeliveryArt";
import { ShellHeader } from "~/components/app/ShellHeader";
import { SkeletonBlock, useSkeletonPulse } from "~/components/app/skeleton";
import { formatCurrency, layout, radius } from "~/components/app/theme";
import { Text } from "~/components/app/Typography";
import {
  AppButton,
  EmptyState,
  InlineNotice,
  MotionView,
} from "~/components/app/ui";
import { DeliveryAvailabilityCard } from "~/components/DeliveryAvailabilityCard";
import { locationService } from "~/platform/location";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { guideAfterOrder } from "~/utils/bao-tour";
import { showAppAlert } from "~/utils/dialog";
import { questRemaining } from "~/utils/quest-time";

type Quest = RouterOutputs["order"]["availableQuests"][number];

type LocationState =
  | { status: "loading" }
  | { status: "ready"; latitude: number; longitude: number }
  | { status: "error"; message: string };

export default function QuestsTab() {
  const { styles, colors } = useStyles();

  const visible = usePathname() === "/quests";
  const router = useRouter();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [acceptingOrderId, setAcceptingOrderId] = useState<string | null>(null);
  const [locationState, setLocationState] = useState<LocationState>({
    status: "loading",
  });

  const loadLocation = useCallback(async () => {
    setLocationState({ status: "loading" });
    try {
      const granted = await locationService.requestForegroundPermission();
      if (!granted) {
        setLocationState({
          status: "error",
          message:
            "Location access is needed to show quests within each canteen's delivery radius.",
        });
        return;
      }
      const current = await locationService.getCurrentPosition({
        highAccuracy: true,
      });
      setLocationState({ status: "ready", ...current });
    } catch (error) {
      console.warn("Could not read quest location:", error);
      setLocationState({
        status: "error",
        message:
          "Your current location could not be read. Check GPS and try again.",
      });
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    const timeout = setTimeout(() => void loadLocation(), 0);
    return () => clearTimeout(timeout);
  }, [loadLocation, visible]);

  useEffect(() => {
    if (!visible || locationState.status !== "ready") return;
    let cancelled = false;
    let subscription: { remove(): void } | null = null;

    void locationService
      .watchPosition(
        {
          highAccuracy: true,
          timeInterval: 3000,
          distanceInterval: 3,
        },
        (current) => {
          if (!cancelled) setLocationState({ status: "ready", ...current });
        },
      )
      .then((created) => {
        if (cancelled) created.remove();
        else subscription = created;
      })
      .catch((error: unknown) =>
        console.warn("Could not watch quest location:", error),
      );

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [locationState.status, visible]);

  const locationInput =
    locationState.status === "ready"
      ? {
          latitude: locationState.latitude,
          longitude: locationState.longitude,
        }
      : undefined;
  const profile = useQuery(trpc.auth.getMyProfile.queryOptions());
  const paymentConfig = useQuery(trpc.payment.config.queryOptions());

  const {
    data: results,
    dataUpdatedAt,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    ...trpc.order.availableQuests.queryOptions(locationInput ?? {}),
    enabled:
      visible &&
      locationState.status === "ready" &&
      paymentConfig.data?.databaseReady === true,
    refetchInterval:
      visible &&
      locationState.status === "ready" &&
      paymentConfig.data?.databaseReady === true
        ? 2500
        : false,
    refetchIntervalInBackground: false,
    refetchOnMount: "always",
    staleTime: 0,
  });

  const selection = profile.data?.deliveryCanteenIds;
  const quests =
    locationInput &&
    selection &&
    !isError &&
    !paymentConfig.isError &&
    !profile.isError
      ? results?.filter(
          (quest) => !selection.length || selection.includes(quest.canteenId),
        )
      : [];
  const acceptOrderMutation = useMutation(
    trpc.order.acceptOrder.mutationOptions(),
  );

  const acceptQuest = async (quest: Quest) => {
    if (acceptingOrderId) return;
    setAcceptingOrderId(quest.id);
    let submitted = false;
    try {
      if (locationState.status !== "ready") {
        throw new Error(
          "Current location is required before accepting a quest.",
        );
      }
      const current = await locationService.getCurrentPosition({
        highAccuracy: true,
        requireFreshFix: true,
      });
      if (current.accuracy == null || current.accuracy > 50)
        throw new Error("Enable precise location and try again.");
      const remaining = questRemaining(
        quest.expiresAtMs,
        quest.serverNowMs,
        dataUpdatedAt,
        Date.now(),
      );
      if (remaining?.seconds === 0)
        throw new Error("This pickup request has expired.");
      submitted = true;
      const updatedOrder = await acceptOrderMutation.mutateAsync({
        orderId: quest.id,
        latitude: current.latitude,
        longitude: current.longitude,
      });
      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: trpc.order.availableQuests.queryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.order.myOrders.queryKey(),
        }),
      ]);
      guideAfterOrder(updatedOrder.id, "deliverer");
      router.push(`/orders/${updatedOrder.id}/status` as never);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "This quest could not be accepted. It may have been claimed already.";
      const uncertain =
        !(
          error &&
          typeof error === "object" &&
          "data" in error &&
          error.data
        ) && submitted;
      alertMessage(
        "Could not accept quest",
        uncertain
          ? "Check My Orders before trying again. We couldn't confirm the server response."
          : message,
      );
      void queryClient.invalidateQueries({
        queryKey: trpc.order.myOrders.queryKey(),
      });
      await queryClient.invalidateQueries({
        queryKey: trpc.order.availableQuests.queryKey(),
      });
    } finally {
      setAcceptingOrderId(null);
    }
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadLocation();
      await Promise.all([
        refetch(),
        paymentConfig.refetch(),
        profile.refetch(),
        queryClient.invalidateQueries({
          queryKey: trpc.canteen.listActive.queryKey(),
        }),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [loadLocation, refetch, paymentConfig, profile, queryClient]);

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <ShellHeader title="Quests" subtitle="Delivery requests near you" />
      <View style={{ flex: 1 }}>
        <FlatList
          data={quests ?? []}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListHeaderComponent={
            <>
              <MotionView style={styles.hero}>
                <CampusSky />
                <View style={styles.heroCopy}>
                  <Text accessibilityRole="header" style={styles.heroTitle}>
                    Nearby quests
                  </Text>
                  <Text style={styles.heroSubtitle}>
                    Earn a delivery fee on your next canteen run.
                  </Text>
                </View>
                <DeliveryArt pose="ride" width={94} />
              </MotionView>

              <DeliveryAvailabilityCard />

              {paymentConfig.data?.databaseReady === false ? (
                <InlineNotice
                  icon="database"
                  tone="warning"
                  title="Payment upgrade pending"
                  copy="You are connected to CAmpDeliver, but quest acceptance is paused until the server database migration is applied."
                />
              ) : null}

              {locationState.status === "loading" ? (
                <InlineNotice
                  icon="crosshair"
                  title="Checking your pickup area"
                  copy="Reading your current location to find nearby canteen quests."
                />
              ) : locationState.status === "ready" ? (
                <InlineNotice
                  tone="success"
                  icon="map-pin"
                  title="Location ready"
                  copy="Quest availability refreshes automatically while this screen is open."
                />
              ) : null}

              {locationState.status === "ready" ? (
                <View style={styles.sectionHeader}>
                  <View>
                    <Text style={styles.sectionEyebrow}>AVAILABLE NOW</Text>
                    <Text style={styles.sectionTitle}>Pickup requests</Text>
                  </View>
                  {!isLoading && !isError ? (
                    <View style={styles.countPill}>
                      <Text style={styles.countText}>
                        {quests?.length ?? 0}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </>
          }
          ListEmptyComponent={
            paymentConfig.isError || profile.isError ? (
              <EmptyState
                icon="wifi-off"
                title="Couldn’t check pickup requests"
                copy="Check your connection and refresh to see live requests."
                actionLabel="Retry"
                onAction={() => void onRefresh()}
              />
            ) : paymentConfig.isLoading || profile.isLoading ? (
              <QuestSkeleton />
            ) : paymentConfig.data?.databaseReady === false ? (
              <EmptyState
                icon="database"
                title="Quest delivery is temporarily paused"
                copy="The app and backend are online. This build is waiting for the direct Pay on Delivery database migration before students can accept new quests."
              />
            ) : locationState.status === "loading" ? (
              <QuestSkeleton />
            ) : locationState.status === "error" ? (
              <EmptyState
                icon="map-pin"
                title="Location is unavailable"
                copy={locationState.message}
                actionLabel="Try location again"
                onAction={() => void loadLocation()}
              />
            ) : isLoading ? (
              <QuestSkeleton />
            ) : isError ? (
              <EmptyState
                icon="wifi-off"
                title="Quests could not be refreshed"
                copy="Check your connection and retry. Existing accepted orders remain in My Orders."
                actionLabel="Retry"
                onAction={() => void refetch()}
              />
            ) : (
              <EmptyState
                icon="navigation"
                title="No active quests nearby"
                copy="New orders will appear here when they are broadcast inside the canteen pickup radius."
              />
            )
          }
          renderItem={({ item, index }) => (
            <MotionView delay={Math.min(index * 45, 200)}>
              <QuestCard
                quest={item}
                receivedAt={dataUpdatedAt}
                visible={visible}
                accepting={acceptingOrderId === item.id}
                disabled={Boolean(
                  acceptingOrderId && acceptingOrderId !== item.id,
                )}
                onAccept={() => void acceptQuest(item)}
              />
            </MotionView>
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
        <BaoLauncher />
      </View>
      <ActiveOrderBar />
    </SafeAreaView>
  );
}

function QuestSkeleton() {
  const { styles } = useStyles();

  const pulse = useSkeletonPulse();
  return (
    <Animated.View
      accessibilityLabel="Loading delivery quests"
      accessibilityRole="progressbar"
      style={[styles.skeletonList, pulse]}
    >
      {[0, 1].map((value) => (
        <View key={value} style={styles.skeletonCard}>
          <View style={styles.skeletonTop}>
            <SkeletonBlock height={42} width={42} />
            <View style={styles.skeletonCopy}>
              <SkeletonBlock height={15} width="62%" />
              <SkeletonBlock height={11} width="82%" />
            </View>
          </View>
          <SkeletonBlock height={44} />
        </View>
      ))}
    </Animated.View>
  );
}

function QuestCard({
  quest,
  receivedAt,
  visible,
  accepting,
  disabled,
  onAccept,
}: {
  quest: Quest;
  receivedAt: number;
  visible: boolean;
  accepting: boolean;
  disabled: boolean;
  onAccept: () => void;
}) {
  const { styles, colors } = useStyles();

  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!visible) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [visible]);
  const remaining = questRemaining(
    quest.expiresAtMs,
    quest.serverNowMs,
    receivedAt,
    now,
  );
  const expired = remaining?.seconds === 0;
  const tint =
    remaining && remaining.seconds <= 60 ? colors.danger : colors.primary;
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.questIcon}>
          <Feather name="shopping-bag" size={18} color={colors.primary} />
        </View>
        <View style={styles.cardCopy}>
          <Text numberOfLines={1} style={styles.cardTitle}>
            {quest.canteenName}
          </Text>
          <Text numberOfLines={2} style={styles.cardSubtitle}>
            Drop-off · {quest.deliveryLocationName}
          </Text>
          {remaining && (
            <View style={styles.landmarkRow}>
              <Feather name="clock" size={14} color={tint} />
              <Text style={[styles.landmarkText, { color: tint }]}>
                {remaining.label}
              </Text>
            </View>
          )}
        </View>
        <View style={styles.earningBox}>
          <Text style={styles.earningLabel}>Earning</Text>
          <Text style={styles.earningValue}>
            +{formatCurrency(quest.deliveryFee)}
          </Text>
        </View>
      </View>

      <Text style={styles.dishes}>
        {(Array.isArray(quest.items) ? quest.items : [])
          .map((item) => `${item.quantity} × ${item.name}`)
          .join("  ·  ") || "Item details unavailable"}
      </Text>
      <View style={styles.valueRow}>
        <View>
          <Text style={styles.valueLabel}>Pay at canteen</Text>
          <Text style={styles.valueText}>
            {formatCurrency(quest.foodPrice)}
          </Text>
        </View>
        <View style={styles.valueDivider} />
        <View style={styles.valueCopy}>
          <Text style={styles.valueLabel}>Collect from buyer</Text>
          <Text style={styles.valueText}>
            {formatCurrency(quest.foodPrice + quest.deliveryFee)}
          </Text>
        </View>
      </View>

      <InlineNotice
        icon="info"
        title="Direct Pay on Delivery"
        copy="Pay the canteen with your own funds. Collect food price + delivery fee directly from the buyer after delivery OTP verification."
      />
      <View style={styles.acceptActions}>
        <AppButton
          label={
            accepting ? "Accepting…" : expired ? "Expired" : "Accept Quest"
          }
          icon="check"
          loading={accepting}
          disabled={disabled || expired}
          onPress={onAccept}
        />
      </View>
    </View>
  );
}

function alertMessage(title: string, message: string) {
  showAppAlert(title, message);
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    acceptActions: { gap: 9 },
    card: {
      backgroundColor: colors.panel,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.xl,
      paddingHorizontal: 14,
      gap: 13,
      marginBottom: 12,
      paddingVertical: 15,
    },
    cardCopy: {
      flex: 1,
    },
    cardSubtitle: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17,
      marginTop: 4,
    },
    cardTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: "900",
    },
    cardTop: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: 11,
    },
    countPill: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      height: 36,
      justifyContent: "center",
      minWidth: 36,
    },
    countText: {
      color: colors.primaryStrong,
      fontSize: 12,
      fontWeight: "900",
    },
    earningBox: {
      alignItems: "flex-end",
    },
    earningLabel: {
      color: colors.faint,
      fontSize: 9,
      fontWeight: "800",
      textTransform: "uppercase",
    },
    earningValue: {
      color: colors.success,
      fontSize: 15,
      fontWeight: "900",
      marginTop: 3,
    },
    hero: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      overflow: "hidden",
      borderRadius: radius.xl,
      flexDirection: "row",
      gap: 13,
      marginBottom: 14,
      padding: 16,
      paddingBottom: 16,
    },
    heroCopy: {
      flex: 1,
    },
    heroSubtitle: {
      color: colors.muted,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 4,
    },
    heroTitle: {
      color: colors.text,
      fontSize: 25,
      fontWeight: "900",
      marginTop: 2,
    },
    landmarkRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: 4,
      marginTop: 4,
    },
    dishes: {
      color: colors.text,
      fontSize: 14,
      fontWeight: "700",
      lineHeight: 21,
    },
    landmarkText: {
      flexShrink: 1,
      fontWeight: "800",
      fontVariant: ["tabular-nums"],
      fontSize: 12,
    },
    listContent: {
      alignSelf: "center",
      maxWidth: layout.detail,
      paddingBottom: 90,
      paddingHorizontal: layout.gutter,
      paddingTop: 16,
      width: "100%",
    },
    questIcon: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
      height: 42,
      justifyContent: "center",
      width: 42,
    },
    root: { flex: 1 },
    sectionEyebrow: {
      color: colors.primary,
      fontSize: 9,
      fontWeight: "900",
      letterSpacing: 0.8,
    },
    sectionHeader: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      paddingBottom: 12,
      paddingTop: 20,
    },
    sectionTitle: {
      color: colors.text,
      fontSize: 20,
      fontWeight: "900",
      marginTop: 2,
    },
    skeletonCard: {
      backgroundColor: colors.panel,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.xl,
      paddingHorizontal: 14,
      gap: 14,
      paddingVertical: 15,
    },
    skeletonCopy: {
      flex: 1,
      gap: 8,
    },
    skeletonList: {
      gap: 12,
      marginTop: 12,
    },
    skeletonTop: {
      alignItems: "center",
      flexDirection: "row",
      gap: 11,
    },
    valueCopy: {
      flex: 1,
    },
    valueDivider: {
      alignSelf: "stretch",
      backgroundColor: colors.border,
      width: 1,
    },
    valueLabel: {
      color: colors.faint,
      fontSize: 9,
      fontWeight: "800",
      textTransform: "uppercase",
    },
    valueRow: {
      backgroundColor: colors.bgElevated,
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 13,
      padding: 11,
    },
    valueText: {
      color: colors.text,
      fontSize: 11,
      fontWeight: "800",
      marginTop: 3,
    },
  }),
);
