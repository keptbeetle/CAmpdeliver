import type { ComponentProps, ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Pressable } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

type MotionPressableProps = Omit<
  ComponentProps<typeof Pressable>,
  "children" | "onPressIn" | "onPressOut"
> & {
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
};

export function MotionPressable({
  children,
  contentStyle,
  ...props
}: MotionPressableProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const feedback = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Pressable
      {...props}
      onPressIn={() => {
        if (!reduceMotion) {
          scale.set(
            withTiming(0.965, {
              duration: 90,
              reduceMotion: ReduceMotion.System,
            }),
          );
        }
      }}
      onPressOut={() => {
        if (!reduceMotion) {
          scale.set(
            withTiming(1, {
              duration: 175,
              reduceMotion: ReduceMotion.System,
            }),
          );
        }
      }}
    >
      <Animated.View style={[contentStyle, feedback]}>{children}</Animated.View>
    </Pressable>
  );
}
