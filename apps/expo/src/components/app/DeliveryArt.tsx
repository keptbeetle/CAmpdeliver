import { useCallback } from "react";
import { Image, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useFocusEffect } from "expo-router";

import accept from "../../../assets/bao/accept.webp";
import bag from "../../../assets/bao/bag.webp";
import bowl from "../../../assets/bao/bowl.webp";
import campusWide from "../../../assets/bao/campus-wide.webp";
import campus from "../../../assets/bao/campus.webp";
import cancelled from "../../../assets/bao/cancel.webp";
import coin from "../../../assets/bao/coin.webp";
import confetti from "../../../assets/bao/confetti.webp";
import done from "../../../assets/bao/done.webp";
import food from "../../../assets/bao/food.webp";
import lens from "../../../assets/bao/lens.webp";
import near from "../../../assets/bao/near.webp";
import pay from "../../../assets/bao/pay.webp";
import phone from "../../../assets/bao/phone.webp";
import pickup from "../../../assets/bao/pickup.webp";
import pin from "../../../assets/bao/pin.webp";
import review from "../../../assets/bao/review.webp";
import ride from "../../../assets/bao/ride.webp";
import search from "../../../assets/bao/search.webp";
import sparkles from "../../../assets/bao/sparkles.webp";
import wave from "../../../assets/bao/wave.webp";
import { baoTint } from "./BaoPalette";
import { fillPhoto, isShortLandscape, palette } from "./theme";

const poses = {
  accept,
  cancelled,
  done,
  food,
  near,
  pay,
  pickup,
  review,
  ride,
  search,
  wave,
};
type Pose = keyof typeof poses;
const propsByPose: Partial<Record<Pose, number>> = {
  search: lens,
  accept: phone,
  pickup: bag,
  food: bowl,
  near: pin,
  pay: coin,
};
const orderPoses: Record<string, Pose> = {
  BROADCASTED: "search",
  ACCEPTED: "accept",
  ITEM_AVAILABLE: "food",
  PREPARING: "food",
  PURCHASED: "pickup",
  ON_THE_WAY: "ride",
  NEAR_YOU: "near",
  PAYMENT_DUE: "pay",
  DELIVERED: "done",
  COMPLETED: "done",
  CANCELLED: "cancelled",
  FAILED: "review",
};
export function orderPose(status: string) {
  return orderPoses[status] ?? "wave";
}

// Use a single, finite clock for each entrance so polling never restarts the animation.
function useEntrance(pose: Pose) {
  const reduced = useReducedMotion();
  const time = useSharedValue(1);
  useFocusEffect(
    useCallback(() => {
      if (reduced) {
        time.set(1);
        return;
      }
      const duration =
        pose === "ride" || pose === "search"
          ? 3800
          : pose === "done"
            ? 2100
            : 1500;
      time.set(0);
      time.set(withTiming(1, { duration, easing: Easing.linear }));
      return () => cancelAnimation(time);
    }, [time, pose, reduced]),
  );
  return time;
}

export function BaoThumbnail({
  pose,
  size = 58,
}: {
  pose: Pose;
  size?: number;
}) {
  const prop = propsByPose[pose];
  return (
    <View
      aria-hidden
      pointerEvents="none"
      style={[baoTint, { width: size, height: size * 0.82 }]}
    >
      <Image
        source={poses[pose]}
        accessible={false}
        style={fillPhoto}
        resizeMode="contain"
      />
      {prop ? (
        <Image
          source={prop}
          accessible={false}
          style={fillPhoto}
          resizeMode="contain"
        />
      ) : null}
    </View>
  );
}

