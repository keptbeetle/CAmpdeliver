import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { RouterOutputs } from "~/utils/api";
import { BaoLauncher } from "~/components/app/BaoLauncher";
import { CampusSky } from "~/components/app/CampusSky";
import {
  BaoThumbnail,
  DeliveryArt,
  orderPose,
} from "~/components/app/DeliveryArt";
import { MotionPressable } from "~/components/app/MotionPressable";
import { ShellHeader } from "~/components/app/ShellHeader";
import { useSkeletonPulse } from "~/components/app/skeleton";
import {
  ACTIVE_ORDER_STATUSES,
  formatCurrency,
  isShortLandscape,
  layout,
  radius,
  shortId,
  statusLabels,
} from "~/components/app/theme";
import { Text } from "~/components/app/Typography";
import { EmptyState, InlineNotice, StatusBadge } from "~/components/app/ui";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";

type Order = RouterOutputs["order"]["myOrders"][number];

const filters = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "past", label: "Past" },
] as const;

type Filter = (typeof filters)[number]["id"];

function isActiveOrder(order: Order) {
  return ACTIVE_ORDER_STATUSES.includes(order.status);
}

export default function OrdersTab() {
  const { styles, colors } = useStyles();

  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const landscape = isShortLandscape(width, height);
  const queryClient = useQueryClient();
  const list = useRef<FlatList<Order>>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const { data: profile } = useQuery(trpc.auth.getMyProfile.queryOptions());
  const { data: paymentConfig } = useQuery(trpc.payment.config.queryOptions());
  const {
    data: orders,
    isPending,
    isFetching,
    isError,
    refetch,
  } = useQuery(trpc.order.myOrders.queryOptions());

  const allOrders = orders ?? [];
  const activeOrders = allOrders.filter(isActiveOrder);
  const pastCount = allOrders.length - activeOrders.length;
  const visibleOrders =
    filter === "all"
      ? allOrders
      : filter === "active"
        ? activeOrders
        : allOrders.filter((order) => !isActiveOrder(order));

  const reduceMotion = useReducedMotion();
  const reveal = useSharedValue(1);
  const resultMotion = useAnimatedStyle(() => {
    const progress = reveal.get();
    return {
      opacity: 0.64 + 0.36 * progress,
      transform: [{ translateY: 6 * (1 - progress) }],
    };
  });

  useEffect(() => {
    if (reduceMotion) return;
    reveal.set(0);
    reveal.set(
      withTiming(1, {
        duration: 210,
        easing: Easing.out(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      }),
    );
    return () => cancelAnimation(reveal);
  }, [filter, reduceMotion, reveal]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trpc.order.myOrders.queryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.payment.config.queryKey(),
        }),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);

  function chooseFilter(next: Filter) {
    if (next === filter) return;
    list.current?.scrollToOffset({ offset: 0, animated: false });
    setFilter(next);
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <ShellHeader title="Orders" subtitle="Current and past deliveries" />
      <View style={styles.controls}>
        {!landscape ? (
          <View style={styles.hero}>
            <CampusSky />
            <View style={styles.heroCopy}>
              <Text accessibilityRole="header" style={styles.heroTitle}>
                Your orders
              </Text>
              <Text
                style={styles.heroSubtitle}
                accessibilityLiveRegion="polite"
              >
                {orders
                  ? `${activeOrders.length} active · ${pastCount} past`
                  : "Food orders and deliveries"}
              </Text>
            </View>
            <DeliveryArt pose="pickup" width={92} />
          </View>
        ) : null}
        <OrderFilters
          selected={filter}
          counts={
            orders
              ? {
                  all: allOrders.length,
                  active: activeOrders.length,
                  past: pastCount,
                }
              : undefined
          }
          onChange={chooseFilter}
        />
      </View>
      <Animated.View
        testID="orders-filter-results"
        style={[styles.results, resultMotion]}
      >
        <FlatList
          ref={list}
          data={visibleOrders}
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
            paymentConfig?.databaseReady === false ? (
              <View style={styles.noticeWrap}>
                <InlineNotice
                  icon="alert-circle"
                  tone="warning"
                  title="New delivery actions are paused"
                  copy="You can still view your existing orders."
                />
              </View>
            ) : isError && allOrders.length > 0 ? (
              <View style={styles.noticeWrap}>
                <InlineNotice
                  tone="warning"
                  icon="wifi-off"
                  title="Order updates are delayed"
                  copy="You’re seeing the last loaded orders. Pull to refresh when your connection returns."
                />
              </View>
            ) : null
          }
          ListEmptyComponent={
            isPending || (isFetching && !allOrders.length) ? (
              <OrdersSkeleton />
            ) : isError && !allOrders.length ? (
              <EmptyState
                icon="wifi-off"
                title="Orders could not be loaded"
                copy="Check your connection and try again."
                actionLabel="Retry"
                onAction={() => void refetch()}
              />
            ) : filter === "active" ? (
              <EmptyState
                icon="check-circle"
                title="Nothing active right now"
                copy="New orders and accepted delivery quests appear here."
                actionLabel="Browse canteens"
                onAction={() => router.push("/")}
              />
            ) : filter === "past" ? (
              <EmptyState
                icon="clock"
                title="No past orders yet"
                copy="Completed and cancelled deliveries will appear here."
              />
            ) : (
              <EmptyState
                icon="package"
                title="No orders yet"
                copy="Your first order or accepted quest will appear here."
                actionLabel="Browse canteens"
                onAction={() => router.push("/")}
              />
            )
          }
          renderItem={({ item }) => (
            <OrderCard
              order={item}
              isBuyer={item.buyerId === profile?.id}
              onPress={() =>
                router.push({
                  pathname: "/orders/[id]/status",
                  params: { id: item.id },
                })
              }
            />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      </Animated.View>
      <BaoLauncher />
    </SafeAreaView>
  );
}

