import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { useMemo } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { Feather } from "@expo/vector-icons";

import { Text } from "~/components/app/Typography";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { DeliveryArt } from "./DeliveryArt";
import { easeOut } from "./motion";
import { MotionPressable } from "./MotionPressable";
import { Skeleton, SkeletonBlock } from "./skeleton";
import { radius, statusLabels, statusTone } from "./theme";

export function MotionView({
  children,
  delay = 0,
  style,
}: {
  children: ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const enter = useMemo(
    () =>
      FadeInDown.duration(190)
        .easing(easeOut)
        .delay(delay)
        .reduceMotion(ReduceMotion.System),
    [delay],
  );
  return (
    <Animated.View entering={enter} style={style}>
      {children}
    </Animated.View>
  );
}

export function LoadingState({
  title = "Loading",
  copy,
}: {
  title?: string;
  copy?: string;
}) {
  const { styles } = useStyles();

  return (
    <MotionView style={[styles.stateCard, styles.loadingCard]}>
      <DeliveryArt pose="search" width={96} />
      <Skeleton label={title}>
        <View style={styles.loadingShape}>
          <SkeletonBlock height={12} width="65%" />
          <SkeletonBlock height={10} width="42%" />
        </View>
      </Skeleton>
      <Text style={styles.stateTitle}>{title}</Text>
      {copy ? <Text style={styles.stateCopy}>{copy}</Text> : null}
    </MotionView>
  );
}

export function EmptyState({
  icon,
  title,
  copy,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  copy: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { styles, colors } = useStyles();

  return (
    <MotionView style={styles.stateCard}>
      <View style={styles.stateIcon}>
        <Feather name={icon} color={colors.primary} size={22} aria-hidden />
      </View>
      <Text style={styles.stateTitle}>{title}</Text>
      <Text style={styles.stateCopy}>{copy}</Text>
      {actionLabel && onAction ? (
        <AppButton label={actionLabel} onPress={onAction} compact />
      ) : null}
    </MotionView>
  );
}

export function InlineNotice({
  icon = "info",
  title,
  copy,
  tone = "info",
}: {
  icon?: keyof typeof Feather.glyphMap;
  title: string;
  copy?: string;
  tone?: "info" | "success" | "caution" | "warning" | "danger";
}) {
  const { styles, colors } = useStyles();

  const toneStyle =
    tone === "success"
      ? styles.noticeSuccess
      : tone === "caution"
        ? styles.noticeCaution
        : tone === "warning"
          ? styles.noticeWarning
          : tone === "danger"
            ? styles.noticeDanger
            : styles.noticeInfo;
  const iconColor =
    tone === "success"
      ? colors.success
      : tone === "caution"
        ? colors.caution
        : tone === "warning"
          ? colors.warning
          : tone === "danger"
            ? colors.danger
            : colors.primary;

  return (
    <View style={[styles.notice, toneStyle]}>
      <Feather name={icon} color={iconColor} size={17} aria-hidden />
      <View style={styles.noticeCopy}>
        <Text style={styles.noticeTitle}>{title}</Text>
        {copy ? <Text style={styles.noticeText}>{copy}</Text> : null}
      </View>
    </View>
  );
}

export function SectionCard({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { styles } = useStyles();

  return <View style={[styles.sectionCard, style]}>{children}</View>;
}

export function StatusBadge({ status }: { status: string }) {
  const { styles, colors } = useStyles();

  const tone = statusTone(status, colors);
  return (
    <View
      style={[
        styles.statusBadge,
        {
          backgroundColor: tone.backgroundColor,
          borderColor: tone.borderColor,
        },
      ]}
    >
      <Text style={[styles.statusText, { color: tone.color }]}>
        {statusLabels[status] ?? status}
      </Text>
    </View>
  );
}

export function AppButton({
  label,
  onPress,
  icon,
  loading = false,
  disabled = false,
  tone = "primary",
  compact = false,
  testID,
}: {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Feather.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  tone?: "primary" | "secondary" | "quiet" | "warning" | "danger";
  compact?: boolean;
  testID?: string;
}) {
  const { styles, colors } = useStyles();

  const inactive = disabled || loading;
  const toneStyle =
    tone === "secondary"
      ? styles.buttonSecondary
      : tone === "quiet"
        ? styles.buttonQuiet
        : tone === "warning"
          ? styles.buttonWarning
          : tone === "danger"
            ? styles.buttonDanger
            : styles.buttonPrimary;
  const textStyle =
    tone === "primary" || tone === "danger"
      ? styles.buttonTextPrimary
      : styles.buttonTextSecondary;
  const iconColor =
    tone === "primary" || tone === "danger"
      ? colors.white
      : tone === "warning"
        ? colors.warning
        : colors.primaryStrong;

  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: loading, disabled: inactive }}
      testID={testID}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        compact && styles.compactWrap,
        !loading && disabled && styles.buttonDisabled,
        pressed && !inactive && styles.buttonPressed,
      ]}
      contentStyle={[styles.button, toneStyle, compact && styles.buttonCompact]}
    >
      {loading ? (
        <ActivityIndicator color={iconColor} size="small" />
      ) : icon ? (
        <Feather name={icon} color={iconColor} size={17} aria-hidden />
      ) : null}
      <Text style={[styles.buttonText, textStyle, { color: iconColor }]}>
        {label}
      </Text>
    </MotionPressable>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    button: {
      alignItems: "center",
      borderRadius: radius.circle,
      flexDirection: "row",
      gap: 8,
      justifyContent: "center",
      minHeight: 50,
      paddingHorizontal: 18,
    },
    compactWrap: { alignSelf: "center" },
    buttonCompact: {
      minHeight: 48,
      paddingHorizontal: 15,
    },
    buttonDanger: {
      backgroundColor: colors.dangerAction,
      borderColor: colors.danger,
      borderWidth: 1,
    },
    buttonDisabled: {
      opacity: 0.5,
    },
    buttonPressed: {
      opacity: 0.82,
    },
    buttonPrimary: {
      backgroundColor: colors.action,
      borderColor: colors.primary,
      borderWidth: 1,
    },
    buttonQuiet: {
      backgroundColor: "transparent",
      borderColor: colors.border,
      borderWidth: 1,
    },
    buttonSecondary: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.borderStrong,
      borderWidth: 1,
    },
    buttonText: {
      flexShrink: 1,
      textAlign: "center",
      fontSize: 14,
      fontWeight: "800",
    },
    buttonTextPrimary: {
      color: colors.white,
    },
    buttonTextSecondary: {
      color: colors.primaryStrong,
    },
    buttonWarning: {
      backgroundColor: colors.warningSoft,
      borderColor: "#F0C28F",
      borderWidth: 1,
    },
    notice: {
      borderRadius: radius.md,
      alignItems: "flex-start",
      borderWidth: 1,
      flexDirection: "row",
      gap: 10,
      padding: 13,
    },
    noticeCopy: {
      flex: 1,
    },
    noticeCaution: {
      backgroundColor: colors.cautionSoft,
      borderColor: "#E9D27D",
    },
    noticeDanger: {
      backgroundColor: colors.dangerSoft,
      borderColor: "#E9A8AF",
    },
    noticeInfo: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    noticeSuccess: {
      backgroundColor: colors.successSoft,
      borderColor: colors.primary,
    },
    noticeText: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 18,
      marginTop: 2,
    },
    noticeTitle: {
      color: colors.text,
      fontSize: 12,
      fontWeight: "800",
    },
    noticeWarning: {
      backgroundColor: colors.warningSoft,
      borderColor: "#F0C28F",
    },
    sectionCard: {
      borderRadius: radius.xl,
      backgroundColor: colors.panel,
      borderColor: colors.border,
      borderWidth: 1,
      padding: 16,
    },
    loadingCard: {
      alignSelf: "center",
      maxWidth: 420,
      width: "100%",
    },
    loadingShape: {
      alignItems: "center",
      gap: 8,
      width: 176,
    },
    stateCard: {
      borderRadius: radius.xl,
      alignItems: "center",
      backgroundColor: colors.panel,
      borderColor: colors.border,

      justifyContent: "center",
      minHeight: 190,
      padding: 26,
    },
    stateCopy: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 19,
      marginBottom: 14,
      marginTop: 6,
      maxWidth: 320,
      textAlign: "center",
    },
    stateIcon: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
      height: 44,
      justifyContent: "center",
      width: 44,
    },
    stateTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: "800",
      marginTop: 12,
      textAlign: "center",
    },
    statusBadge: {
      borderRadius: radius.circle,
      borderWidth: 1,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    statusText: {
      fontSize: 10,
      fontWeight: "800",
    },
  }),
);
