import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery } from "@tanstack/react-query";

import { reconcileQuestGeofenceIdentity } from "~/background/quest-geofence-task";
import { reconcileQuestPresenceIdentity } from "~/background/quest-presence-task";
import { Text } from "~/components/app/Typography";
import { useCart } from "~/components/cart/CartContext";
import { useCampusPoint } from "~/hooks/use-campus-point";
import {
  createThemedStyles,
  useAppearance,
} from "~/providers/AppearanceProvider";
import { useInbox } from "~/providers/InboxProvider";
import { trpc } from "~/utils/api";
import { supabase } from "~/utils/auth";
import { confirmAppAction } from "~/utils/dialog";
import { BaoThumbnail } from "./DeliveryArt";
import { badgeReveal, cssEaseOut } from "./motion";
import { MotionPressable } from "./MotionPressable";
import { SwitchTrack } from "./SwitchTrack";
import { layout, radius } from "./theme";

const release = (Constants.expoConfig?.version?.trim() ?? "1").replace(
  /\.0\.0$/,
  "",
);
const drawerEnter = {
  animationName: {
    from: { transform: [{ translateX: 32 }], opacity: 0 },
    to: { transform: [{ translateX: 0 }], opacity: 1 },
  },
  animationDuration: "220ms" as const,
  animationTimingFunction: cssEaseOut,
};

interface ShellHeaderProps {
  title?: string;
  children?: React.ReactNode;
  subtitle?: string;
  storefront?: boolean;
}

