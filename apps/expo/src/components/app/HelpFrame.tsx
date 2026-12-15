import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";

import { createThemedStyles } from "~/providers/AppearanceProvider";
import { MotionPressable } from "./MotionPressable";
import { layout, radius } from "./theme";
import { Text } from "./Typography";

export function HelpFrame({
  children,
  title,
  subtitle,
  action,
  onBack,
}: {
  children: ReactNode;
  title: string;
  subtitle: string;
  action?: ReactNode;
  onBack?: () => void;
}) {
  const { styles, colors } = useStyles();
  const router = useRouter();
  return (
    <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.header}>
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={
              onBack ??
              (() => (router.canGoBack() ? router.back() : router.replace("/")))
            }
            contentStyle={styles.back}
          >
            <Feather
              name="arrow-left"
              size={20}
              color={colors.primary}
              aria-hidden
            />
          </MotionPressable>
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
          </View>
          {action}
        </View>
        {children}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    header: {
      width: "100%",
      maxWidth: layout.detail,
      alignSelf: "center",
      paddingHorizontal: 16,
      paddingVertical: 10,
      alignItems: "center",
      flexDirection: "row",
      gap: 12,
    },
    back: {
      width: 48,
      height: 48,
      borderRadius: radius.circle,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.panel,
    },
    copy: { flex: 1 },
    title: { fontSize: 19, fontWeight: "800", color: colors.text },
    subtitle: { fontSize: 12, color: colors.muted, marginTop: 2 },
  }),
);
