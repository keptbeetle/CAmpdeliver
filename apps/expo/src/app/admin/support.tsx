import { useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import { HelpFrame } from "~/components/app/HelpFrame";
import { MotionPressable } from "~/components/app/MotionPressable";
import { ReportHistory } from "~/components/app/ReportHistory";
import { SupportConversation } from "~/components/app/SupportConversation";
import { layout, radius } from "~/components/app/theme";
import { Text } from "~/components/app/Typography";
import { AppButton, EmptyState, LoadingState } from "~/components/app/ui";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { validId } from "~/utils/notification-route";

export default function SupportInbox() {
  const { studentId } = useLocalSearchParams<{ studentId?: string }>();
  const { styles, colors } = useStyles();
  const router = useRouter();
  const [reports, setReports] = useState(false);
  const profile = useQuery(trpc.auth.getMyProfile.queryOptions());
  const admin = profile.data?.role === "ADMIN";
  const inbox = useQuery({
    ...trpc.support.inbox.queryOptions(),
    enabled: admin,
    refetchInterval: studentId || reports ? false : 10000,
    retry: 1,
    staleTime: 0,
  });
  const thread = inbox.data?.find((item) => item.studentId === studentId);
  const back = () => router.replace("/admin/support" as never);
  if (admin && validId(studentId) && thread)
    return (
      <HelpFrame title={thread.name} subtitle="Student support" onBack={back}>
        <SupportConversation
          key={studentId}
          studentId={studentId}
          name={thread.name}
        />
      </HelpFrame>
    );
  return (
    <HelpFrame
      title="Student support"
      subtitle="Messages, feedback and reports"
    >
      {profile.isPending || (admin && inbox.isPending) ? (
        <LoadingState title="Opening the inbox" />
      ) : !admin || !inbox.data ? (
        <EmptyState
          icon="lock"
          title={
            admin || profile.isError
              ? "Inbox unavailable"
              : "Admin access required"
          }
          copy={
            admin || profile.isError
              ? "Check your connection and try again."
              : "Only the campus admin team can read this inbox."
          }
          actionLabel="Retry"
          onAction={() => void (admin ? inbox.refetch() : profile.refetch())}
        />
      ) : studentId ? (
        <EmptyState
          icon="inbox"
          title="Conversation unavailable"
          copy="Return to the inbox for current conversations."
          actionLabel="All conversations"
          onAction={back}
        />
      ) : reports ? (
        <ReportHistory
          team
          onBack={() => setReports(false)}
          onChat={(id) =>
            router.push({
              pathname: "/admin/support",
              params: { studentId: id },
            } as never)
          }
        />
      ) : (
        <FlatList
          contentContainerStyle={styles.list}
          data={inbox.data}
          keyExtractor={(item) => item.studentId}
          refreshing={inbox.isRefetching}
          onRefresh={() => void inbox.refetch()}
          ListHeaderComponent={
            <AppButton
              compact
              label="View all reports"
              tone="secondary"
              icon="flag"
              onPress={() => setReports(true)}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="inbox"
              title="No messages yet"
              copy="Student conversations will appear here."
            />
          }
          renderItem={({ item }) => (
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel={"Open conversation with " + item.name}
              contentStyle={styles.card}
              onPress={() =>
                router.push({
                  pathname: "/admin/support",
                  params: { studentId: item.studentId },
                } as never)
              }
            >
              <View style={styles.avatar}>
                <Feather
                  name={
                    item.kind === "report"
                      ? "flag"
                      : item.kind === "feedback"
                        ? "edit-3"
                        : "message-circle"
                  }
                  color={colors.primary}
                  size={21}
                />
              </View>
              <View style={styles.copy}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.label}>
                  {item.kind === "report"
                    ? "Problem report"
                    : item.kind === "reply"
                      ? "Replied"
                      : item.kind === "feedback"
                        ? "Feedback"
                        : "Message"}{" "}
                  · {new Date(item.createdAt).toLocaleDateString()}
                </Text>
                <Text numberOfLines={2} style={styles.preview}>
                  {item.message}
                </Text>
              </View>
              {!item.readAt && item.kind !== "reply" && (
                <Text style={styles.label}>New</Text>
              )}
              <Feather name="chevron-right" color={colors.muted} size={17} />
            </MotionPressable>
          )}
        />
      )}
    </HelpFrame>
  );
}
const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    list: {
      alignSelf: "center",
      maxWidth: layout.detail,
      width: "100%",
      padding: 16,
      gap: 12,
      paddingBottom: 50,
    },
    card: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      padding: 14,
      borderRadius: radius.lg,
      backgroundColor: colors.panel,
      borderWidth: 1,
      borderColor: colors.border,
    },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: radius.circle,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primarySoft,
    },
    copy: { flex: 1, gap: 4 },
    name: { fontSize: 16, fontWeight: "800", color: colors.text },
    label: { fontSize: 12, fontWeight: "700", color: colors.primary },
    preview: { fontSize: 13, color: colors.muted },
  }),
);
