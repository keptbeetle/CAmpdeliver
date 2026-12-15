import type { KeyboardEvent, ReactNode } from "react";
import type { TextInputProps } from "react-native";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { MotionPressable } from "~/components/app/MotionPressable";
import { Skeleton, SkeletonBlock } from "~/components/app/skeleton";
import { radius } from "~/components/app/theme";
import { Text, TextInput } from "~/components/app/Typography";
import { createThemedStyles } from "~/providers/AppearanceProvider";

export function AdminScreenHeader({
  title,
  subtitle,
  icon,
  onBack,
}: {
  title: string;
  subtitle: string;
  icon: keyof typeof Feather.glyphMap;
  onBack: () => void;
}) {
  const { styles, colors } = useStyles();

  return (
    <View style={styles.header}>
      <MotionPressable
        accessibilityLabel="Go back"
        accessibilityRole="button"
        onPress={onBack}
        contentStyle={styles.iconButton}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Feather name="arrow-left" size={20} color={colors.text} />
      </MotionPressable>
      <View style={styles.headerCopy}>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          {title}
        </Text>
        <Text style={styles.headerSubtitle}>{subtitle}</Text>
      </View>
      <View style={styles.adminBadge}>
        <Feather name={icon} size={13} color={colors.primaryStrong} />
        <Text style={styles.adminBadgeText}>ADMIN</Text>
      </View>
    </View>
  );
}

export function AdminField({
  label,
  helper,
  ...props
}: TextInputProps & { label: string; helper?: string }) {
  const { styles, colors } = useStyles();

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.faint}
        selectionColor={colors.primary}
        {...props}
        style={[
          styles.input,
          props.editable === false && styles.inputReadonly,
          props.style,
        ]}
      />
      {helper ? <Text style={styles.helper}>{helper}</Text> : null}
    </View>
  );
}

export function AdminSwitchRow({
  label,
  helper,
  value,
  onValueChange,
  disabled = false,
}: {
  label: string;
  helper: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const { styles } = useStyles();

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={helper}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      {...(Platform.OS === "web" && {
        onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
          if (event.key !== " ") return;
          event.preventDefault();
          if (!event.repeat && !disabled) onValueChange(!value);
        },
      })}
      style={({ pressed }) => [
        styles.switchRow,
        pressed && styles.pressed,
        disabled && styles.switchDisabled,
      ]}
    >
      <View style={styles.switchCopy}>
        <Text style={styles.switchLabel}>{label}</Text>
        <Text style={styles.switchHelper}>{helper}</Text>
      </View>
      <View
        aria-hidden
        style={[styles.switchTrack, value && styles.switchTrackOn]}
      >
        <View style={styles.switchThumb} />
      </View>
    </Pressable>
  );
}

export function AdminSectionTitle({
  icon,
  title,
  copy,
  action,
}: {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  copy?: string;
  action?: ReactNode;
}) {
  const { styles, colors } = useStyles();

  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionIcon}>
        <Feather name={icon} size={17} color={colors.primaryStrong} />
      </View>
      <View style={styles.sectionCopy}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </Text>
        {copy ? <Text style={styles.sectionSubtitle}>{copy}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function AdminEntityCard({
  icon,
  title,
  meta,
  active,
  selected,
  onPress,
}: {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  meta: string;
  active: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const { styles, colors } = useStyles();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.entityCard,
        selected && styles.entityCardSelected,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.entityIcon, selected && styles.entityIconSelected]}>
        <Feather
          name={icon}
          size={17}
          color={selected ? colors.white : colors.primaryStrong}
        />
      </View>
      <View style={styles.entityCopy}>
        <Text style={styles.entityTitle}>{title}</Text>
        <Text style={styles.entityMeta}>{meta}</Text>
      </View>
      <View
        style={[
          styles.statusDot,
          { backgroundColor: active ? colors.success : colors.faint },
        ]}
      />
    </Pressable>
  );
}

export function AdminListSkeleton({ label }: { label: string }) {
  const { styles } = useStyles();

  return (
    <Skeleton label={label}>
      <View style={styles.listPlaceholder}>
        {[0, 1].map((index) => (
          <View key={index} style={styles.entityCard}>
            <SkeletonBlock height={38} width={38} />
            <View style={[styles.entityCopy, styles.listPlaceholder]}>
              <SkeletonBlock height={14} width="62%" />
              <SkeletonBlock height={10} width="84%" />
            </View>
          </View>
        ))}
      </View>
    </Skeleton>
  );
}