export function DeliveryArt({
  pose,
  width,
  scene,
}: {
  pose: Pose;
  width: number;
  scene?: number;
}) {
  const time = useEntrance(pose);
  const prop = propsByPose[pose];
  const quiet = pose === "cancelled" || pose === "review";
  const riding = pose === "ride";
  const body = useAnimatedStyle(() => {
    const t = time.get();
    const remaining = 1 - t;
    const enter = Math.pow(Math.max(0, 1 - t * (riding ? 3 : 5)), 3);
    const wave = Math.sin(t * Math.PI * (riding ? 14 : 4)) * remaining;
    const jump =
      quiet || pose === "search"
        ? 0
        : Math.abs(wave) * (pose === "done" ? 0.16 : riding ? 0.022 : 0.07);
    return {
      opacity: 1 - enter,
      transform: [
        { translateX: riding ? -width * (enter * 0.65 + remaining * 0.09) : 0 },
        { translateY: width * (enter * 0.06 - jump) },
        {
          rotate:
            (quiet ? 0 : wave * (pose === "search" ? 6 : riding ? 1.8 : 5)) +
            "deg",
        },
        { scale: 1 - enter * 0.09 },
      ],
    };
  });
  const accessory = useAnimatedStyle(() => {
    const t = time.get();
    const swing = Math.sin(t * Math.PI * 6) * (1 - t);
    const lift = Math.abs(swing);
    switch (pose) {
      case "search":
        return {
          transform: [
            { translateX: width * 0.09 * swing },
            { translateY: -width * 0.06 * lift },
            { rotate: swing * 10 + "deg" },
          ],
        };
      case "accept":
        return { transform: [{ rotate: swing * 7 + "deg" }] };
      case "pay":
        return {
          transform: [
            { translateY: -width * 0.16 * lift },
            { rotate: swing * 9 + "deg" },
          ],
        };
      case "near":
        return { transform: [{ translateY: -width * 0.1 * lift }] };
      default:
        return {
          transform: [
            { translateY: -width * 0.05 * lift },
            { rotate: swing * 3 + "deg" },
          ],
        };
    }
  });
  const scenery = useAnimatedStyle(() => ({
    transform: [{ translateX: riding ? (1 - time.get()) * 24 : 0 }],
  }));
  const accents = useAnimatedStyle(() => {
    const t = time.get();
    const burst = pose === "done";
    return {
      opacity: burst
        ? Math.sin(Math.PI * t)
        : 0.7 + 0.3 * Math.cos(t * 6 * Math.PI),
      transform: [
        { translateY: burst ? width * (t * t - 0.5 * t) * 0.35 : 0 },
        {
          scale: burst
            ? 0.6 + 0.7 * Math.min(1, t * 3)
            : 1 + 0.09 * Math.sin(t * Math.PI * 4),
        },
      ],
    };
  });
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[
        styles.stage,
        baoTint,
        { height: width * 0.82 },
        !scene && { width },
      ]}
    >
      {scene ? (
        <Animated.View style={[styles.scenery, scenery]}>
          <Image source={scene} resizeMode="stretch" style={fillPhoto} />
        </Animated.View>
      ) : null}
      <View style={{ height: "100%", width }}>
        {scene ? <View style={styles.shadow} /> : null}
        <Animated.View
          testID={"delivery-art-" + pose}
          style={[StyleSheet.absoluteFill, body]}
        >
          <Image source={poses[pose]} style={fillPhoto} resizeMode="contain" />
          {prop ? (
            <Animated.View style={[StyleSheet.absoluteFill, accessory]}>
              <Image source={prop} style={fillPhoto} resizeMode="contain" />
            </Animated.View>
          ) : null}
        </Animated.View>
        {!quiet ? (
          <Animated.View style={[StyleSheet.absoluteFill, accents]}>
            <Image
              source={pose === "done" ? confetti : sparkles}
              style={fillPhoto}
              resizeMode="contain"
            />
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

export function useSceneWidth() {
  const { width, height } = useWindowDimensions();
  return isShortLandscape(width, height)
    ? 138
    : Math.max(116, Math.min(194, (width - 36) * 0.43));
}

export function OrderScene({ status }: { status: string }) {
  const width = useSceneWidth();
  const window = useWindowDimensions();
  const wide = window.width >= 550;
  return (
    <DeliveryArt
      pose={orderPose(status)}
      width={width}
      scene={wide ? campusWide : campus}
    />
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: "center", overflow: "hidden" },
  scenery: { ...StyleSheet.absoluteFillObject, left: -26, right: -8 },
  shadow: {
    position: "absolute",
    left: "11%",
    bottom: "6%",
    width: "78%",
    height: "7%",
    borderRadius: "50%",
    backgroundColor: palette.primary,
    opacity: 0.19,
  },
});
