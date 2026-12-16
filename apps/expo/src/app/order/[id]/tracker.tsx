import { useEffect, useMemo, useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { MotionValue } from "~/components/app/cart-motion";
import { MotionPressable } from "~/components/app/MotionPressable";
import { useSkeletonPulse } from "~/components/app/skeleton";
import {
  isShortLandscape,
  layout,
  radius,
  shadow,
  shortId,
  statusLabels,
} from "~/components/app/theme";
import { Text } from "~/components/app/Typography";
import { AppButton, EmptyState, InlineNotice } from "~/components/app/ui";
import { DeliveryMap } from "~/components/maps/DeliveryMap";
import { useOrderRealtime } from "~/hooks/use-order-realtime";
import { locationService } from "~/platform/location";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { showAppAlert } from "~/utils/dialog";

interface Coordinate {
  latitude: number;
  longitude: number;
}

function getHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const earthRadius = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(deltaPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

async function fetchMobileRoute(
  start: Coordinate,
  end: Coordinate,
): Promise<{ coordinates: Coordinate[]; distance: number }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  const fallbackDistance = getHaversineDistance(
    start.latitude,
    start.longitude,
    end.latitude,
    end.longitude,
  );

  try {
    const response = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${start.longitude},${start.latitude};${end.longitude},${end.latitude}?overview=full&geometries=geojson`,
      { signal: controller.signal },
    );
    if (!response.ok)
      throw new Error(`Route request failed with ${response.status}`);

    interface OsrmResponse {
      code: string;
      routes?: {
        distance?: number;
        geometry?: { coordinates?: [number, number][] };
      }[];
    }
    const data = (await response.json()) as OsrmResponse;
    const coordinates = data.routes?.[0]?.geometry?.coordinates;
    if (data.code === "Ok" && coordinates?.length) {
      return {
        coordinates: coordinates.map(([longitude, latitude]) => ({
          latitude,
          longitude,
        })),
        distance: data.routes?.[0]?.distance ?? fallbackDistance,
      };
    }
  } catch (error) {
    console.warn("Road route unavailable; using direct route fallback", error);
  } finally {
    clearTimeout(timeout);
  }

  return { coordinates: [start, end], distance: fallbackDistance };
}

function usableCoordinate(point: Coordinate | null): point is Coordinate {
  return Boolean(
    point &&
      Number.isFinite(point.latitude) &&
      Math.abs(point.latitude) <= 90 &&
      Number.isFinite(point.longitude) &&
      Math.abs(point.longitude) <= 180 &&
      (point.latitude !== 0 || point.longitude !== 0),
  );
}

export default function OrderTrackerScreen() {
  const { styles, palette } = useStyles();

  const path = usePathname();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const landscape = isShortLandscape(width, height);
  const queryClient = useQueryClient();
  const [hasPermission, setHasPermission] = useState(false);
  const [routeCoordinates, setRouteCoordinates] = useState<Coordinate[]>([]);
  const [distance, setDistance] = useState<number | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);

  const { data: profile } = useQuery(trpc.auth.getMyProfile.queryOptions());
  const { data: paymentConfig } = useQuery(trpc.payment.config.queryOptions());
  const {
    data: orders,
    isLoading,
    isError,
    dataUpdatedAt,
    refetch,
  } = useQuery({
    ...trpc.order.myOrders.queryOptions(),
    refetchInterval: path.endsWith("/tracker") ? 10_000 : false,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    retry: 1,
  });
  const { data: activeCanteens } = useQuery(
    trpc.canteen.listActive.queryOptions(),
  );

  const order = orders?.find((candidate) => candidate.id === id);
  const isDeliverer = Boolean(order && order.delivererId === profile?.id);
  const isAssigned = Boolean(order?.delivererId);
  const paymentDatabaseReady = paymentConfig?.databaseReady === true;

  const { delivererLocation } = useOrderRealtime(
    paymentDatabaseReady ? id : "",
    {
      onOrderUpdate: () => {
        void queryClient.invalidateQueries({
          queryKey: trpc.order.myOrders.queryKey(),
        });
        void queryClient.invalidateQueries({
          queryKey: trpc.auth.getMyProfile.queryKey(),
        });
      },
    },
  );

  const updateStatusMutation = useMutation(
    trpc.order.updateOrderStatus.mutationOptions(),
  );

  useEffect(() => {
    if (!id || !isDeliverer || !paymentDatabaseReady) return;
    let active = true;
    void locationService.requestForegroundPermission().then((granted) => {
      if (active) setHasPermission(granted);
    });
    return () => {
      active = false;
    };
  }, [id, isDeliverer, paymentDatabaseReady]);

  const canteenCoords = useMemo<Coordinate | null>(
    () =>
      order
        ? {
            latitude: order.canteenLatitude,
            longitude: order.canteenLongitude,
          }
        : null,
    [order],
  );
  const deliveryCoords = useMemo<Coordinate | null>(
    () =>
      order
        ? {
            latitude: order.deliveryLatitude,
            longitude: order.deliveryLongitude,
          }
        : null,
    [order],
  );

  const storedDeliverer =
    typeof order?.delivererLatitude === "number" &&
    typeof order.delivererLongitude === "number" &&
    (order.delivererLatitude !== 0 || order.delivererLongitude !== 0)
      ? {
          latitude: order.delivererLatitude,
          longitude: order.delivererLongitude,
        }
      : null;
  const position =
    delivererLocation && delivererLocation.receivedAt > dataUpdatedAt
      ? delivererLocation
      : storedDeliverer;
  const startLoc = position ?? canteenCoords;
  const endLoc = deliveryCoords;
  const startLatitude = startLoc?.latitude;
  const startLongitude = startLoc?.longitude;
  const endLatitude = endLoc?.latitude;
  const endLongitude = endLoc?.longitude;

  useEffect(() => {
    if (
      startLatitude === undefined ||
      startLongitude === undefined ||
      endLatitude === undefined ||
      endLongitude === undefined ||
      (startLatitude === 0 && startLongitude === 0) ||
      (endLatitude === 0 && endLongitude === 0)
    ) {
      return;
    }

    let active = true;
    void Promise.resolve().then(() => {
      if (active) setRouteLoading(true);
    });
    void fetchMobileRoute(
      { latitude: startLatitude, longitude: startLongitude },
      { latitude: endLatitude, longitude: endLongitude },
    ).then((result) => {
      if (!active) return;
      setRouteCoordinates(result.coordinates);
      setDistance(result.distance);
      setRouteLoading(false);
    });
    return () => {
      active = false;
    };
  }, [startLatitude, startLongitude, endLatitude, endLongitude]);

  const updateStatus = async (status: "ON_THE_WAY" | "NEAR_YOU") => {
    if (!order || updateStatusMutation.isPending) return;
    try {
      await updateStatusMutation.mutateAsync({ orderId: order.id, status });
      await queryClient.invalidateQueries({
        queryKey: trpc.order.myOrders.queryKey(),
      });
    } catch (error) {
      showAppAlert(
        "Status not updated",
        error instanceof Error ? error.message : "Please try again.",
      );
    }
  };

  const openNavigation = async () => {
    if (!usableCoordinate(deliveryCoords)) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${deliveryCoords.latitude},${deliveryCoords.longitude}`;
    try {
      await Linking.openURL(url);
    } catch {
      showAppAlert(
        "Navigation unavailable",
        "A maps app or browser could not be opened.",
      );
    }
  };

  const sheetBottom = Math.max(12, insets.bottom + 8);
  const goBack = () =>
    router.canGoBack()
      ? router.back()
      : router.replace(`/orders/${id}/status` as never);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.root} edges={["top"]}>
        <MapHeader onBack={goBack} />
        <LiveMapSkeleton bottom={sheetBottom} landscape={landscape} />
      </SafeAreaView>
    );
  }

  if (!order || !canteenCoords || !deliveryCoords) {
    return (
      <SafeAreaView style={styles.root} edges={["top"]}>
        <MapHeader onBack={goBack} />
        <View style={styles.centerState}>
          <EmptyState
            icon="map"
            title={
              isError
                ? "Map data could not be loaded"
                : "Tracking is unavailable"
            }
            copy={
              isError
                ? "Check your connection and try again."
                : "This order does not have the location data required for tracking."
            }
            actionLabel={isError ? "Retry" : "Back to order"}
            onAction={() =>
              isError
                ? void refetch()
                : router.replace(`/orders/${id}/status` as never)
            }
          />
        </View>
      </SafeAreaView>
    );
  }

  if (["DELIVERED", "COMPLETED"].includes(order.status)) {
    return (
      <SafeAreaView style={styles.root} edges={["top"]}>
        <MapHeader onBack={goBack} subtitle={order.canteenName} />
        <View style={styles.completedWrap}>
          <View style={styles.completedIcon}>
            <Feather name="check" size={30} color={palette.primary} />
          </View>
          <Text testID="order-status" style={styles.rawStatus} aria-hidden>
            {order.status}
          </Text>
          <MotionValue
            value="Delivery completed"
            style={styles.completedTitle}
            accessibilityRole="header"
          />
          <Text style={styles.completedCopy}>
            The handover was verified and live tracking has ended for this
            order.
          </Text>
          <AppButton
            label="View Order Summary"
            icon="file-text"
            onPress={() =>
              router.replace(`/orders/${order.id}/status` as never)
            }
          />
        </View>
      </SafeAreaView>
    );
  }

  const showBuyerOtp =
    paymentDatabaseReady &&
    !isDeliverer &&
    Boolean(order.otp) &&
    order.payment?.status === "PAID" &&
    ["PURCHASED", "ON_THE_WAY", "NEAR_YOU"].includes(order.status);

  return (
    <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
      <MapHeader
        onBack={goBack}
        subtitle={order.canteenName + " · #" + shortId(order.id)}
        onNavigate={
          isDeliverer && usableCoordinate(deliveryCoords)
            ? () => void openNavigation()
            : undefined
        }
      />

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 7,
          paddingHorizontal: 18,
          paddingBottom: 8,
        }}
      >
        <Feather
          name={isError ? "wifi-off" : "refresh-cw"}
          size={13}
          color={palette.primary}
        />
        <Text style={[styles.routeLoadingText, { flex: 1 }]}>
          {isError
            ? "Last known location · Retrying every 10 seconds"
            : isAssigned && !position
              ? "Waiting for location · Refreshes every 10 seconds"
              : "Map refreshes automatically every 10 seconds"}
        </Text>
      </View>
      <View style={[styles.mapWrap, landscape && styles.landscapeLayout]}>
        <View style={styles.mapWrap}>
          <DeliveryMap
            canteen={{ ...canteenCoords, name: order.canteenName }}
            otherCanteens={(activeCanteens ?? [])
              .filter(
                (canteen) =>
                  canteen.id !== order.canteenId && usableCoordinate(canteen),
              )
              .map((canteen) => ({
                id: canteen.id,
                name: canteen.name,
                latitude: canteen.latitude,
                longitude: canteen.longitude,
              }))}
            delivery={{ ...deliveryCoords, name: order.deliveryLocationName }}
            deliverer={
              isAssigned && usableCoordinate(position) ? position : null
            }
            route={routeCoordinates}
            showUserLocation={hasPermission && isDeliverer}
          />
          {routeLoading ? (
            <View style={styles.routeLoadingPill}>
              <Feather name="loader" size={13} color={palette.primary} />
              <Text style={styles.routeLoadingText}>Updating route…</Text>
            </View>
          ) : null}
        </View>

        <ScrollView
          style={[
            styles.sheet,
            landscape
              ? styles.landscapeSheet
              : { bottom: sheetBottom, maxHeight: "64%" },
          ]}
          contentContainerStyle={styles.sheetContent}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          <View style={styles.statusRow}>
            <View
              style={styles.statusCopyWrap}
              accessibilityLiveRegion="polite"
              aria-live="polite"
            >
              <Text style={styles.statusEyebrow}>Order status</Text>
              <Text testID="order-status" style={styles.rawStatus} aria-hidden>
                {order.status}
              </Text>
              <MotionValue
                value={statusLabels[order.status] ?? order.status}
                style={styles.statusHuman}
              />
            </View>
            {distance !== null ? (
              <View style={styles.distancePill}>
                <Feather name="navigation" size={13} color={palette.primary} />
                <Text testID="tracking-distance" style={styles.distanceText}>
                  {formatDistance(distance)} away
                </Text>
              </View>
            ) : null}
          </View>

          {!isDeliverer &&
            order.delivererName &&
            !["PAYMENT_DUE", "FAILED", "CANCELLED"].includes(order.status) && (
              <Text style={styles.routeLoadingText}>
                {order.delivererName} will deliver your food.
              </Text>
            )}
          {paymentConfig?.databaseReady === false ? (
            <InlineNotice
              icon="database"
              tone="warning"
              title="Read-only compatibility mode"
              copy="Live payment and delivery updates are paused until the server database upgrade is complete. Existing route and order details remain available."
            />
          ) : null}

          <View style={styles.sheetActions}>
            {isAssigned ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Chat"
                onPress={() => router.push(`/order/${id}/chat` as never)}
                style={({ pressed }) => [
                  styles.secondaryAction,
                  pressed && styles.pressed,
                ]}
              >
                <Feather
                  name="message-square"
                  size={15}
                  color={palette.primary}
                  aria-hidden
                />
                <Text style={styles.secondaryActionText}>Chat</Text>
              </Pressable>
            ) : null}
            {isDeliverer ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open navigation"
                onPress={() => void openNavigation()}
                style={({ pressed }) => [
                  styles.secondaryAction,
                  pressed && styles.pressed,
                ]}
              >
                <Feather
                  name="navigation"
                  size={15}
                  color={palette.primary}
                  aria-hidden
                />
                <Text style={styles.secondaryActionText}>Open navigation</Text>
              </Pressable>
            ) : null}
          </View>

          {showBuyerOtp ? (
            <View style={styles.otpPanel}>
              <View>
                <Text style={styles.otpEyebrow}>HANDOVER OTP</Text>
                <Text testID="delivery-otp" style={styles.otpValue}>
                  {order.otp}
                </Text>
              </View>
              <Text style={styles.otpHelp}>
                Share only when the food reaches you.
              </Text>
            </View>
          ) : null}

          {paymentDatabaseReady && isDeliverer ? (
            <View style={styles.actionArea}>
              {["ACCEPTED", "ITEM_AVAILABLE"].includes(order.status) ? (
                <AppButton
                  label="Open Order Actions"
                  icon="shopping-bag"
                  onPress={() =>
                    router.push(`/orders/${order.id}/status` as never)
                  }
                />
              ) : null}
              {order.status === "PURCHASED" ? (
                <AppButton
                  label="Mark On The Way"
                  icon="navigation"
                  loading={updateStatusMutation.isPending}
                  onPress={() => void updateStatus("ON_THE_WAY")}
                />
              ) : null}
              {order.status === "ON_THE_WAY" ? (
                <AppButton
                  label="Mark Near You"
                  icon="map-pin"
                  loading={updateStatusMutation.isPending}
                  onPress={() => void updateStatus("NEAR_YOU")}
                />
              ) : null}
              {order.status === "NEAR_YOU" ? (
                <AppButton
                  label="Open Secure Handover"
                  icon="key"
                  onPress={() =>
                    router.push(`/orders/${order.id}/status` as never)
                  }
                />
              ) : null}
            </View>
          ) : !isAssigned ? (
            <View style={styles.waitingPanel}>
              <Feather name="radio" size={15} color={palette.primary} />
              <Text style={styles.waitingText}>
                Waiting for a nearby deliverer to accept this order.
              </Text>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function MapHeader({
  subtitle,
  onBack,
  onNavigate,
}: {
  subtitle?: string;
  onBack: () => void;
  onNavigate?: () => void;
}) {
  const { styles, palette } = useStyles();

  return (
    <View style={styles.header}>
      <MotionPressable
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={onBack}
        style={({ pressed }) => pressed && styles.pressed}
        contentStyle={styles.iconButton}
      >
        <Feather name="arrow-left" size={21} color={palette.ink} aria-hidden />
      </MotionPressable>
      <View style={styles.headerCopy}>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          Live tracking
        </Text>
        {subtitle ? (
          <Text style={styles.headerSubtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {onNavigate ? (
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Open turn by turn navigation"
          onPress={onNavigate}
          style={({ pressed }) => pressed && styles.pressed}
          contentStyle={[styles.iconButton, styles.navigationButton]}
        >
          <Feather
            name="navigation"
            size={19}
            color={palette.primary}
            aria-hidden
          />
        </MotionPressable>
      ) : null}
    </View>
  );
}

function LiveMapSkeleton({
  bottom,
  landscape,
}: {
  bottom: number;
  landscape: boolean;
}) {
  const { styles } = useStyles();

  const pulse = useSkeletonPulse();

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading live map"
      accessibilityState={{ busy: true }}
      style={[styles.mapWrap, landscape && styles.landscapeLayout]}
    >
      <Animated.View style={[styles.mapPlaceholder, pulse]}>
        <View style={[styles.mapPlaceholderLine, styles.mapPlaceholderUpper]} />
        <View style={[styles.mapPlaceholderLine, styles.mapPlaceholderLower]} />
        <View style={styles.mapPlaceholderPin} />
      </Animated.View>
      <View
        style={[
          styles.sheet,
          styles.sheetContent,
          landscape ? styles.landscapeSheet : { bottom },
        ]}
      >
        <Animated.View style={[styles.mapSkeletonCopy, pulse]}>
          <View style={[styles.mapSkeletonBlock, styles.mapSkeletonStatus]} />
          <View style={[styles.mapSkeletonBlock, styles.mapSkeletonButton]} />
        </Animated.View>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ palette }) =>
  StyleSheet.create({
    mapPlaceholder: {
      backgroundColor: palette.hero,
      flex: 1,
      overflow: "hidden",
    },
    mapPlaceholderLine: {
      backgroundColor: palette.surface,
      borderRadius: radius.md,
      height: 18,
      position: "absolute",
      width: "120%",
    },
    mapPlaceholderUpper: {
      left: "-10%",
      top: "26%",
      transform: [{ rotate: "-19deg" }],
    },
    mapPlaceholderLower: {
      left: "-10%",
      top: "54%",
      transform: [{ rotate: "15deg" }],
    },
    mapPlaceholderPin: {
      backgroundColor: palette.heroAccent,
      borderRadius: radius.md,
      height: 32,
      left: "52%",
      position: "absolute",
      top: "33%",
      width: 32,
    },
    mapSkeletonCopy: { gap: 12 },
    mapSkeletonBlock: {
      backgroundColor: palette.selected,
      borderRadius: radius.sm,
    },
    mapSkeletonStatus: { height: 22, width: "50%" },
    mapSkeletonButton: { height: 45, width: "100%" },
    actionArea: {
      marginTop: 10,
    },
    centerState: {
      flex: 1,
      justifyContent: "center",
      padding: 22,
    },
    completedCopy: {
      color: palette.muted,
      fontSize: 13,
      lineHeight: 20,
      marginBottom: 20,
      marginTop: 6,
      maxWidth: 320,
      textAlign: "center",
    },
    completedIcon: {
      alignItems: "center",
      backgroundColor: palette.selected,
      borderColor: palette.line,
      borderRadius: radius.circle,
      borderWidth: 1,
      height: 70,
      justifyContent: "center",
      width: 70,
    },
    rawStatus: { display: "none" },
    completedTitle: {
      color: palette.ink,
      fontSize: 24,
      fontWeight: "900",
      marginTop: 4,
    },
    completedWrap: {
      alignItems: "center",
      flex: 1,
      justifyContent: "center",
      padding: 26,
    },
    distancePill: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderColor: palette.line,
      borderRadius: radius.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 6,
    },
    distanceText: {
      color: palette.primary,
      fontSize: 10,
      fontWeight: "900",
    },
    header: {
      alignItems: "center",
      backgroundColor: palette.background,
      borderBottomColor: palette.line,
      borderBottomWidth: 1,
      flexDirection: "row",
      gap: 12,
      minHeight: 64,
      paddingHorizontal: 18,
      paddingVertical: 10,
    },
    headerCopy: {
      flex: 1,
    },
    headerSubtitle: {
      color: palette.muted,
      fontSize: 11,
      marginTop: 2,
    },
    headerTitle: {
      color: palette.ink,
      fontSize: 18,
      fontWeight: "900",
    },
    iconButton: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.line,
      borderRadius: radius.md,
      borderWidth: 1,
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    mapWrap: {
      flex: 1,
      minWidth: 0,
      minHeight: 0,
      position: "relative",
    },
    landscapeLayout: { flexDirection: "row" },
    landscapeSheet: {
      alignSelf: "stretch",
      flexGrow: 0,
      flexShrink: 0,
      left: 0,
      marginHorizontal: 10,
      marginVertical: 10,
      maxWidth: 350,
      position: "relative",
      right: 0,
      width: "40%",
    },
    navigationButton: { backgroundColor: palette.soft },
    otpEyebrow: {
      color: palette.primary,
      fontSize: 8,
      fontWeight: "900",
      letterSpacing: 0.8,
    },
    otpHelp: {
      color: palette.muted,
      flex: 1,
      fontSize: 10,
      lineHeight: 15,
      textAlign: "right",
    },
    otpInput: {
      backgroundColor: palette.background,
      borderColor: palette.line,
      borderRadius: radius.md,
      borderWidth: 1,
      color: palette.ink,
      flex: 1,
      fontSize: 20,
      fontWeight: "900",
      letterSpacing: 6,
      minHeight: 50,
      paddingHorizontal: 12,
      textAlign: "center",
    },
    otpPanel: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderColor: palette.line,
      borderRadius: radius.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: 12,
      marginTop: 10,
      padding: 11,
    },
    otpValue: {
      color: palette.ink,
      fontSize: 24,
      fontWeight: "900",
      letterSpacing: 5,
      marginLeft: 5,
      marginTop: 2,
    },
    pressed: {
      opacity: 0.78,
    },
    root: {
      backgroundColor: palette.background,
      flex: 1,
    },
    routeLoadingPill: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.line,
      borderRadius: radius.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 7,
      position: "absolute",
      right: 14,
      top: 14,
      ...shadow,
    },
    routeLoadingText: {
      color: palette.primary,
      fontSize: 12,
      fontWeight: "800",
    },
    secondaryAction: {
      alignItems: "center",
      backgroundColor: palette.background,
      borderColor: palette.line,
      borderRadius: radius.md,
      borderWidth: 1,
      flex: 1,
      flexDirection: "row",
      gap: 7,
      justifyContent: "center",
      minHeight: 48,
      paddingHorizontal: 10,
    },
    secondaryActionText: {
      color: palette.primary,
      fontSize: 11,
      fontWeight: "900",
    },
    sheet: {
      alignSelf: "center",
      marginHorizontal: "auto",
      maxWidth: layout.detail,
      backgroundColor: palette.surface,
      borderColor: palette.line,
      borderRadius: radius.xl,
      borderWidth: 1,
      left: 14,
      position: "absolute",
      right: 14,
      zIndex: 2,
      ...shadow,
    },
    sheetContent: { padding: 14 },
    sheetActions: {
      flexDirection: "row",
      gap: 8,
      marginTop: 10,
    },
    statusCopyWrap: {
      flex: 1,
      minWidth: 0,
    },
    statusEyebrow: {
      color: palette.muted,
      fontSize: 8,
      fontWeight: "900",
      letterSpacing: 0.8,
    },
    statusHuman: {
      color: palette.ink,
      fontSize: 18,
      fontWeight: "900",
      marginTop: 2,
    },
    statusRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: 10,
    },
    verifyButtonWrap: {
      minWidth: 104,
    },
    verifyRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: 9,
    },
    waitingPanel: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 8,
      marginTop: 10,
      padding: 10,
    },
    waitingText: {
      color: palette.primary,
      flex: 1,
      fontSize: 10,
      lineHeight: 15,
    },
  }),
);