const useStyles = createThemedStyles(({ colors, palette }) =>
  StyleSheet.create({
    adminBadge: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderColor: colors.borderStrong,
      borderRadius: radius.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 7,
    },
    adminBadgeText: {
      color: colors.primaryStrong,
      fontSize: 10,
      fontWeight: "900",
      letterSpacing: 0.6,
    },
    entityCard: {
      alignItems: "center",
      backgroundColor: colors.panel,
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: 10,
      minHeight: 64,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    entityCardSelected: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    entityCopy: {
      flex: 1,
      minWidth: 0,
    },
    entityIcon: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
      height: 38,
      justifyContent: "center",
      width: 38,
    },
    entityIconSelected: {
      backgroundColor: colors.action,
    },
    entityMeta: {
      color: colors.muted,
      fontSize: 11,
      marginTop: 2,
    },
    entityTitle: {
      color: colors.text,
      fontSize: 14,
      fontWeight: "900",
    },
    field: {
      gap: 6,
    },
    header: {
      borderBottomLeftRadius: radius.xl,
      borderBottomRightRadius: radius.xl,
      alignItems: "center",
      backgroundColor: palette.hero,
      borderBottomColor: colors.border,
      borderBottomWidth: 1,
      flexDirection: "row",
      gap: 11,
      minHeight: 70,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    headerCopy: {
      flex: 1,
      minWidth: 0,
    },
    headerSubtitle: {
      color: colors.muted,
      fontSize: 12,
      marginTop: 2,
    },
    headerTitle: {
      color: colors.text,
      fontSize: 18,
      fontWeight: "900",
    },
    helper: {
      color: colors.faint,
      fontSize: 10,
      lineHeight: 15,
    },
    iconButton: {
      alignItems: "center",
      backgroundColor: colors.panel,
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    input: {
      backgroundColor: colors.panel,
      borderColor: colors.borderStrong,
      borderRadius: radius.md,
      borderWidth: 1,
      color: colors.text,
      fontSize: 14,
      minHeight: 48,
      paddingHorizontal: 13,
      paddingVertical: 10,
    },
    inputReadonly: {
      backgroundColor: colors.bgElevated,
      color: colors.muted,
    },
    label: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: "900",
      letterSpacing: 0.3,
      textTransform: "uppercase",
    },
    listPlaceholder: { gap: 8 },
    pressed: {
      opacity: 0.82,
    },
    sectionCopy: {
      flex: 1,
      minWidth: 0,
    },
    sectionHeader: {
      alignItems: "center",
      flexDirection: "row",
      gap: 10,
    },
    sectionIcon: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
      height: 38,
      justifyContent: "center",
      width: 38,
    },
    sectionSubtitle: {
      color: colors.muted,
      fontSize: 11,
      lineHeight: 16,
      marginTop: 2,
    },
    sectionTitle: {
      color: colors.text,
      fontSize: 15,
      fontWeight: "900",
    },
    statusDot: {
      borderRadius: radius.md,
      height: 9,
      width: 9,
    },
    switchCopy: {
      flex: 1,
      paddingRight: 14,
    },
    switchDisabled: { opacity: 0.6 },
    switchThumb: {
      backgroundColor: colors.white,
      borderRadius: radius.md,
      height: 18,
      width: 18,
    },
    switchTrack: {
      backgroundColor: colors.muted,
      borderRadius: radius.md,
      flexDirection: "row",
      padding: 3,
      width: 44,
    },
    switchTrackOn: {
      backgroundColor: colors.action,
      justifyContent: "flex-end",
    },
    switchHelper: {
      color: colors.muted,
      fontSize: 11,
      lineHeight: 16,
      marginTop: 2,
    },
    switchLabel: {
      color: colors.text,
      fontSize: 13,
      fontWeight: "900",
    },
    switchRow: {
      alignItems: "center",
      backgroundColor: colors.bgElevated,
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      flexDirection: "row",
      minHeight: 68,
      paddingHorizontal: 13,
      paddingVertical: 10,
    },
  }),
);
