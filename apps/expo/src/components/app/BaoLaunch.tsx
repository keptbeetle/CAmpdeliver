import { useEffect } from "react";
import { Image, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { useAppTheme } from "~/providers/AppearanceProvider";
import bao from "../../../assets/brand/bao.png";
import { Text } from "./Typography";

const duration = 1680;

// The system launch icon hands off to this same artwork. The eye coordinates
// are relative to the 512 x 512 transparent Bao logo.
export function BaoLaunch({ finish }: { finish: () => void }) {
  const { colors } = useAppTheme();
  const reduced = useReducedMotion();
  const clock = useSharedValue(0);
  useEffect(() => {
    if (!reduced)
      clock.set(withTiming(duration, { duration, easing: Easing.linear }));
    // Completion is independent of an animation callback or a network response.
    const timer = setTimeout(finish, reduced ? 0 : duration);
    return () => {
      clearTimeout(timer);
      cancelAnimation(clock);
    };
  }, [finish, reduced, clock]);
  const body = useAnimatedStyle(() => {
    const t = clock.get();
    return {
      transform: [
        {
          translateY: interpolate(
            t,
            [0, 170, 340, 560, 730, 940],
            [26, 29, -12, 0, -5, 0],
            Extrapolation.CLAMP,
          ),
        },
        {
          rotate: `${interpolate(t, [0, 250, 435, 575, 770], [0, 0, -6, -6, 0], Extrapolation.CLAMP)}deg`,
        },
        {
          scaleX: interpolate(
            t,
            [0, 170, 335, 570, 760],
            [0.82, 1.09, 0.97, 1.035, 1],
            Extrapolation.CLAMP,
          ),
        },
        {
          scaleY: interpolate(
            t,
            [0, 170, 335, 570, 760],
            [0.82, 0.88, 1.06, 0.97, 1],
            Extrapolation.CLAMP,
          ),
        },
      ],
    };
  });
  const wink = useAnimatedStyle(() => ({
    transform: [
      {
        scaleY: interpolate(
          clock.get(),
          [335, 415, 565, 650],
          [0, 1, 1, 0],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));
  const sparkle = useAnimatedStyle(() => {
    const t = clock.get();
    return {
      opacity: interpolate(
        t,
        [375, 445, 665, 830],
        [0, 1, 1, 0],
        Extrapolation.CLAMP,
      ),
      transform: [
        {
          translateY: interpolate(t, [375, 830], [4, -13], Extrapolation.CLAMP),
        },
        { rotate: "14deg" },
      ],
    };
  });
  const word = useAnimatedStyle(() => {
    const t = clock.get();
    return {
      opacity: interpolate(t, [650, 800], [0, 1], Extrapolation.CLAMP),
      transform: [
        {
          translateY: interpolate(
            t,
            [650, 880, 1030, 1170],
            [14, -4, 2, 0],
            Extrapolation.CLAMP,
          ),
        },
        {
          scaleX: interpolate(
            t,
            [650, 880, 1030, 1170],
            [0.48, 1.09, 0.97, 1],
            Extrapolation.CLAMP,
          ),
        },
        {
          scaleY: interpolate(
            t,
            [650, 880, 1030, 1170],
            [0.24, 0.85, 1.09, 1],
            Extrapolation.CLAMP,
          ),
        },
      ],
    };
  });
  const exit = useAnimatedStyle(() => ({
    opacity: interpolate(
      clock.get(),
      [1490, duration],
      [1, 0],
      Extrapolation.CLAMP,
    ),
  }));
  if (reduced) return null;
  return (
    <View
      style={[styles.root, { backgroundColor: colors.bg }]}
      accessible
      accessibilityLabel="CampDeliver"
    >
      <Animated.View style={[styles.center, exit]}>
        <Animated.View style={[styles.bao, body]}>
          <Image accessible={false} source={bao} style={styles.bao} />
          <Animated.View style={[styles.lid, wink]}>
            <View style={styles.eye} />
          </Animated.View>
          <Animated.View style={[styles.star, sparkle]}>
            <View style={[styles.ray, { backgroundColor: colors.highlight }]} />
            <View
              style={[
                styles.ray,
                {
                  backgroundColor: colors.highlight,
                  transform: [{ rotate: "90deg" }],
                },
              ]}
            />
          </Animated.View>
        </Animated.View>
        <Animated.View style={word}>
          <Text style={[styles.word, { color: colors.text }]}>
            Camp
            <Text style={{ color: colors.primary, fontWeight: "800" }}>
              Deliver
            </Text>
          </Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center" },
  center: { alignItems: "center", paddingHorizontal: 18 },
  bao: { width: 160, height: 160 },
  lid: {
    position: "absolute",
    top: 78,
    left: 90,
    width: 15,
    height: 17,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFEF5",
  },
  eye: {
    width: 12,
    height: 8,
    borderTopWidth: 3.3,
    borderColor: "#223444",
    borderRadius: 8,
  },
  star: {
    position: "absolute",
    top: 28,
    right: 25,
    alignItems: "center",
    justifyContent: "center",
    width: 18,
    height: 18,
  },
  ray: { position: "absolute", width: 4, height: 18, borderRadius: 4 },
  word: {
    fontSize: 30,
    lineHeight: 42,
    letterSpacing: -1.3,
    fontWeight: "800",
    textAlign: "center",
    marginTop: -5,
  },
});
