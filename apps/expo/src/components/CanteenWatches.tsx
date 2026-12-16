import { Pressable, StyleSheet, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { createThemedStyles } from "~/providers/AppearanceProvider";
import { radius } from "./app/theme";
import { Text } from "./app/Typography";

export function CanteenWatches({
  canteens,
  selectedCanteenIds,
  disabled,
  toggleCanteen,
}: {
  canteens: { id: string; name: string }[];
  selectedCanteenIds: string[];
  disabled: boolean;
  toggleCanteen: (id: string) => void;
}) {
  const { styles, colors } = useStyles();
  return (
    <>
      <View style={styles.selectionHeader}>
        <Text style={styles.selectionLabel}>Canteens to watch</Text>
        <Text style={styles.selectionCount}>
          {selectedCanteenIds.length} selected
        </Text>
      </View>
      <View style={styles.canteens}>
        {canteens.map((canteen) => {
          const selected = selectedCanteenIds.includes(canteen.id);
          return (
            <Pressable
              key={canteen.id}
              accessibilityRole="checkbox"
              accessibilityLabel={canteen.name}
              aria-checked={selected}
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => toggleCanteen(canteen.id)}
              style={({ pressed }) => [
                styles.canteenChip,
                selected && styles.canteenChipSelected,
                pressed && styles.pressed,
              ]}
            >
              <Feather
                color={selected ? colors.primary : colors.faint}
                name={selected ? "check-circle" : "circle"}
                size={15}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.canteenName,
                  selected && styles.canteenNameSelected,
                ]}
              >
                {canteen.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}
const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    canteenChip: {
      alignItems: "center",
      backgroundColor: colors.bgElevated,
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: 7,
      minHeight: 48,
      paddingHorizontal: 11,
      paddingVertical: 9,
    },
    canteenChipSelected: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.border,
    },
    canteenName: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: "700",
      maxWidth: 150,
    },
    canteenNameSelected: {
      color: colors.primaryStrong,
    },
    canteens: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    pressed: {
      opacity: 0.74,
      transform: [{ scale: 0.99 }],
    },
    selectionCount: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: "800",
    },
    selectionHeader: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
    },
    selectionLabel: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.5,
      textTransform: "uppercase",
    },
  }),
);
