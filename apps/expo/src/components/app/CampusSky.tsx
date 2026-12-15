import { StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { createThemedStyles } from "~/providers/AppearanceProvider";
import { radius } from "./theme";

// Keep the left side quiet for the heading, including at larger font scales.
export function CampusSky({
  poster = false,
  wide = false,
}: {
  poster?: boolean;
  wide?: boolean;
}) {
  const { styles, palette } = useStyles();
  return (
    <View pointerEvents="none" aria-hidden style={styles.sky}>
      <View style={styles.sweep} />
      <View style={styles.ribbon} />
      <View style={styles.hill} />
      <View style={styles.crest} />
      <View
        style={[styles.sun, poster && styles.posterSun, wide && styles.wideSun]}
      />
      <View style={[styles.cloud, wide && styles.wideCloud]}>
        <View style={styles.puff} />
        <View style={styles.smallPuff} />
      </View>
      {poster && (
        <>
          <MaterialCommunityIcons
            name="star-four-points"
            size={wide ? 26 : 16}
            color={palette.highlight}
            style={styles.spark}
          />
          <MaterialCommunityIcons
            name="star-four-points"
            size={wide ? 16 : 10}
            color={palette.cloud}
            style={styles.glint}
          />
        </>
      )}
    </View>
  );
}

const useStyles = createThemedStyles(({ palette }) =>
  StyleSheet.create({
    sky: {
      ...StyleSheet.absoluteFillObject,
      overflow: "hidden",
      backgroundColor: palette.hero,
    },
    sweep: {
      position: "absolute",
      backgroundColor: palette.haze,
      borderRadius: radius.circle,
      width: "102%",
      height: "190%",
      top: "-45%",
      left: "-40%",
      transform: [{ rotate: "26deg" }],
    },
    ribbon: {
      position: "absolute",
      backgroundColor: palette.sky,
      borderRadius: radius.circle,
      width: "110%",
      height: "185%",
      top: "-39%",
      left: "-55%",
      transform: [{ rotate: "26deg" }],
    },
    hill: {
      position: "absolute",
      width: "88%",
      height: "66%",
      bottom: "-48%",
      right: "-19%",
      transform: [{ rotate: "-12deg" }],
      borderRadius: radius.circle,
      backgroundColor: palette.cloud,
    },
    crest: {
      position: "absolute",
      width: "86%",
      height: "66%",
      bottom: "-54%",
      right: "-18%",
      transform: [{ rotate: "-12deg" }],
      borderRadius: radius.circle,
      backgroundColor: palette.horizon,
    },
    sun: {
      position: "absolute",
      backgroundColor: palette.highlight,
      borderRadius: radius.circle,
      width: 32,
      height: 32,
      right: "7%",
      top: "9%",
    },
    posterSun: { width: 48, height: 48, top: "6%", right: "10%" },
    wideSun: { width: 84, height: 84, right: "18%" },
    cloud: {
      position: "absolute",
      width: 45,
      height: 10,
      right: "4%",
      top: "24%",
      backgroundColor: palette.cloud,
      borderRadius: radius.circle,
    },
    wideCloud: { transform: [{ scale: 1.65 }], right: "15%" },
    puff: {
      position: "absolute",
      bottom: 0,
      left: 7,
      width: 22,
      height: 22,
      borderRadius: radius.circle,
      backgroundColor: palette.cloud,
    },
    smallPuff: {
      position: "absolute",
      bottom: 0,
      right: 6,
      width: 16,
      height: 16,
      borderRadius: radius.circle,
      backgroundColor: palette.cloud,
    },
    spark: { position: "absolute", top: "14%", left: "57%" },
    glint: { position: "absolute", top: "11%", left: "61%" },
  }),
);
