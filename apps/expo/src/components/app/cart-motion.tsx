import type { AccessibilityRole, StyleProp, TextStyle } from "react-native";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Feather } from "@expo/vector-icons";

import { createThemedStyles } from "~/providers/AppearanceProvider";
import { MotionPressable } from "./MotionPressable";
import { radius } from "./theme";
import { fontStyle } from "./Typography";

export const cartControlWidth = 132;

export function MotionValue({
  value,
  style,
  accessibilityLabel,
  accessibilityRole,
}: {
  value: string;
  style: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
}) {
  const reduceMotion = useReducedMotion();
  const offset = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => {
    const distance = offset.get();
    return {
      opacity: 1 - distance * 0.08,
      transform: [{ translateY: distance }],
    };
  });

  useEffect(() => {
    if (reduceMotion) return;
    offset.set(5);
    offset.set(
      withTiming(0, {
        duration: 185,
        easing: Easing.out(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      }),
    );
    return () => cancelAnimation(offset);
  }, [offset, reduceMotion, value]);

  return (
    <Animated.Text
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole}
      style={[style, fontStyle(style), animatedStyle]}
    >
      {value}
    </Animated.Text>
  );
}

export function CartStepper({
  name,
  quantity,
  disabled = false,
  disableAdd = false,
  onAdd,
  onRemove,
}: {
  name: string;
  quantity: number;
  disabled?: boolean;
  disableAdd?: boolean;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const { styles } = useStyles();

  return (
    <View style={styles.stepper}>
      <QuantityButton
        icon="minus"
        label={`Remove one ${name}`}
        disabled={disabled}
        onPress={onRemove}
      />
      <MotionValue
        value={String(quantity)}
        style={styles.quantityText}
        accessibilityLabel={`${quantity} in cart`}
      />
      <QuantityButton
        icon="plus"
        label={`Add one ${name}`}
        disabled={disabled || disableAdd}
        onPress={onAdd}
      />
    </View>
  );
}

function QuantityButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: "plus" | "minus";
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { styles, palette } = useStyles();

  const plus = icon === "plus";

  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
      contentStyle={[styles.stepButton, plus && styles.stepButtonPlus]}
    >
      <Feather
        name={icon}
        size={17}
        color={plus ? palette.onAction : palette.primary}
        aria-hidden
      />
    </MotionPressable>
  );
}

const useStyles = createThemedStyles(({ palette }) =>
  StyleSheet.create({
    disabled: { opacity: 0.46 },
    pressed: { opacity: 0.78 },
    quantityText: {
      color: palette.ink,
      flex: 1,
      fontSize: 15,
      fontVariant: ["tabular-nums"],
      fontWeight: "800",
      textAlign: "center",
    },
    stepButton: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.line,
      borderRadius: radius.md,
      borderWidth: 1,
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    stepButtonPlus: {
      backgroundColor: palette.action,
      borderColor: palette.primary,
    },
    stepper: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 2,
    },
  }),
);
