import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Feather } from "@expo/vector-icons";

import type { Tour } from "~/utils/bao-tour";
import { authStorage } from "~/platform/auth-storage";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { tourKey, tours } from "~/utils/bao-tour";
import { BaoThumbnail } from "./DeliveryArt";
import { easeMove, easeOut } from "./motion";
import { radius } from "./theme";
import { Text } from "./Typography";

const seen = new Set<string>();

export function FirstGuide({
  userId,
  tour,
  children,
}: {
  userId: string;
  tour: Tour;
  children?: ReactNode;
}) {
  const key = tourKey(userId, tour);
  const [state, setState] = useState<"checking" | "show" | "done">("checking");
  useFocusEffect(
    useCallback(() => {
      let focused = true;
      async function restore() {
        try {
          const value = seen.has(key) || (await authStorage.getItem(key));
          if (focused) setState(value ? "done" : "show");
        } catch {
          if (focused) setState("show");
        }
      }
      void restore();
      return () => {
        focused = false;
      };
    }, [key]),
  );
  const finish = () => {
    seen.add(key);
    setState("done");
    // Browser storage can throw synchronously in private mode.
    void Promise.resolve()
      .then(() => authStorage.setItem(key, "1"))
      .catch(() => undefined);
  };
  if (state === "done") return children ?? null;
  return state === "show" ? <BaoGuide tour={tour} close={finish} /> : null;
}

const labels = {
  welcome: "Campus tour",
  buyer: "Your first order",
  deliverer: "Your first delivery",
};
const enter = FadeIn.duration(150)
  .easing(easeOut)
  .reduceMotion(ReduceMotion.System);
export function BaoGuide({ tour, close }: { tour: Tour; close: () => void }) {
  const { styles, colors } = useStyles();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const [step, setStep] = useState(0);
  const steps = tours[tour];
  const last = step === steps.length - 1;
  const [pose, title, body] = steps[step] ?? steps[0];
  const reduced = useReducedMotion();
  const compact = height < 540 || fontScale > 1.4;
  const size = compact ? 70 : 108;
  const x = useSharedValue(0);
  const offset = (Math.min(420, width - 36) - size - 48) / 2;
  useEffect(() => {
    const target = step === 0 || last ? 0 : step % 2 === 1 ? -offset : offset;
    x.set(
      reduced
        ? 0
        : withTiming(target, {
            duration: 260,
            easing: easeMove,
          }),
    );
  }, [step, last, offset, x, reduced]);
  const drift = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
  }));
  const back = () => (step ? setStep(step - 1) : close());
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType={reduced ? "none" : "fade"}
      onRequestClose={back}
    >
      <View
        accessibilityViewIsModal
        style={[
          styles.veil,
          { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 10 },
        ]}
      >
        <View style={styles.panel}>
          <View style={styles.top}>
            <Text style={styles.label}>
              {labels[tour]} · {step + 1}/{steps.length}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip guide"
              onPress={close}
              style={({ pressed }) => [styles.skip, pressed && styles.pressed]}
            >
              <Text style={styles.skipText}>Skip</Text>
              <Feather name="x" size={15} color={colors.muted} aria-hidden />
            </Pressable>
          </View>
          <ScrollView
            key={step}
            bounces={false}
            style={styles.scroll}
            contentContainerStyle={styles.copy}
          >
            <Animated.View
              entering={enter}
              accessibilityLiveRegion="polite"
              accessible
              accessibilityLabel={title + ". " + body}
            >
              <Text accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
              <Text style={styles.body}>{body}</Text>
            </Animated.View>
          </ScrollView>
          <View style={styles.actions}>
            {step > 0 && (
              <Pressable
                onPress={back}
                accessibilityLabel="Back"
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.back,
                  pressed && styles.pressed,
                ]}
              >
                <Feather
                  name="arrow-left"
                  size={20}
                  color={colors.primary}
                  aria-hidden
                />
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => (last ? close() : setStep(step + 1))}
              style={({ pressed }) => [styles.next, pressed && styles.pressed]}
            >
              <Text style={styles.nextText}>{last ? "Got it" : "Next"}</Text>
              <Feather
                name={last ? "check" : "arrow-right"}
                size={18}
                color={colors.white}
                aria-hidden
              />
            </Pressable>
          </View>
          <View style={styles.ticks} aria-hidden>
            {steps.map((item, index) => (
              <View
                key={item[1]}
                style={[
                  styles.tick,
                  index <= step && { backgroundColor: colors.primary },
                ]}
              />
            ))}
          </View>
          <Animated.View
            pointerEvents="none"
            style={[styles.mascot, { top: -size * 0.74 }, drift]}
          >
            <BaoThumbnail pose={pose} size={size} />
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}
const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    veil: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.overlay,
      paddingHorizontal: 18,
    },
    panel: {
      width: "100%",
      maxWidth: 420,
      flexShrink: 1,
      marginTop: 82,
      backgroundColor: colors.panel,
      borderRadius: radius.xl,
      paddingHorizontal: 20,
      paddingTop: 6,
      paddingBottom: 18,
    },
    mascot: { position: "absolute", alignSelf: "center" },
    top: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
    },
    label: { flex: 1, fontWeight: "800", color: colors.primary, fontSize: 12 },
    skip: {
      minHeight: 48,
      minWidth: 54,
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 4,
    },
    skipText: { fontWeight: "700", color: colors.muted, fontSize: 13 },
    scroll: { flexGrow: 0, flexShrink: 1 },
    copy: { paddingVertical: 8 },
    title: {
      fontSize: 21,
      lineHeight: 29,
      fontWeight: "800",
      color: colors.text,
      marginBottom: 8,
    },
    body: { fontSize: 14, lineHeight: 22, color: colors.muted },
    actions: { flexDirection: "row", gap: 10, marginTop: 14 },
    next: {
      flex: 1,
      minHeight: 48,
      borderRadius: radius.md,
      backgroundColor: colors.action,
      flexDirection: "row",
      gap: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    nextText: { color: colors.white, fontWeight: "800", fontSize: 15 },
    back: {
      minHeight: 48,
      width: 50,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
    },
    ticks: { marginTop: 16, gap: 5, flexDirection: "row" },
    tick: {
      flex: 1,
      height: 4,
      backgroundColor: colors.border,
      borderRadius: 2,
    },
    pressed: { opacity: 0.72 },
  }),
);
