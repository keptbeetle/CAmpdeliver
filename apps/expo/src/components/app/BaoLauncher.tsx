import { useCallback, useState } from "react";
import {
  Image,
  Keyboard,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useFocusEffect, useRouter } from "expo-router";

import { createThemedStyles } from "~/providers/AppearanceProvider";
import { useAuthSession } from "~/providers/AuthSessionProvider";
import bao from "../../../assets/brand/bao.png";
import { MotionPressable } from "./MotionPressable";
import { radius } from "./theme";

export function BaoLauncher({ hidden = false }: { hidden?: boolean }) {
  const { session } = useAuthSession();
  const userId = session?.user.id;
  const router = useRouter();
  const { styles } = useStyles();
  const { height } = useWindowDimensions();

  const [typing, setTyping] = useState(false);
  const reduced = useReducedMotion();
  const blink = useSharedValue(0);
  const float = useSharedValue(0);

  const visible = !!userId && !typing && !hidden && height > 440;
  useFocusEffect(
    useCallback(() => {
      setTyping(Keyboard.isVisible());
      const show = Keyboard.addListener("keyboardDidShow", () =>
        setTyping(true),
      );
      const hide = Keyboard.addListener("keyboardDidHide", () =>
        setTyping(false),
      );
      return () => {
        show.remove();
        hide.remove();
      };
    }, []),
  );
  useFocusEffect(
    useCallback(() => {
      if (!visible || reduced) return;
      const wink = () =>
        withSequence(
          withTiming(1, { duration: 80 }),
          withDelay(85, withTiming(0, { duration: 105 })),
        );
      blink.set(
        withRepeat(
          withSequence(
            withDelay(2050, wink()),
            withDelay(3100, wink()),
            withDelay(125, wink()),
          ),
          -1,
        ),
      );
      float.set(
        withRepeat(
          withTiming(-3, { duration: 1550, easing: Easing.inOut(Easing.sin) }),
          -1,
          true,
        ),
      );
      return () => {
        cancelAnimation(blink);
        cancelAnimation(float);
        blink.set(0);
        float.set(0);
      };
    }, [blink, float, reduced, visible]),
  );
  const lift = useAnimatedStyle(() => ({
    transform: [{ translateY: float.get() }],
  }));
  const eyelids = useAnimatedStyle(() => ({
    transform: [{ scaleY: blink.get() }],
  }));
  if (!visible) return null;
  function open() {
    router.push("/help" as never);
  }
  return (
    <View pointerEvents="box-none" style={styles.position}>
      <MotionPressable
        accessibilityRole="button"
        accessibilityLabel="Ask Bao"
        onPress={open}
      >
        <Animated.View style={[styles.launcher, lift]}>
          <View style={styles.face} aria-hidden>
            <Image source={bao} style={styles.face} accessible={false} />
            {[15.7, 30].map((left) => (
              <Animated.View key={left} style={[styles.lid, { left }, eyelids]}>
                <View style={styles.smile} />
              </Animated.View>
            ))}
          </View>
        </Animated.View>
      </MotionPressable>
    </View>
  );
}
const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    position: {
      position: "absolute",
      right: 14,
      bottom: 12,
      alignItems: "flex-end",
      gap: 10,
      maxWidth: "90%",
      zIndex: 5,
    },
    launcher: {
      width: 60,
      height: 60,
      borderRadius: radius.circle,
      backgroundColor: colors.highlight,
      borderWidth: 2,
      borderColor: colors.panel,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: colors.night,
      shadowOffset: { width: 0, height: 5 },
      shadowRadius: 10,
      shadowOpacity: 0.2,
      elevation: 5,
    },
    face: { width: 56, height: 56 },
    lid: {
      position: "absolute",
      top: 27,
      width: 8,
      height: 6.2,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "#FFFEF5",
      borderRadius: 3,
    },
    smile: {
      width: 5,
      height: 3,
      borderTopWidth: 1.6,
      borderColor: "#223444",
      borderRadius: 4,
    },
  }),
);
