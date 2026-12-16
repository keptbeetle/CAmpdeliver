import {
  cubicBezier,
  Easing,
  FadeIn,
  FadeInDown,
  FadeOutDown,
  ReduceMotion,
} from "react-native-reanimated";

// CSS transitions and timing worklets use different curve representations.
// Expo 54 augments ViewStyle with web-only string timing functions.
// Reanimated consumes this easing object before passing styles to RN Web.
export const cssEaseOut = cubicBezier(0.23, 1, 0.32, 1) as ReturnType<
  typeof cubicBezier
> &
  string;
export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
export const easeMove = Easing.bezier(0.77, 0, 0.175, 1);

export const quickFade = FadeIn.duration(120)
  .easing(easeOut)
  .reduceMotion(ReduceMotion.System);
export const dockEnter = FadeInDown.duration(200)
  .easing(easeOut)
  .reduceMotion(ReduceMotion.System);
export const dockExit = FadeOutDown.duration(120)
  .easing(easeOut)
  .reduceMotion(ReduceMotion.System);

export const badgeReveal = {
  animationName: {
    from: { opacity: 0, transform: [{ scale: 0.9 }] },
    to: { opacity: 1, transform: [{ scale: 1 }] },
  },
  animationDuration: "150ms" as const,
  animationTimingFunction: cssEaseOut,
};
