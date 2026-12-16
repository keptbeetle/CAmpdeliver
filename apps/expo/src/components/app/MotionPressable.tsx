import type { ComponentProps, ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Pressable } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { cssEaseOut } from "./motion";

const pressTransition = {
  transitionProperty: "transform" as const,
  transitionDuration: "100ms" as const,
  transitionTimingFunction: cssEaseOut,
};
const rest = { transform: [{ scale: 1 }] };
const down = { transform: [{ scale: 0.97 }] };
const highlight = { opacity: 0.78 };

type MotionPressableProps = Omit<
  ComponentProps<typeof Pressable>,
  "children"
> & {
  children: ReactNode;
  feedback?: "scale" | "highlight";
  contentStyle?: StyleProp<ViewStyle>;
};

export function MotionPressable({
  children,
  contentStyle,
  feedback = "scale",
  ...props
}: MotionPressableProps) {
  const reduceMotion = useReducedMotion();
  const scale = !reduceMotion && feedback === "scale";

  return (
    <Pressable pressRetentionOffset={16} {...props}>
      {({ pressed }) => (
        <Animated.View
          style={[
            contentStyle,
            scale && pressTransition,
            scale ? (pressed ? down : rest) : pressed && highlight,
          ]}
        >
          {children}
        </Animated.View>
      )}
    </Pressable>
  );
}
