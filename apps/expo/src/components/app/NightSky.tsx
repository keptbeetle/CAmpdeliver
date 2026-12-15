import { StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";

import { palette, radius } from "./theme";

// All ornaments sit below the copy and ignore touch and accessibility focus.
export function NightSky({
  poster = false,
  wide = false,
}: {
  poster?: boolean;
  wide?: boolean;
}) {
  return (
    <View pointerEvents="none" aria-hidden style={styles.sky}>
      <View style={styles.eclipse} />
      <View style={[styles.hill, !poster && styles.smallHill]} />
      <View style={[styles.rise, !poster && styles.smallRise]} />
      <View style={[styles.stars, wide && styles.starsWide]}>
        <MaterialCommunityIcons
          name="star-four-points"
          size={wide ? 22 : 14}
          color={palette.highlight}
        />
        <MaterialCommunityIcons
          name="star-four-points"
          size={wide ? 12 : 8}
          color={palette.glow}
        />
      </View>
      {poster && (
        <>
          <View style={[styles.dots, wide && styles.dotsWide]}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={styles.dot} />
            ))}
          </View>
          <View style={[styles.orbit, wide && styles.orbitWide]}>
            <View style={styles.orbitInner}>
              <View style={styles.center} />
            </View>
          </View>
          <MaterialCommunityIcons
            name="creation"
            size={wide ? 34 : 22}
            color={palette.highlight}
            style={[styles.burst, wide && styles.burstWide]}
          />
          {wide && (
            <>
              <View style={styles.slash} />
              <View style={styles.dash} />
              <MaterialCommunityIcons
                name="plus"
                size={24}
                color={palette.highlight}
                style={styles.plus}
              />
            </>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sky: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
    backgroundColor: palette.indigo,
  },
  eclipse: {
    position: "absolute",
    top: "-75%",
    left: "-10%",
    height: "160%",
    width: "47%",
    borderRadius: radius.circle,
    backgroundColor: palette.midnight,
    transform: [{ rotate: "18deg" }],
  },
  hill: {
    position: "absolute",
    width: "57%",
    height: "113%",
    bottom: "-74%",
    right: "-11%",
    borderRadius: radius.circle,
    backgroundColor: palette.highlight,
    transform: [{ rotate: "-12deg" }],
  },
  rise: {
    position: "absolute",
    width: "40%",
    height: "144%",
    bottom: "-49%",
    right: "-19%",
    borderRadius: radius.circle,
    backgroundColor: palette.lilac,
    transform: [{ rotate: "23deg" }],
  },
  smallHill: { width: "49%", bottom: "-85%" },
  smallRise: { right: "-27%" },
  stars: {
    position: "absolute",
    left: "51%",
    top: "11%",
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 3,
  },
  starsWide: { left: "45%", top: "16%", gap: 10 },
  dots: {
    position: "absolute",
    right: "7%",
    top: "7%",
    flexDirection: "row",
    gap: 7,
  },
  dotsWide: { left: "43%", top: "38%", gap: 13 },
  dot: {
    width: 4,
    height: 4,
    borderRadius: radius.circle,
    backgroundColor: palette.lilac,
  },
  orbit: {
    position: "absolute",
    width: 74,
    height: 74,
    borderWidth: 6,
    borderRadius: radius.circle,
    borderColor: palette.glow,
    alignItems: "center",
    justifyContent: "center",
    bottom: -40,
    left: "47%",
  },
  orbitWide: {
    left: "40%",
    width: 144,
    height: 144,
    bottom: -74,
    borderWidth: 10,
  },
  orbitInner: {
    width: "76%",
    height: "76%",
    borderRadius: radius.circle,
    borderWidth: 6,
    borderColor: palette.lilac,
    alignItems: "center",
    justifyContent: "center",
  },
  center: {
    width: "54%",
    height: "54%",
    borderRadius: radius.circle,
    backgroundColor: palette.glow,
  },
  burst: { position: "absolute", bottom: 23, left: "47%", marginLeft: 26 },
  burstWide: { bottom: 52, left: "40%", marginLeft: 55 },
  slash: {
    position: "absolute",
    left: "34%",
    bottom: "25%",
    width: 42,
    height: 5,
    transform: [{ rotate: "-45deg" }],
    backgroundColor: palette.lilac,
  },
  dash: {
    position: "absolute",
    left: "53%",
    top: "28%",
    width: "7%",
    height: 4,
    backgroundColor: palette.glow,
  },
  plus: { position: "absolute", left: "51%", top: "55%" },
});
