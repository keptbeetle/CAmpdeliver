import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useInfiniteQuery } from "@tanstack/react-query";

import { trpc } from "~/utils/api";
import { useAccountStyles } from "./AccountPanels";
import { shortId } from "./theme";
import { Text } from "./Typography";
import {
  AppButton,
  EmptyState,
  InlineNotice,
  LoadingState,
  MotionView,
} from "./ui";

export function ReportHistory({
  team = false,
  onChat,
  onBack,
  submitted = false,
}: {
  team?: boolean;
  onChat: (studentId: string) => void;
  onBack: () => void;
  submitted?: boolean;
}) {
  const { styles } = useAccountStyles();
  const { bottom } = useSafeAreaInsets();
  const history = useInfiniteQuery(
    trpc.support.reports.infiniteQueryOptions(
      { team },
      {
        getNextPageParam: (last) => last.nextCursor,
        staleTime: 0,
        retry: 1,
      },
    ),
  );
  const reports = history.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <FlatList
      contentContainerStyle={[styles.list, { paddingBottom: bottom + 24 }]}
      data={reports}
      keyExtractor={(item) => item.id}
      refreshing={history.isRefetching}
      onRefresh={() => void history.refetch()}
      ListHeaderComponent={
        <View style={{ gap: 10, marginBottom: 14 }}>
          {submitted && (
            <InlineNotice
              title="Report submitted"
              copy="The admin team can now review it. Replies will appear in Chat."
              tone="success"
              icon="check-circle"
            />
          )}
          <View style={styles.row}>
            <Text style={[styles.title, styles.flex]}>
              {team ? "All reports" : "Submitted reports"}
            </Text>
            {team && (
              <AppButton
                label="Inbox"
                compact
                icon="inbox"
                tone="secondary"
                onPress={onBack}
              />
            )}
          </View>
          {history.isError && (
            <InlineNotice
              tone="warning"
              title="Reports may be unavailable"
              copy="Pull down to refresh or try again."
            />
          )}
        </View>
      }
      ListEmptyComponent={
        history.isPending ? (
          <LoadingState title="Loading reports" />
        ) : history.isError ? (
          <AppButton label="Try again" onPress={() => void history.refetch()} />
        ) : (
          <EmptyState
            title={team ? "No reports received" : "No reports yet"}
            icon="flag"
            copy={
              team
                ? "Order reports will appear here."
                : "Your submitted order reports will appear here."
            }
            actionLabel={team ? undefined : "Report a problem"}
            onAction={team ? undefined : onBack}
          />
        )
      }
      renderItem={({ item }) => (
        <MotionView style={[styles.card, { marginBottom: 12 }]}>
          <View style={styles.row}>
            <Text style={[styles.label, styles.flex]}>
              {team ? item.name : (item.canteenName ?? "General report")}
            </Text>
            <Text style={styles.accent}>
              {item.readAt ? "Read by admin" : team ? "Unread" : "Submitted"}
            </Text>
          </View>
          <Text style={styles.muted}>
            {item.orderId
              ? (team ? (item.canteenName ?? "Order") + " · " : "") +
                "#" +
                shortId(item.orderId) +
                " · "
              : ""}
            {new Date(item.createdAt).toLocaleString()}
          </Text>
          <Text selectable style={styles.copy}>
            {item.message}
          </Text>
          {team && item.orderId && (
            <Text selectable style={styles.muted}>
              Order ID {item.orderId}
            </Text>
          )}
          <AppButton
            tone="secondary"
            icon="message-circle"
            compact
            label={team ? "Open conversation" : "Chat with admin"}
            onPress={() => onChat(item.studentId)}
          />
        </MotionView>
      )}
      ListFooterComponent={
        history.hasNextPage ? (
          <AppButton
            label="Older reports"
            tone="secondary"
            loading={history.isFetchingNextPage}
            onPress={() => void history.fetchNextPage()}
          />
        ) : null
      }
    />
  );
}
