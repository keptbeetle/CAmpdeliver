import { useEffect, useRef, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Row } from "~/utils/chat-outbox";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { mergeChat, reconcileChat } from "~/utils/chat-outbox";
import { easeOut } from "./motion";
import { MotionPressable } from "./MotionPressable";
import { layout, radius, shadow } from "./theme";
import { Text, TextInput } from "./Typography";
import { AppButton, EmptyState } from "./ui";

export function MessageThread({
  thread,
  userId,
  rows,
  peer,
  active = true,
  error,
  refresh,
  send,
  initialDraft = "",
  onDraft,
  more,
}: {
  thread: string;
  userId: string;
  rows: Row[];
  peer: string;
  active?: boolean;
  error: boolean;
  refresh: () => void;
  send: (row: Row) => Promise<Row>;
  initialDraft?: string;
  onDraft?: (text: string) => void;
  more?: () => void;
}) {
  const { styles, colors } = useStyles();
  const insets = useSafeAreaInsets();
  const list = useRef<FlatList<Row>>(null);
  const [text, setText] = useState(initialDraft);
  const draft = useRef(initialDraft);
  const client = useQueryClient();
  const key = ["outbox", userId, thread] as const;
  const { data: local } = useQuery<Row[]>({
    queryKey: key,
    initialData: [],
    enabled: false,
    staleTime: Infinity,
    gcTime: 1800000,
  });
  const messages = mergeChat(rows, local);
  const support = thread.startsWith("support:");
  // Keep the overlay separate from the server snapshot so polling and realtime
  // can neither erase pending sends nor duplicate an already received echo.
  useEffect(() => {
    if (!local.length || !rows.length) return;
    const ids = new Set(rows.map((row) => row.id));
    if (local.some((row) => ids.has(row.id))) {
      client.setQueryData<Row[]>(["outbox", userId, thread], (prev) =>
        prev?.filter((row) => !ids.has(row.id)),
      );
    }
  }, [client, userId, thread, local, rows]);

  const outgoing = useMutation({
    scope: { id: key.join(":") },
    retry: false,
    networkMode: "always",
    mutationFn: async (row: Row) => {
      if (!client.getQueryData<Row[]>(key)?.some((item) => item.id === row.id))
        throw new Error("Session changed");
      return send(row);
    },
    onSuccess: (saved, row) => {
      client.setQueryData<Row[]>(
        key,
        (prev) => prev && reconcileChat(prev, row, saved),
      );
      refresh();
    },
    onError: (_error, row) =>
      client.setQueryData<Row[]>(
        key,
        (prev) => prev && reconcileChat(prev, row),
      ),
  });

  const reduced = useReducedMotion();
  const flight = useSharedValue(0);
  const plane = useAnimatedStyle(() => {
    const distance = flight.get();
    return {
      transform: [{ translateX: distance }, { translateY: -distance }],
      opacity: 1 - distance / 10,
    };
  });

  function submit(previous?: Row) {
    if (!active) return;
    const message = previous?.message ?? draft.current.trim();
    if (!message) return;
    const current = client.getQueryData<Row[]>(key) ?? [];
    if (
      previous &&
      !current.some(
        (item) => item.id === previous.id && item.delivery === "failed",
      )
    )
      return;
    const row: Row = {
      id: previous?.id ?? globalThis.expo.uuidv4(),
      senderId: userId,
      createdAt: new Date(),
      message,
      kind: "message",
      delivery: "sending",
    };
    if (!previous) {
      if (!reduced) {
        flight.set(5);
        flight.set(
          withTiming(0, {
            duration: 140,
            easing: easeOut,
            reduceMotion: ReduceMotion.System,
          }),
        );
      }
      draft.current = "";
      setText("");
      onDraft?.("");
    }
    client.setQueryData(key, [
      row,
      ...current.filter((item) => item.id !== row.id),
    ]);
    outgoing.mutate(row);
    requestAnimationFrame(() =>
      list.current?.scrollToOffset({ offset: 0, animated: false }),
    );
  }
  const disabled = !active || !text.trim();
  return (
    <>
      {error && messages.length > 0 && (
        <AppButton
          label="Refresh messages"
          icon="refresh-cw"
          tone="secondary"
          onPress={refresh}
          compact
        />
      )}
      <FlatList
        ref={list}
        data={messages}
        inverted={messages.length > 0}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.messageList}
        ListFooterComponent={
          more ? (
            <AppButton
              label="Earlier messages"
              onPress={more}
              tone="secondary"
            />
          ) : null
        }
        ListEmptyComponent={
          <EmptyState
            icon={error ? "wifi-off" : "message-circle"}
            title={
              error
                ? "Messages unavailable"
                : active
                  ? "Message " + peer
                  : "No messages"
            }
            copy={
              error
                ? "Check your connection and retry."
                : support
                  ? "Only you and the admin team can read this thread. Never share a password or handover code."
                  : "Use chat for pickup details and meeting points."
            }
            actionLabel={error ? "Retry" : undefined}
            onAction={error ? refresh : undefined}
          />
        }
        renderItem={({ item }) => {
          const mine = item.senderId === userId;
          const failed = item.delivery === "failed";
          return (
            <View
              style={[
                styles.messageRow,
                mine ? styles.messageRowMine : styles.messageRowOther,
              ]}
            >
              <View
                style={[
                  styles.messageBubble,
                  mine ? styles.messageMine : styles.messageOther,
                ]}
              >
                {!mine && (
                  <Text style={styles.senderName}>
                    {item.sender?.name ?? peer}
                  </Text>
                )}
                {(item.kind === "report" || item.kind === "feedback") && (
                  <Text
                    style={[styles.senderName, mine && styles.messageTextMine]}
                  >
                    {item.kind === "feedback"
                      ? "App feedback"
                      : "Problem report"}
                    {item.orderId
                      ? " · #" + item.orderId.slice(0, 8).toUpperCase()
                      : ""}
                  </Text>
                )}
                <Text
                  selectable
                  style={[styles.messageText, mine && styles.messageTextMine]}
                >
                  {item.message}
                </Text>
                <Text
                  accessibilityLiveRegion="polite"
                  style={[styles.messageTime, mine && styles.messageTimeMine]}
                >
                  {failed
                    ? "Not sent"
                    : item.delivery === "sending"
                      ? "Sending…"
                      : new Date(item.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                </Text>
              </View>
              {failed && active && (
                <View>
                  <AppButton
                    tone="quiet"
                    compact
                    icon="refresh-cw"
                    label="Retry send"
                    onPress={() => submit(item)}
                  />
                </View>
              )}
            </View>
          );
        }}
      />
      <View
        style={[
          styles.composerWrap,
          { paddingBottom: Math.max(10, insets.bottom + 6) },
        ]}
      >
        <View style={styles.composer}>
          <TextInput
            accessibilityLabel={
              support ? "Support message" : "Order chat message"
            }
            editable={active}
            style={styles.input}
            placeholder={!active ? "Chat unavailable" : "Type a message…"}
            placeholderTextColor={colors.faint}
            value={text}
            onChangeText={(value) => {
              draft.current = value;
              onDraft?.(value);
              setText(value);
            }}
            maxLength={1000}
            onSubmitEditing={() => submit()}
            submitBehavior="submit"
            returnKeyType="send"
            multiline
          />
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel="Send message"
            disabled={disabled}
            onPress={() => submit()}
            contentStyle={[
              styles.sendButton,
              disabled && styles.sendButtonDisabled,
            ]}
          >
            <Animated.View style={plane} aria-hidden>
              <Feather
                name="send"
                size={16}
                color={disabled ? colors.muted : colors.white}
                aria-hidden
              />
            </Animated.View>
            <Text
              style={[
                styles.sendButtonText,
                disabled && styles.sendButtonTextDisabled,
              ]}
            >
              Send
            </Text>
          </MotionPressable>
        </View>
      </View>
    </>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    composer: {
      alignItems: "flex-end",
      alignSelf: "center",
      flexDirection: "row",
      gap: 9,
      maxWidth: layout.detail,
      width: "100%",
    },
    composerWrap: {
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      backgroundColor: colors.panel,
      borderTopColor: colors.border,
      borderTopWidth: 1,
      paddingHorizontal: 14,
      paddingTop: 10,
    },
    input: {
      backgroundColor: colors.bgElevated,
      borderColor: colors.borderStrong,
      borderRadius: radius.lg,
      borderWidth: 1,
      color: colors.text,
      flex: 1,
      fontSize: 14,
      maxHeight: 112,
      minHeight: 48,
      paddingHorizontal: 14,
      paddingVertical: 11,
      textAlignVertical: "center",
    },
    messageBubble: {
      borderRadius: radius.lg,
      maxWidth: "82%",
      minWidth: 92,
      paddingHorizontal: 13,
      paddingVertical: 10,
    },
    messageList: {
      alignSelf: "center",
      flexGrow: 1,
      maxWidth: layout.detail,
      paddingHorizontal: 14,
      paddingVertical: 16,
      width: "100%",
    },
    messageMine: {
      backgroundColor: colors.action,
      borderBottomRightRadius: radius.sm,
    },
    messageOther: {
      backgroundColor: colors.panel,
      borderBottomLeftRadius: radius.sm,
      borderColor: colors.border,
      borderWidth: 1,
      ...shadow,
    },
    messageRow: {
      marginBottom: 10,
      width: "100%",
    },
    messageRowMine: {
      alignItems: "flex-end",
    },
    messageRowOther: {
      alignItems: "flex-start",
    },
    messageText: {
      color: colors.text,
      fontSize: 14,
      lineHeight: 20,
    },
    messageTextMine: {
      color: colors.white,
    },
    messageTime: {
      color: colors.faint,
      fontSize: 11,
      marginTop: 5,
      textAlign: "right",
    },
    messageTimeMine: {
      color: colors.onActionMuted,
    },
    sendButton: {
      alignItems: "center",
      backgroundColor: colors.action,
      borderRadius: radius.lg,
      flexDirection: "row",
      gap: 6,
      height: 48,
      justifyContent: "center",
      minWidth: 78,
      paddingHorizontal: 14,
    },
    sendButtonDisabled: {
      backgroundColor: colors.panelStrong,
    },
    sendButtonText: {
      color: colors.white,
      fontSize: 13,
      fontWeight: "900",
    },
    sendButtonTextDisabled: { color: colors.muted },
    senderName: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: "900",
      marginBottom: 4,
    },
  }),
);
