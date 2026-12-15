import { useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";

import type { InboxItem } from "~/utils/inbox";
import { BaoThumbnail, orderPose } from "~/components/app/DeliveryArt";
import { MotionPressable } from "~/components/app/MotionPressable";
import { Skeleton, SkeletonBlock } from "~/components/app/skeleton";
import { layout, radius, shortId } from "~/components/app/theme";
import { Text } from "~/components/app/Typography";
import { EmptyState, InlineNotice, MotionView } from "~/components/app/ui";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { useInbox } from "~/providers/InboxProvider";

function timeLabel(at: number, asOf: number) {
  const minutes = Math.floor((asOf - at) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes + " min ago";
  if (minutes < 1440) return Math.floor(minutes / 60) + " hr ago";
  return new Date(at).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

export default function NotificationsScreen() {
  const { styles, colors } = useStyles();

  const router = useRouter();
  const { asOf, items, unread, loading, markRead, refresh, failed } =
    useInbox();
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  async function reload() {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }
  function open(item: InboxItem) {
    markRead([item]);
    if (item.kind === "quest") router.push("/quests");
    else if (item.kind === "admin") router.push("/admin/payments");
    else if (item.kind === "earnings") router.push("/earnings");
    else if (item.kind === "chat")
      router.push({
        pathname: "/order/[id]/chat",
        params: { id: item.orderId },
      });
    else
      router.push({
        pathname: "/orders/[id]/status",
        params: { id: item.orderId },
      });
  }
  const visible = onlyUnread ? items.filter((item) => item.unread) : items;
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.headerSurface}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/")
            }
            style={({ pressed }) => [
              styles.headerButton,
              pressed && styles.pressed,
            ]}
          >
            <Feather
              name="arrow-left"
              size={20}
              color={colors.text}
              aria-hidden
            />
          </Pressable>
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={styles.heading}>
              Notifications
            </Text>
            <Text style={styles.detail} accessibilityLiveRegion="polite">
              {loading
                ? "Checking for updates"
                : unread
                  ? `${unread} unread`
                  : failed
                    ? "Updates delayed"
                    : "You’re all caught up"}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh notifications"
            disabled={refreshing}
            onPress={() => void reload()}
            style={({ pressed }) => [
              styles.headerButton,
              (pressed || refreshing) && styles.pressed,
            ]}
          >
            <Feather
              name="refresh-cw"
              size={17}
              color={colors.primary}
              aria-hidden
            />
          </Pressable>
        </View>
      </View>
      <View style={styles.content}>
        <View style={styles.toolbar}>
          {["All", "Unread"].map((label, index) => {
            const active = onlyUnread === (index === 1);
            return (
              <MotionPressable
                key={label}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setOnlyUnread(index === 1)}
                contentStyle={[styles.filter, active && styles.selected]}
              >
                <Text
                  style={[styles.filterText, active && styles.selectedText]}
                >
                  {label}
                </Text>
              </MotionPressable>
            );
          })}
          {unread > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => markRead(items.filter((item) => item.unread))}
              style={({ pressed }) => [
                styles.markAll,
                pressed && styles.pressed,
              ]}
            >
              <Feather
                name="check-circle"
                size={15}
                color={colors.primary}
                aria-hidden
              />
              <Text style={styles.action}>Mark all read</Text>
            </Pressable>
          ) : null}
        </View>
        <FlatList
          data={loading ? [] : visible}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void reload()}
              tintColor={colors.primary}
            />
          }
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            failed && items.length ? (
              <InlineNotice
                tone="warning"
                title="Some updates are delayed"
                copy="Refresh to try again."
              />
            ) : null
          }
          ListEmptyComponent={
            loading ? (
              <Skeleton label="Loading notifications">
                {[0, 1, 2].map((n) => (
                  <View key={n} style={styles.card}>
                    <SkeletonBlock
                      width={48}
                      height={48}
                      radiusValue={radius.sm}
                    />
                    <View style={styles.copy}>
                      <SkeletonBlock width="78%" height={15} />
                      <SkeletonBlock width="56%" height={12} />
                    </View>
                  </View>
                ))}
              </Skeleton>
            ) : failed && !items.length ? (
              <EmptyState
                icon="wifi-off"
                title="Couldn’t load notifications"
                copy="Check your connection and try again."
                actionLabel="Retry"
                onAction={() => void reload()}
              />
            ) : (
              <EmptyState
                icon={onlyUnread ? "check-circle" : "bell"}
                title={
                  onlyUnread ? "You’re all caught up" : "No notifications yet"
                }
                copy={
                  onlyUnread
                    ? "There are no unread updates."
                    : "Your order updates and messages will appear here."
                }
                actionLabel={onlyUnread ? "Show all" : "Browse canteens"}
                onAction={() =>
                  onlyUnread ? setOnlyUnread(false) : router.replace("/")
                }
              />
            )
          }
          renderItem={({ item, index }) => {
            const detail =
              item.kind === "quest"
                ? item.detail
                : item.detail + " · #" + shortId(item.orderId);
            const time = timeLabel(item.at, asOf);
            return (
              <MotionView delay={Math.min(index, 4) * 30}>
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.unread ? "Unread, " : ""}${item.title}, ${detail}, ${time}`}
                  onPress={() => open(item)}
                  contentStyle={[styles.card, item.unread && styles.fresh]}
                >
                  <View style={styles.art}>
                    {item.kind === "order" ? (
                      <BaoThumbnail pose={orderPose(item.status)} size={53} />
                    ) : (
                      <Feather
                        name={
                          item.kind === "chat"
                            ? "message-circle"
                            : item.kind === "quest"
                              ? "navigation"
                              : item.kind === "issue"
                                ? "alert-circle"
                                : "credit-card"
                        }
                        color={colors.primary}
                        size={22}
                        aria-hidden
                      />
                    )}
                  </View>
                  <View style={styles.copy}>
                    <Text style={[styles.title, item.unread && styles.bold]}>
                      {item.title}
                    </Text>
                    <Text style={styles.detail}>{detail}</Text>
                    <Text style={styles.time}>{time}</Text>
                  </View>
                  {item.unread ? (
                    <View style={styles.dot} />
                  ) : (
                    <Feather
                      name="chevron-right"
                      size={16}
                      color={colors.muted}
                      aria-hidden
                    />
                  )}
                </MotionPressable>
              </MotionView>
            );
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    headerSurface: {
      backgroundColor: colors.bg,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    header: {
      width: "100%",
      maxWidth: layout.detail,
      alignSelf: "center",
      paddingHorizontal: layout.gutter,
      paddingVertical: 10,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    headerButton: {
      backgroundColor: colors.bgElevated,
      borderRadius: radius.square,
      alignItems: "center",
      justifyContent: "center",
      height: 48,
      width: 48,
    },
    heading: {
      fontSize: 20,
      fontWeight: "800",
      color: colors.text,
      letterSpacing: -0.5,
    },
    content: {
      flex: 1,
      alignSelf: "center",
      width: "100%",
      maxWidth: layout.detail,
      paddingHorizontal: layout.gutter,
    },
    toolbar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexWrap: "wrap",
      paddingTop: 6,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    filter: {
      paddingHorizontal: 12,
      minHeight: 48,
      minWidth: 48,
      alignItems: "center",
      justifyContent: "center",
      borderBottomWidth: 3,
      borderBottomColor: "transparent",
    },
    selected: {
      borderBottomColor: colors.primary,
    },
    filterText: { fontWeight: "700", fontSize: 13, color: colors.text },
    selectedText: { color: colors.primary },
    markAll: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: 48,
      marginLeft: "auto",
      gap: 6,
    },
    action: { fontSize: 13, fontWeight: "700", color: colors.primary },
    pressed: { opacity: 0.62 },
    list: { paddingBottom: 24 },
    card: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 16,
      paddingHorizontal: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    fresh: {
      backgroundColor: colors.panel,
    },
    art: {
      alignItems: "center",
      justifyContent: "center",
      width: 54,
      height: 54,
      borderRadius: radius.square,
      backgroundColor: colors.primarySoft,
    },
    copy: { flex: 1, minWidth: 0, gap: 4 },
    title: {
      fontSize: 15,
      lineHeight: 21,
      fontWeight: "600",
      color: colors.text,
    },
    bold: { fontWeight: "800", color: colors.primaryStrong },
    detail: { fontSize: 12, lineHeight: 17, color: colors.muted },
    time: { fontSize: 12, fontWeight: "600", color: colors.muted },
    dot: {
      height: 9,
      width: 9,
      borderRadius: radius.circle,
      backgroundColor: colors.accent,
      marginRight: 3,
    },
  }),
);