export function ShellHeader({
  title = "CampDeliver",
  children,
  subtitle,
  storefront = false,
}: ShellHeaderProps) {
  const { colors, styles } = useStyles();

  const { fix, labelFor, retry } = useCampusPoint(storefront, false);
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { totalItems } = useCart();
  const { data: profile } = useQuery({
    ...trpc.auth.getMyProfile.queryOptions(),
    retry: false,
  });
  const { mutateAsync: clearPushToken } = useMutation(
    trpc.auth.clearPushToken.mutationOptions(),
  );

  const { unread } = useInbox();
  const { mode, toggle } = useAppearance();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < (storefront ? 360 : 340);
  const initial = profile?.name[0]?.toUpperCase() ?? "C";
  const isAdmin = profile?.role === "ADMIN";
  const primary = colors.primary;

  const closeAndGo = (path: string) => {
    setOpen(false);
    router.push(path as never);
  };

  const performSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      // Stop local monitoring before any network-dependent sign-out work.
      await reconcileQuestPresenceIdentity(null);
      await reconcileQuestGeofenceIdentity(null);
      await clearPushToken().catch((error: unknown) =>
        console.warn("Unable to unregister push notifications:", error),
      );
      setOpen(false);
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
    } finally {
      setSigningOut(false);
    }
  };

  const requestSignOut = () => {
    confirmAppAction({
      title: "Sign out of CAmpDeliver?",
      message: "You can sign back in with your phone number and password.",
      cancelLabel: "Stay signed in",
      confirmLabel: "Sign out",
      onConfirm: () => void performSignOut(),
    });
  };

  return (
    <>
      <View style={styles.headerSurface}>
        <View style={[styles.header, width < 385 && styles.narrowHeader]}>
          <View style={styles.brandRow}>
            {!compact ? (
              <View style={styles.logo}>
                <BaoThumbnail pose="wave" size={43} />
              </View>
            ) : null}
            <View style={styles.titleWrap}>
              <Text
                accessibilityRole="header"
                numberOfLines={1}
                style={[styles.title, storefront && styles.wordmark]}
              >
                {title}
              </Text>
              {storefront ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityHint="Check your current location again"
                  hitSlop={8}
                  onPress={retry}
                  style={styles.campusLocation}
                >
                  <Feather
                    name="map-pin"
                    size={12}
                    color={colors.accent}
                    aria-hidden
                  />
                  <Text
                    numberOfLines={2}
                    style={[styles.subtitle, styles.campusName]}
                  >
                    {!fix
                      ? "Locating…"
                      : fix.status === "inside"
                        ? labelFor(fix.point)
                        : fix.status === "outside"
                          ? "Outside campus"
                          : fix.status === "denied"
                            ? "Campus delivery"
                            : "Retry location"}
                  </Text>
                </Pressable>
              ) : subtitle ? (
                <Text numberOfLines={2} style={styles.subtitle}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </View>

          {children}
          <View style={styles.actions}>
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel={
                unread ? `Notifications, ${unread} unread` : "Notifications"
              }
              accessibilityLiveRegion="polite"
              onPress={() => router.push("/notifications")}
              contentStyle={styles.iconButton}
            >
              <Feather name="bell" size={21} color={primary} aria-hidden />
              {unread > 0 ? (
                <Animated.View
                  key={unread}
                  aria-hidden
                  style={[
                    styles.cartBadge,
                    styles.unreadBadge,
                    !reduceMotion && badgeReveal,
                  ]}
                >
                  <Text style={styles.cartBadgeText}>{unread}</Text>
                </Animated.View>
              ) : null}
            </MotionPressable>
            {storefront ? (
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel={
                  totalItems
                    ? `Open cart, ${totalItems} ${totalItems === 1 ? "item" : "items"}`
                    : "Open cart"
                }
                onPress={() => router.push("/checkout")}
                contentStyle={styles.iconButton}
              >
                <Feather
                  name="shopping-bag"
                  size={20}
                  color={primary}
                  aria-hidden
                />
                {totalItems > 0 ? (
                  <Animated.View
                    key={totalItems}
                    aria-hidden
                    style={[styles.cartBadge, !reduceMotion && badgeReveal]}
                  >
                    <Text style={styles.cartBadgeText}>
                      {totalItems > 99 ? "99+" : totalItems}
                    </Text>
                  </Animated.View>
                ) : null}
              </MotionPressable>
            ) : null}
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel="Open account menu"
              onPress={() => setOpen(true)}
              contentStyle={styles.avatarButton}
            >
              <Text style={styles.avatarText}>{initial}</Text>
            </MotionPressable>
          </View>
        </View>
      </View>

      <Modal
        visible={open}
        animationType={reduceMotion ? "none" : "fade"}
        transparent
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close account menu"
            style={styles.backdrop}
            onPress={() => setOpen(false)}
          />
          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.drawer,
              !reduceMotion && drawerEnter,
              {
                paddingTop: Math.max(20, insets.top + 12),
                paddingBottom: Math.max(20, insets.bottom + 12),
              },
            ]}
          >
            <ScrollView
              contentContainerStyle={styles.drawerContent}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.drawerHeader}>
                <View>
                  <Text style={styles.drawerKicker}>Account</Text>
                  <Text style={styles.drawerTitle}>Campus dashboard</Text>
                </View>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel="Close account menu"
                  onPress={() => setOpen(false)}
                  contentStyle={styles.iconButton}
                >
                  <Feather name="x" size={20} color={colors.text} />
                </MotionPressable>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  "Edit profile, " + (profile?.name ?? "Campus Student")
                }
                onPress={() => closeAndGo("/profile")}
                style={({ pressed }) => [
                  styles.profileCard,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.profileAvatar}>
                  <Text style={styles.profileAvatarText}>{initial}</Text>
                </View>
                <View style={styles.profileCopy}>
                  <Text numberOfLines={1} style={styles.profileName}>
                    {profile?.name ?? "Campus Student"}
                  </Text>
                  <Text numberOfLines={1} style={styles.profileMeta}>
                    {profile?.hostelName ?? "CAmpDeliver member"}
                  </Text>
                </View>
                <View style={{ alignItems: "center", gap: 3 }}>
                  <Feather
                    name="edit-3"
                    size={17}
                    color={primary}
                    aria-hidden
                  />
                  <Text
                    style={{ fontSize: 12, color: primary, fontWeight: "700" }}
                  >
                    Edit
                  </Text>
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="switch"
                accessibilityLabel="Dark mode"
                aria-checked={mode === "dark"}
                onPress={toggle}
                style={({ pressed }) => [
                  styles.appearanceRow,
                  pressed && styles.pressed,
                ]}
              >
                <Feather
                  name="moon"
                  size={19}
                  color={colors.primary}
                  aria-hidden
                />
                <Text style={[styles.drawerLinkText, styles.drawerLinkCopy]}>
                  Dark mode
                </Text>
                <SwitchTrack checked={mode === "dark"} />
              </Pressable>

              <Text style={styles.groupLabel}>Quick navigation</Text>
              <View style={styles.linkGroup}>
                <DrawerLink
                  icon="message-circle"
                  label="Ask Bao"
                  helper="Find food or get help"
                  onPress={() => closeAndGo("/help")}
                />
                <DrawerLink
                  icon="package"
                  label="Orders"
                  helper="Current and completed deliveries"
                  onPress={() => closeAndGo("/history_tab")}
                />
                <DrawerLink
                  icon="navigation"
                  label="Quests"
                  helper="Nearby delivery requests"
                  onPress={() => closeAndGo("/quests")}
                />
                <DrawerLink
                  icon="trending-up"
                  label="Earnings"
                  helper="Delivery fees earned"
                  onPress={() => closeAndGo("/earnings")}
                />
              </View>

              <Text style={styles.groupLabel}>Help and privacy</Text>
              <View style={styles.linkGroup}>
                {!isAdmin && (
                  <DrawerLink
                    icon="life-buoy"
                    label="Student support"
                    helper="FAQs, reports and admin chat"
                    onPress={() => closeAndGo("/support?tab=faq")}
                  />
                )}
                <DrawerLink
                  icon="edit-3"
                  label="Feedback"
                  helper="Share ideas with the admin team"
                  onPress={() => closeAndGo("/feedback")}
                />
                <DrawerLink
                  icon="smartphone"
                  label="Settings & devices"
                  helper="Review signed-in sessions and food limits"
                  onPress={() => closeAndGo("/settings")}
                />
                <DrawerLink
                  icon="book-open"
                  label="Campus rules"
                  helper="Ordering, delivery and fair use"
                  onPress={() => closeAndGo("/rules")}
                />
                <DrawerLink
                  icon="shield"
                  label="Privacy"
                  helper="Your data and location permissions"
                  onPress={() => closeAndGo("/privacy")}
                />
              </View>
              {isAdmin ? (
                <View style={styles.adminGroup}>
                  <Text style={styles.groupLabel}>Administration</Text>
                  <DrawerLink
                    icon="inbox"
                    label="Student support"
                    helper="Read reports and reply to students"
                    onPress={() => closeAndGo("/admin/support")}
                  />
                  <DrawerLink
                    icon="credit-card"
                    label="Order operations"
                    helper="Delivery states and handover issues"
                    onPress={() => closeAndGo("/admin/payments")}
                  />
                  <DrawerLink
                    icon="shopping-bag"
                    label="Canteens"
                    helper="Catalog and availability"
                    onPress={() => closeAndGo("/admin/canteens")}
                  />
                  <DrawerLink
                    icon="map-pin"
                    label="Landmarks"
                    helper="Campus delivery zones"
                    onPress={() => closeAndGo("/admin/landmarks")}
                  />
                </View>
              ) : null}

              <View style={styles.drawerFooter}>
                <Text style={styles.version}>App version {release}</Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={signingOut}
                  onPress={requestSignOut}
                  style={({ pressed }) => [
                    styles.signOutButton,
                    pressed && styles.pressed,
                    signingOut && styles.disabled,
                  ]}
                >
                  {signingOut ? (
                    <ActivityIndicator color={colors.danger} size="small" />
                  ) : (
                    <Feather name="log-out" size={16} color={colors.danger} />
                  )}
                  <Text style={styles.signOutText}>
                    {signingOut ? "Signing out…" : "Sign out"}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

function DrawerLink({
  icon,
  label,
  helper,
  onPress,
}: {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  helper: string;
  onPress: () => void;
}) {
  const { styles, colors } = useStyles();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.drawerLink, pressed && styles.pressed]}
    >
      <View style={styles.drawerLinkIcon}>
        <Feather name={icon} size={17} color={colors.primary} />
      </View>
      <View style={styles.drawerLinkCopy}>
        <Text style={styles.drawerLinkText}>{label}</Text>
        <Text style={styles.drawerLinkHelper}>{helper}</Text>
      </View>
      <Feather name="chevron-right" size={17} color={colors.faint} />
    </Pressable>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    actions: {
      alignItems: "center",
      flexDirection: "row",
      gap: 8,
    },
    adminGroup: {
      gap: 8,
      marginTop: 20,
    },
    appearanceRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: 52,
      marginTop: 6,
      paddingHorizontal: 8,
    },
    avatarButton: {
      alignItems: "center",
      backgroundColor: colors.night,
      borderColor: colors.night,
      borderRadius: radius.circle,
      borderWidth: 1,
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    avatarText: {
      color: colors.white,
      fontWeight: "900",
    },
    backdrop: {
      flex: 1,
    },
    brandRow: {
      alignItems: "center",
      flexDirection: "row",
      flexShrink: 1,
      gap: 6,
    },
    campusLocation: { alignItems: "center", flexDirection: "row", gap: 4 },
    campusName: { flexShrink: 1 },
    cartBadge: {
      alignItems: "center",
      backgroundColor: colors.action,
      borderRadius: radius.circle,
      minWidth: 19,
      paddingHorizontal: 4,
      paddingVertical: 2,
      position: "absolute",
      right: -3,
      top: -3,
    },
    unreadBadge: {
      backgroundColor: colors.notification,
      borderWidth: 2,
      borderColor: colors.bg,
      minWidth: 22,
      top: 0,
      right: 0,
    },
    cartBadgeText: { color: colors.white, fontSize: 10, fontWeight: "800" },
    disabled: {
      opacity: 0.55,
    },
    drawer: {
      borderTopLeftRadius: radius.xl,
      borderBottomLeftRadius: radius.xl,
      backgroundColor: colors.bgElevated,
      borderLeftColor: colors.border,
      borderLeftWidth: 1,
      height: "100%",
      maxWidth: 440,
      paddingHorizontal: 18,
      width: "86%",
    },
    drawerContent: { flexGrow: 1, paddingBottom: 8 },
    version: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.muted,
      textAlign: "center",
      marginBottom: 12,
    },
    drawerFooter: {
      borderTopColor: colors.border,
      borderTopWidth: 1,
      marginTop: 14,
      paddingTop: 10,
    },
    drawerHeader: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
    },
    drawerKicker: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.8,
      textTransform: "uppercase",
    },
    drawerLink: {
      alignItems: "center",
      borderBottomColor: colors.border,
      borderBottomWidth: 1,
      flexDirection: "row",
      gap: 11,
      paddingVertical: 7,
      minHeight: 52,
    },
    drawerLinkCopy: {
      flex: 1,
    },
    drawerLinkHelper: {
      color: colors.muted,
      fontSize: 12,
      marginTop: 2,
    },
    drawerLinkIcon: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderRadius: radius.sm,
      height: 38,
      justifyContent: "center",
      width: 38,
    },
    drawerLinkText: {
      color: colors.text,
      fontSize: 14,
      fontWeight: "800",
    },
    drawerTitle: {
      color: colors.text,
      fontSize: 19,
      fontWeight: "900",
      marginTop: 2,
    },
    groupLabel: {
      color: colors.muted,
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 0.6,
      marginBottom: 5,
      marginTop: 14,
      textTransform: "uppercase",
    },
    header: {
      alignItems: "center",
      alignSelf: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      maxWidth: layout.storefront,
      minHeight: 66,
      paddingHorizontal: layout.gutter,
      paddingVertical: 8,
      width: "100%",
    },
    narrowHeader: { paddingHorizontal: 10 },
    headerSurface: {
      backgroundColor: colors.bg,
    },
    iconButton: {
      backgroundColor: colors.bgElevated,
      borderRadius: radius.lg,
      alignItems: "center",
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    linkGroup: {
      gap: 8,
    },
    logo: {
      alignItems: "center",
      height: 42,
      justifyContent: "center",
      width: 42,
    },
    modalRoot: {
      backgroundColor: colors.overlay,
      flex: 1,
      flexDirection: "row",
      justifyContent: "flex-end",
    },
    pressed: {
      opacity: 0.76,
    },
    profileAvatar: {
      alignItems: "center",
      backgroundColor: colors.action,
      borderRadius: radius.circle,
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    profileAvatarText: {
      color: colors.white,
      fontSize: 18,
      fontWeight: "900",
    },
    profileCard: {
      alignItems: "center",
      backgroundColor: colors.panel,
      borderColor: colors.border,
      borderRadius: radius.xl,
      borderWidth: 1,
      flexDirection: "row",
      gap: 12,
      marginTop: 12,
      padding: 12,
    },
    profileCopy: {
      flex: 1,
    },
    profileMeta: {
      color: colors.muted,
      fontSize: 12,
      marginTop: 2,
    },
    profileName: {
      color: colors.text,
      fontSize: 15,
      fontWeight: "800",
    },
    signOutButton: {
      alignItems: "center",
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerSoft,
      borderRadius: radius.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: 8,
      justifyContent: "center",
      minHeight: 48,
    },
    signOutText: {
      color: colors.danger,
      fontSize: 14,
      fontWeight: "800",
    },
    subtitle: {
      color: colors.muted,
      flexShrink: 1,
      fontSize: 12,
      marginTop: 1,
    },
    title: {
      color: colors.text,
      fontSize: 21,
      fontWeight: "900",
      letterSpacing: -0.65,
    },
    wordmark: { color: colors.primaryStrong, letterSpacing: -0.95 },
    titleWrap: {
      flexShrink: 1,
    },
  }),
);
