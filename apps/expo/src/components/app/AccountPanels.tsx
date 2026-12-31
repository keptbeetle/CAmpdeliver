import type { PropsWithChildren } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { createThemedStyles } from "~/providers/AppearanceProvider";
import { MotionPressable } from "./MotionPressable";
import { layout, radius } from "./theme";
import { Text } from "./Typography";
import { MotionView } from "./ui";

export function AccountScroll({ children }: PropsWithChildren) {
  const { styles } = useAccountStyles();
  const { bottom } = useSafeAreaInsets();
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.list, { paddingBottom: bottom + 28 }]}
    >
      <MotionView style={styles.stack}>{children}</MotionView>
    </ScrollView>
  );
}

export function Disclosure({
  title,
  open,
  toggle,
  children,
}: PropsWithChildren<{ title: string; open: boolean; toggle: () => void }>) {
  const { styles, colors } = useAccountStyles();
  return (
    <View style={styles.surface}>
      <MotionPressable
        feedback="highlight"
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        onPress={toggle}
        contentStyle={styles.disclosure}
      >
        <Text style={[styles.label, styles.flex]}>{title}</Text>
        <Feather
          color={colors.primary}
          size={18}
          name={open ? "chevron-up" : "chevron-down"}
          aria-hidden
        />
      </MotionPressable>
      {open && <MotionView style={styles.detail}>{children}</MotionView>}
    </View>
  );
}

export const useAccountStyles = createThemedStyles(({ colors, palette }) =>
  StyleSheet.create({
    list: {
      width: "100%",
      maxWidth: layout.detail,
      alignSelf: "center",
      padding: 16,
    },
    stack: { gap: 12 },
    surface: {
      backgroundColor: colors.panel,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
    },
    card: {
      backgroundColor: colors.panel,
      borderRadius: radius.lg,
      padding: 16,
      gap: 10,
      borderWidth: 1,
      borderColor: colors.border,
    },
    hero: {
      backgroundColor: palette.hero,
      borderRadius: radius.xl,
      padding: 16,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    row: { flexDirection: "row", alignItems: "center", gap: 10 },
    flex: { flex: 1, minWidth: 0, gap: 5 },
    title: {
      fontSize: 17,
      lineHeight: 24,
      fontWeight: "800",
      color: colors.text,
    },
    label: {
      fontSize: 14,
      lineHeight: 21,
      fontWeight: "700",
      color: colors.text,
    },
    copy: { fontSize: 14, lineHeight: 22, color: colors.text },
    muted: { fontSize: 13, lineHeight: 20, color: colors.muted },
    accent: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.primary,
      fontWeight: "800",
    },
    field: {
      fontSize: 15,
      minHeight: 50,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      backgroundColor: colors.bg,
      padding: 13,
      color: colors.text,
    },
    focused: { borderColor: colors.primary },
    invalid: { borderColor: colors.danger },
    error: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.danger,
      fontWeight: "600",
    },
    disclosure: {
      padding: 16,
      minHeight: 56,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    detail: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  }),
);
