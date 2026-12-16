import { useState } from "react";
import { FlatList, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useInfiniteQuery } from "@tanstack/react-query";

import { trpc } from "~/utils/api";
import { AccountScroll, useAccountStyles } from "./AccountPanels";
import { MotionPressable } from "./MotionPressable";
import { shortId, statusLabels } from "./theme";
import { Text, TextInput } from "./Typography";
import { AppButton, EmptyState, InlineNotice, LoadingState } from "./ui";

interface Choice {
  id: string;
  canteenName: string;
  createdAt: Date;
  status: string;
  buyer: boolean;
}
export interface ReportDraft {
  order?: Choice;
  message: string;
  id?: string;
}
function OrderChoice({
  order,
  onPress,
  selected = false,
}: {
  order: Choice;
  onPress: () => void;
  selected?: boolean;
}) {
  const { styles, colors } = useAccountStyles();
  const title = order.canteenName + " · #" + shortId(order.id);
  const detail =
    (order.buyer ? "Buyer" : "Deliverer") +
    " · " +
    (statusLabels[order.status] ?? order.status);
  const when = new Date(order.createdAt).toLocaleString();
  return (
    <MotionPressable
      feedback="highlight"
      accessibilityRole="button"
      accessibilityLabel={
        (selected ? "Change order" : "Select order") +
        ", " +
        title +
        ", " +
        detail +
        ", " +
        when
      }
      onPress={onPress}
      contentStyle={[styles.card, styles.row, selected && styles.focused]}
    >
      <View style={styles.flex}>
        <Text style={styles.label}>{title}</Text>
        <Text style={styles.accent}>{detail}</Text>
        <Text style={styles.muted}>{when}</Text>
      </View>
      <Feather
        name={selected ? "edit-3" : "chevron-right"}
        size={18}
        color={colors.primary}
        aria-hidden
      />
    </MotionPressable>
  );
}

export function OrderReport({
  draft,
  change,
  send,
  pending,
  failed,
  chat,
}: {
  draft: ReportDraft;
  change: (next: ReportDraft) => void;
  send: () => void;
  pending: boolean;
  failed: string;
  chat: () => void;
}) {
  const { styles, colors } = useAccountStyles();
  const [choosing, setChoosing] = useState(!draft.order);
  const [focused, setFocused] = useState(false);
  const [touched, setTouched] = useState(false);
  const orders = useInfiniteQuery(
    trpc.support.orders.infiniteQueryOptions(
      {},
      {
        getNextPageParam: (last) => last.nextCursor,
        enabled: choosing,
        staleTime: 0,
        retry: 1,
      },
    ),
  );
  const items = orders.data?.pages.flatMap((page) => page.items) ?? [];
  if (choosing || !draft.order)
    return (
      <FlatList
        contentContainerStyle={[styles.list, { gap: 10, paddingBottom: 56 }]}
        data={items}
        refreshing={orders.isRefetching}
        onRefresh={() => void orders.refetch()}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <View style={styles.stack}>
            <Text style={styles.title}>Choose an order</Text>
            <Text style={styles.muted}>
              Select a purchase or delivery to report. For a concern unrelated
              to an order, contact the admin team in Chat.
            </Text>
            {draft.order && (
              <AppButton
                label="Keep selected order"
                tone="secondary"
                onPress={() => setChoosing(false)}
              />
            )}
            {orders.isError && (
              <InlineNotice
                tone="warning"
                title="Couldn’t load all orders"
                copy="Check your connection. You can also contact the team in Chat."
              />
            )}
          </View>
        }
        ListEmptyComponent={
          orders.isPending ? (
            <LoadingState title="Loading orders" />
          ) : orders.isError ? (
            <AppButton label="Retry" onPress={() => void orders.refetch()} />
          ) : (
            <EmptyState
              icon="package"
              title="No orders yet"
              copy="Orders you place or deliver will appear here."
            />
          )
        }
        renderItem={({ item }) => (
          <OrderChoice
            order={item}
            onPress={() => {
              change({
                message: draft.message,
                order: item,
                id: draft.order?.id === item.id ? draft.id : undefined,
              });
              setChoosing(false);
            }}
          />
        )}
        ListFooterComponent={
          <View style={styles.stack}>
            {orders.hasNextPage && (
              <AppButton
                label="Older orders"
                loading={orders.isFetchingNextPage}
                tone="secondary"
                onPress={() => void orders.fetchNextPage()}
              />
            )}
            <AppButton
              label="Chat with admin"
              tone="quiet"
              icon="message-circle"
              onPress={chat}
            />
          </View>
        }
      />
    );
  const empty = !draft.message.trim();
  return (
    <AccountScroll>
      <Text style={styles.title}>Report an order issue</Text>
      <OrderChoice
        order={draft.order}
        selected
        onPress={() => {
          if (!pending) setChoosing(true);
        }}
      />
      <View style={styles.card}>
        <Text style={styles.label}>What happened?</Text>
        <TextInput
          accessibilityLabel="Report description"
          placeholder="Describe the issue with this order…"
          placeholderTextColor={colors.muted}
          multiline
          textAlignVertical="top"
          maxLength={1000}
          editable={!pending}
          value={draft.message}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setTouched(true);
            setFocused(false);
          }}
          onChangeText={(message) => change({ order: draft.order, message })}
          style={[
            styles.field,
            { minHeight: 132 },
            focused && styles.focused,
            empty && touched && styles.invalid,
          ]}
        />
        <View style={styles.row}>
          <View style={styles.flex}>
            {empty && touched && (
              <Text accessibilityRole="alert" style={styles.error}>
                Enter a description.
              </Text>
            )}
          </View>
          <Text style={styles.muted}>{draft.message.length}/1000</Text>
        </View>
        <Text style={styles.muted}>
          The admin team will receive your report and order reference. Do not
          include passwords, OTPs, payment PINs or handover codes.
        </Text>
        {Boolean(failed) && (
          <Text accessibilityRole="alert" style={styles.error}>
            {failed}
          </Text>
        )}
        <AppButton
          icon="send"
          label={failed ? "Retry submission" : "Submit report"}
          loading={pending}
          disabled={empty}
          onPress={send}
        />
      </View>
    </AccountScroll>
  );
}
