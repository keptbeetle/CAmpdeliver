import { StyleSheet, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useAppearance, useAppTheme } from "~/providers/AppearanceProvider";
import { MotionPressable } from "./MotionPressable";
import { Text } from "./Typography";

const labels = { veg: "Veg", nonVeg: "Non-veg" } as const;
export type Diet = keyof typeof labels;
export function parseDiet(value: unknown): Diet | null {
  return value === "veg" || value === "nonVeg" ? value : null;
}
export function dietLabel(value: unknown) {
  const diet = parseDiet(value);
  return diet ? labels[diet] : "Unlabelled";
}
const tones = {
  light: { veg: ["#11683E", "#E2F8ED"], nonVeg: ["#A3311D", "#FFEBE4"] },
  dark: { veg: ["#7FE7AE", "#123F36"], nonVeg: ["#FFA693", "#492C32"] },
} as const;

function useTone(diet: Diet | null) {
  const { mode } = useAppearance();
  const { palette } = useAppTheme();
  return diet ? tones[mode][diet] : ([palette.muted, palette.soft] as const);
}

export function DietTag({
  value,
  pure = false,
  iconOnly = false,
}: {
  value: Diet | null;
  pure?: boolean;
  iconOnly?: boolean;
}) {
  const diet = parseDiet(value);
  const [ink, tint] = useTone(diet);
  const text = pure ? "Pure veg" : dietLabel(diet);
  return (
    <View
      accessible
      accessibilityLabel={text}
      style={[s.row, pure && [s.badge, { backgroundColor: tint }]]}
    >
      <View aria-hidden style={[s.mark, { borderColor: ink }]}>
        {diet === "veg" ? (
          <View style={[s.dot, { backgroundColor: ink }]} />
        ) : diet === "nonVeg" ? (
          <View style={[s.triangle, { borderBottomColor: ink }]} />
        ) : (
          <View style={[s.dash, { backgroundColor: ink }]} />
        )}
      </View>
      {!iconOnly && <Text style={[s.label, { color: ink }]}>{text}</Text>}
    </View>
  );
}

export function DietOptions({
  value,
  onChange,
  required = false,
  disabled = false,
  compact = false,
}: {
  value: Diet | null;
  onChange: (diet: Diet | null) => void;
  required?: boolean;
  disabled?: boolean;
  compact?: boolean;
}) {
  const { palette } = useAppTheme();
  const [ink, tint] = useTone(value);
  return (
    <View style={s.group}>
      {(["veg", "nonVeg"] as const).map((diet) => {
        const selected = diet === value;
        return (
          <MotionPressable
            key={diet}
            disabled={disabled}
            accessibilityRole={required ? "radio" : "checkbox"}
            aria-checked={selected}
            aria-disabled={disabled}
            accessibilityLabel={labels[diet]}
            accessibilityHint={
              required
                ? "Select the dish type"
                : "Tap again to clear the filter"
            }
            onPress={() => onChange(selected && !required ? null : diet)}
            contentStyle={[
              s.option,
              compact && s.compact,
              {
                backgroundColor: selected ? tint : palette.surface,
                borderColor: selected ? ink : palette.line,
              },
            ]}
          >
            <DietTag value={diet} />
            {selected && (
              <View style={[s.tick, { backgroundColor: ink }]}>
                <Feather
                  name="check"
                  size={12}
                  color={palette.surface}
                  aria-hidden
                />
              </View>
            )}
          </MotionPressable>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  group: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    flexWrap: "wrap",
  },
  tick: {
    position: "absolute",
    right: -1,
    top: 0,
    borderRadius: 9,
    width: 17,
    height: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  option: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 4,
  },
  compact: { paddingHorizontal: 9, minHeight: 50, borderRadius: 25 },
  row: { flexDirection: "row", alignItems: "center", gap: 5 },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 16,
  },
  label: { fontWeight: "700", fontSize: 12, lineHeight: 17 },
  mark: {
    width: 15,
    height: 15,
    borderWidth: 1.5,
    borderRadius: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  triangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderBottomWidth: 7,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    marginBottom: 1,
  },
  dash: { height: 2, width: 7 },
});
