import { useEffect, useSyncExternalStore } from "react";
import { Modal, Platform, ScrollView, StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { Text } from "~/components/app/Typography";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import {
  getAppDialog,
  resolveAppDialog,
  subscribeToAppDialogs,
} from "~/utils/dialog";
import { BaoThumbnail } from "./DeliveryArt";
import { cssEaseOut } from "./motion";
import { layout, radius, shadow } from "./theme";
import { AppButton } from "./ui";

const entranceDuration = 200;
const enter = {
  animationName: {
    from: { opacity: 0, transform: [{ translateY: 8 }, { scale: 0.97 }] },
    to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
  },
  animationDuration: `${entranceDuration}ms` as const,
  animationTimingFunction: cssEaseOut,
};
const noDialog = () => null;

export function AppDialogHost() {
  const { styles, colors } = useStyles();

  const dialog = useSyncExternalStore(
    subscribeToAppDialogs,
    getAppDialog,
    noDialog,
  );
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();

  useEffect(() => {
    if (Platform.OS !== "web" || !dialog) return;

    // The animated card can be hidden when the modal's focus trap first opens.
    const timer = setTimeout(
      () => {
        const card = document.getElementById("app-dialog-title")?.parentElement;
        if (card?.contains(document.activeElement) === false) {
          card.querySelector("button")?.focus();
        }
      },
      reduced ? 0 : entranceDuration + 32,
    );
    return () => clearTimeout(timer);
  }, [dialog, reduced]);

  if (!dialog) return null;

  const confirmation = "onConfirm" in dialog ? dialog : null;
  const destructive = confirmation?.destructive === true;
  const dismiss = () => resolveAppDialog(dialog);

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={dismiss}
      aria-labelledby="app-dialog-title"
      aria-describedby={dialog.message ? "app-dialog-message" : undefined}
    >
      <ScrollView
        style={styles.overlay}
        contentContainerStyle={[
          styles.center,
          {
            paddingTop: insets.top + layout.gutter,
            paddingBottom: insets.bottom + layout.gutter,
          },
        ]}
        keyboardShouldPersistTaps="always"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          accessibilityViewIsModal
          style={[styles.card, !reduced && enter]}
        >
          {confirmation?.illustration ? (
            <BaoThumbnail pose={confirmation.illustration} size={82} />
          ) : (
            <View style={[styles.icon, destructive && styles.iconDanger]}>
              <Feather
                aria-hidden
                name={
                  destructive
                    ? "alert-circle"
                    : confirmation
                      ? "check-circle"
                      : "info"
                }
                size={22}
                color={destructive ? colors.danger : colors.primary}
              />
            </View>
          )}
          <Text
            accessibilityRole="header"
            nativeID="app-dialog-title"
            style={styles.title}
          >
            {dialog.title}
          </Text>
          {dialog.message ? (
            <Text nativeID="app-dialog-message" style={styles.message}>
              {dialog.message}
            </Text>
          ) : null}
          <View style={styles.actions}>
            {confirmation ? (
              <>
                <View style={styles.action}>
                  <AppButton
                    label={confirmation.cancelLabel ?? "Cancel"}
                    tone="secondary"
                    onPress={dismiss}
                  />
                </View>
                <View style={styles.action}>
                  <AppButton
                    label={confirmation.confirmLabel}
                    tone={destructive ? "danger" : "primary"}
                    onPress={() => resolveAppDialog(dialog, true)}
                  />
                </View>
              </>
            ) : (
              <View style={styles.action}>
                <AppButton label="OK" onPress={dismiss} />
              </View>
            )}
          </View>
        </Animated.View>
      </ScrollView>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    action: { flexBasis: 130, flexGrow: 1 },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 20 },
    card: {
      backgroundColor: colors.bgElevated,
      borderColor: colors.border,
      borderRadius: radius.xl,
      borderWidth: 1,
      gap: 8,
      maxWidth: 432,
      padding: 20,
      width: "100%",
      ...shadow,
    },
    center: {
      alignItems: "center",
      flexGrow: 1,
      justifyContent: "center",
      paddingHorizontal: layout.gutter,
    },
    icon: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
      height: 44,
      justifyContent: "center",
      marginBottom: 4,
      width: 44,
    },
    iconDanger: { backgroundColor: colors.dangerSoft },
    message: { color: colors.muted, fontSize: 14, lineHeight: 21 },
    overlay: { backgroundColor: colors.overlay, flex: 1 },
    title: { color: colors.text, fontSize: 20, fontWeight: "900" },
  }),
);