function OrderFilters({
  counts,
  selected,
  onChange,
}: {
  counts?: Record<Filter, number>;
  selected: Filter;
  onChange: (filter: Filter) => void;
}) {
  const { styles } = useStyles();

  const reduceMotion = useReducedMotion();
  const [tabWidth, setTabWidth] = useState(0);
  const index = filters.findIndex(({ id }) => id === selected);
  const position = useSharedValue(index);

  useEffect(() => {
    position.set(
      reduceMotion
        ? index
        : withTiming(index, {
            duration: 215,
            easing: Easing.out(Easing.cubic),
            reduceMotion: ReduceMotion.System,
          }),
    );
    return () => cancelAnimation(position);
  }, [index, position, reduceMotion]);

  const marker = useAnimatedStyle(() => ({
    transform: [{ translateX: position.get() * tabWidth }],
  }));

  return (
    <View style={styles.filters}>
      <Animated.View
        aria-hidden
        pointerEvents="none"
        testID="orders-filter-indicator"
        style={[styles.filterIndicator, { width: tabWidth }, marker]}
      />
      {filters.map(({ id, label }) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ selected: selected === id }}
          {...(Platform.OS === "web" && { "aria-pressed": selected === id })}
          onLayout={
            id === "all"
              ? ({ nativeEvent }) => setTabWidth(nativeEvent.layout.width)
              : undefined
          }
          onPress={() => onChange(id)}
          style={({ pressed }) => [styles.filter, pressed && styles.pressed]}
        >
          <Text
            style={[
              styles.filterLabel,
              selected === id && styles.filterLabelSelected,
            ]}
          >
            {label}
          </Text>
          {counts ? (
            <Text
              style={[
                styles.filterCount,
                selected === id && styles.filterLabelSelected,
              ]}
            >
              {counts[id]}
            </Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

function OrdersSkeleton() {
  const { styles } = useStyles();

  const pulse = useSkeletonPulse();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading orders"
      accessibilityState={{ busy: true }}
    >
      {[0, 1, 2, 3].map((index) => (
        <View key={index} style={styles.card}>
          <Animated.View style={[styles.skeletonBody, pulse]}>
            <View style={styles.cardTop}>
              <View style={[styles.placeholder, styles.skeletonIcon]} />
              <View style={styles.skeletonText}>
                <View style={[styles.placeholder, styles.skeletonName]} />
                <View style={[styles.placeholder, styles.skeletonMeta]} />
              </View>
            </View>
            <View style={styles.location}>
              <View style={[styles.placeholder, styles.skeletonPin]} />
              <View style={[styles.placeholder, styles.skeletonLocation]} />
            </View>
            <View style={styles.cardBottom}>
              <View style={[styles.placeholder, styles.skeletonBadge]} />
              <View style={[styles.placeholder, styles.skeletonTotal]} />
            </View>
          </Animated.View>
        </View>
      ))}
    </View>
  );
}

function OrderCard({
  order,
  isBuyer,
  onPress,
}: {
  order: Order;
  isBuyer: boolean;
  onPress: () => void;
}) {
  const { styles, colors } = useStyles();

  const direct = order.paymentModel === "DIRECT_PAY_ON_DELIVERY";
  const total =
    order.foodPrice + order.deliveryFee + (direct ? 0 : order.platformFee);
  const inactive = order.status === "CANCELLED" || order.status === "FAILED";
  const totalLabel =
    !direct || inactive
      ? "Order total"
      : order.status === "DELIVERED"
        ? "Paid at handover"
        : "Pay on delivery";
  const date = new Date(order.createdAt).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={`Open order ${shortId(order.id)}, ${order.canteenName}, ${statusLabels[order.status] ?? order.status}, ${totalLabel} ${formatCurrency(total)}`}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
      contentStyle={styles.card}
    >
      <View style={styles.cardTop}>
        <BaoThumbnail pose={orderPose(order.status)} />
        <View style={styles.cardCopy}>
          <Text style={styles.cardTitle}>{order.canteenName}</Text>
          <Text style={styles.cardMeta}>
            {isBuyer ? "Buyer" : "Deliverer"} · {date} · #{shortId(order.id)}
          </Text>
        </View>
        <Feather
          name="chevron-right"
          size={18}
          color={colors.primary}
          aria-hidden
        />
      </View>
      {order.deliveryLocationName ? (
        <View style={styles.location}>
          <Feather name="map-pin" size={14} color={colors.muted} aria-hidden />
          <Text style={styles.locationText}>{order.deliveryLocationName}</Text>
        </View>
      ) : null}
      <View style={styles.cardBottom}>
        <View style={styles.statusWrap}>
          <StatusBadge status={order.status} />
        </View>
        <View style={styles.amount}>
          <Text style={styles.amountLabel}>{totalLabel}</Text>
          <Text style={styles.amountText}>{formatCurrency(total)}</Text>
        </View>
      </View>
    </MotionPressable>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    amount: { alignItems: "flex-end", gap: 2, marginLeft: "auto" },
    amountLabel: { color: colors.muted, fontSize: 11, fontWeight: "600" },
    amountText: {
      color: colors.text,
      fontSize: 16,
      fontWeight: "900",
      fontVariant: ["tabular-nums"],
    },
    card: {
      backgroundColor: colors.panel,
      borderColor: colors.border,
      borderRadius: radius.xl,
      borderWidth: 1,
      paddingHorizontal: 14,
      gap: 9,
      marginBottom: 10,
      paddingVertical: 15,
    },
    cardBottom: {
      alignItems: "center",
      borderTopColor: colors.border,
      borderTopWidth: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      justifyContent: "space-between",
      paddingTop: 8,
    },
    cardCopy: { flex: 1, gap: 4, minWidth: 0 },
    cardMeta: { color: colors.muted, fontSize: 12, lineHeight: 17 },
    cardTitle: {
      color: colors.text,
      fontSize: 17,
      fontWeight: "800",
      letterSpacing: -0.25,
    },
    cardTop: { alignItems: "center", flexDirection: "row", gap: 10 },
    controls: {
      alignSelf: "center",
      gap: 10,
      maxWidth: layout.detail,
      paddingHorizontal: layout.gutter,
      width: "100%",
    },
    filter: {
      alignContent: "center",
      alignItems: "center",
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 5,
      justifyContent: "center",
      minHeight: 48,
      minWidth: 0,
      paddingHorizontal: 3,
    },
    filterCount: {
      color: colors.muted,
      fontSize: 12,
      fontVariant: ["tabular-nums"],
    },
    filterIndicator: {
      backgroundColor: colors.panel,
      borderRadius: radius.circle,
      top: 3,
      bottom: 3,
      borderWidth: 1,
      borderColor: colors.border,
      left: 0,
      position: "absolute",
    },
    filterLabel: { color: colors.muted, fontSize: 14, fontWeight: "700" },
    filterLabelSelected: { color: colors.accent, fontWeight: "900" },
    filters: {
      backgroundColor: colors.primarySoft,
      borderRadius: radius.circle,
      flexDirection: "row",
      position: "relative",
    },
    hero: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      overflow: "hidden",
      borderRadius: radius.xl,
      flexDirection: "row",
      gap: 10,
      minHeight: 98,
      paddingHorizontal: 18,
      paddingVertical: 10,
    },
    heroCopy: { flex: 1, gap: 3, minWidth: 0 },
    heroSubtitle: { color: colors.muted, fontSize: 13, lineHeight: 18 },
    heroTitle: {
      color: colors.text,
      fontSize: 23,
      fontWeight: "900",
      letterSpacing: -0.6,
    },
    listContent: {
      paddingTop: 10,
      alignSelf: "center",
      maxWidth: layout.detail,
      paddingBottom: 90,
      paddingHorizontal: layout.gutter,
      width: "100%",
    },
    location: { alignItems: "flex-start", flexDirection: "row", gap: 5 },
    locationText: {
      color: colors.muted,
      flex: 1,
      fontSize: 13,
      lineHeight: 18,
    },
    noticeWrap: { marginBottom: 10 },
    placeholder: {
      backgroundColor: colors.surfaceTint,
      borderRadius: radius.sm,
    },
    pressed: { opacity: 0.78 },
    results: { flex: 1 },
    root: { flex: 1 },
    skeletonBadge: { height: 22, width: "43%" },
    skeletonBody: { gap: 12 },
    skeletonIcon: { height: 48, width: 58 },
    skeletonLocation: { height: 12, width: "42%" },
    skeletonMeta: { height: 12, width: "76%" },
    skeletonName: { height: 16, width: "61%" },
    skeletonPin: { height: 14, width: 14 },
    skeletonText: { flex: 1, gap: 7 },
    skeletonTotal: { height: 19, width: "23%" },
    statusWrap: { flexShrink: 1, maxWidth: "64%" },
  }),
);
