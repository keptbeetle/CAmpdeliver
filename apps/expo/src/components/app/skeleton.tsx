import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { useAppTheme } from "~/providers/AppearanceProvider";
import { radius } from "./theme";

export function useSkeletonPulse(active = true) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  useEffect(() => {
    opacity.set(1);
    if (!active || reduceMotion) return;

    opacity.set(
      withRepeat(
        withTiming(0.48, { duration: 1150, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
        undefined,
        ReduceMotion.System,
      ),
    );
    return () => cancelAnimation(opacity);
  }, [active, opacity, reduceMotion]);

  return pulse;
}

export function Skeleton({
  label,
  children,
  style,
}: {
  label: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const pulse = useSkeletonPulse();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={style}
    >
      <Animated.View aria-hidden style={pulse}>
        {children}
      </Animated.View>
    </View>
  );
}

export function SkeletonBlock({
  height,
  width = "100%",
  radiusValue = radius.md,
}: {
  height: number;
  width?: number | `${number}%`;
  radiusValue?: number;
}) {
  const { colors } = useAppTheme();

  return (
    <View
      style={{
        height,
        width,
        borderRadius: radiusValue,
        backgroundColor: colors.surfaceTint,
      }}
    />
  );
}
