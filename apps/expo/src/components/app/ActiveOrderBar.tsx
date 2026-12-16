import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  FadeInDown,
  FadeOutDown,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useFocusEffect, usePathname, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import { Text } from "~/components/app/Typography";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { DeliveryArt, orderPose } from "./DeliveryArt";
import {
  ACTIVE_ORDER_STATUSES,
  isShortLandscape,
  layout,
  radius,
  shortId,
  statusLabels,
  statusProgress,
} from "./theme";

let globalIsHidden = false;
const listeners = new Set<() => void>();

function setGlobalIsHidden(value: boolean) {
  globalIsHidden = value;
  listeners.forEach((listener) => listener());
}

function useGlobalIsHidden() {
  const [hidden, setHidden] = useState(globalIsHidden);
  useEffect(() => {
    const listener = () => setHidden(globalIsHidden);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return [hidden, setGlobalIsHidden] as const;
}

export function ActiveOrderBar() {
  const { styles, colors } = useStyles();

  const router = useRouter();
  const pathname = usePathname();
  const { width, height } = useWindowDimensions();
  const [isHidden, setIsHidden] = useGlobalIsHidden();

  useFocusEffect(
    useCallback(() => {
      if (pathname === "/") setGlobalIsHidden(false);
    }, [pathname]),
  );

  const { data: orders } = useQuery(trpc.order.myOrders.queryOptions());

  const activeOrder = orders?.find((order) =>
    ACTIVE_ORDER_STATUSES.includes(order.status),
  );

  const progress = activeOrder
    ? (statusProgress[activeOrder.status] ?? 20) / 100
    : 0;
  const reduced = useReducedMotion();
  const amount = useSharedValue(progress);
  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: amount.get() }],
  }));
  useEffect(() => {
    amount.set(reduced ? progress : withTiming(progress, { duration: 430 }));
  }, [progress, amount, reduced]);
  if (!activeOrder || isHidden || isShortLandscape(width, height)) return null;

  return (
    <Animated.View
      entering={FadeInDown.duration(260).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutDown.duration(180).reduceMotion(ReduceMotion.System)}
      style={styles.wrap}
      pointerEvents="box-none"
    >
      <View style={styles.card}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Track order from ${activeOrder.canteenName}. ${statusLabels[activeOrder.status] ?? activeOrder.status}`}
          onPress={() =>
            router.push(`/orders/${activeOrder.id}/status` as never)
          }
          style={({ pressed }) => [styles.open, pressed && styles.pressed]}
        >
          <View style={styles.row}>
            {width >= 320 ? (
              <DeliveryArt
                pose={orderPose(activeOrder.status)}
                width={width >= 360 ? 54 : 40}
              />
            ) : null}
            <View style={styles.copy}>
              <Text numberOfLines={1} style={styles.eyebrow}>
                {width >= 360 ? "ORDER " : ""}#{shortId(activeOrder.id)}
              </Text>
              <Text numberOfLines={1} style={styles.title}>
                {statusLabels[activeOrder.status] ?? activeOrder.status}
              </Text>
              <Text numberOfLines={2} style={styles.subtitle}>
                {activeOrder.canteenName}
              </Text>
            </View>
            <View style={styles.trackAction}>
              {width >= 360 && <Text style={styles.trackText}>Track</Text>}
              <Feather
                name="chevron-right"
                size={15}
                color={colors.white}
                aria-hidden
              />
            </View>
          </View>
          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, fill]} />
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hide active order shortcut"
          onPress={() => setIsHidden(true)}
          style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
        >
          <Feather name="x" size={14} color={colors.muted} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    card: {
      borderRadius: radius.lg,
      alignItems: "center",
      backgroundColor: colors.panel,
      borderWidth: 1,
      borderColor: colors.border,
      flexDirection: "row",
      gap: 4,
      paddingLeft: 12,
      paddingRight: 6,
      paddingVertical: 8,
    },
    closeBtn: {
      alignItems: "center",
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    copy: {
      flex: 1,
      minWidth: 0,
    },
    eyebrow: {
      color: colors.accent,
      fontSize: 10,
      fontWeight: "900",
      letterSpacing: 0.7,
    },
    pressed: {
      opacity: 0.84,
    },
    open: { flex: 1, paddingHorizontal: 5 },
    progressFill: {
      borderRadius: radius.circle,
      transformOrigin: "left center",
      backgroundColor: colors.primary,
      height: "100%",
    },
    progressTrack: {
      backgroundColor: colors.surfaceTint,
      height: 4,
      borderRadius: radius.circle,
      marginTop: 7,
      overflow: "hidden",
    },
    row: {
      alignItems: "center",
      flexDirection: "row",
      gap: 10,
    },
    subtitle: {
      color: colors.muted,
      fontSize: 12,
      marginTop: 1,
    },
    title: {
      color: colors.text,
      fontSize: 14,
      fontWeight: "900",
      marginTop: 2,
    },
    trackAction: {
      alignItems: "center",
      backgroundColor: colors.accentAction,
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 2,
      paddingHorizontal: 9,
      paddingVertical: 6,
    },
    trackText: {
      color: colors.white,
      fontSize: 12,
      fontWeight: "900",
    },
    wrap: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      alignSelf: "center",
      width: "100%",
      maxWidth: layout.detail,
    },
  }),
);
