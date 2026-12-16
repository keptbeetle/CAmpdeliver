import { StyleSheet, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";

import { useAppTheme } from "~/providers/AppearanceProvider";

// The enclosing pressable supplies the label, checked state and touch target.
export function SwitchTrack({
  checked,
  trackColor,
}: {
  checked: boolean | null;
  trackColor?: string;
}) {
  const { colors } = useAppTheme();
  const thumb = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: withTiming(checked === null ? 10 : checked ? 20 : 0, {
          duration: 170,
          reduceMotion: ReduceMotion.System,
        }),
      },
    ],
  }));
  return (
    <View
      aria-hidden
      style={[
        styles.track,
        {
          backgroundColor:
            trackColor ?? (checked ? colors.action : colors.borderStrong),
        },
      ]}
    >
      <Animated.View
        style={[styles.thumb, { backgroundColor: colors.white }, thumb]}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  track: { width: 46, height: 26, padding: 3, borderRadius: 13 },
  thumb: { width: 20, height: 20, borderRadius: 10 },
});
