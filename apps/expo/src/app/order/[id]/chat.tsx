import { useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { MotionPressable } from "~/components/app/MotionPressable";
import { Skeleton, SkeletonBlock } from "~/components/app/skeleton";
import { layout, radius, shadow, shortId } from "~/components/app/theme";
import { Text, TextInput } from "~/components/app/Typography";
import { EmptyState, InlineNotice } from "~/components/app/ui";
import { useOrderRealtime } from "~/hooks/use-order-realtime";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { showAppAlert } from "~/utils/dialog";

const ACTIVE_CHAT_STATUSES = [
  "ACCEPTED",
  "ITEM_AVAILABLE",
  "PURCHASED",
  "ON_THE_WAY",
  "NEAR_YOU",
];

export default function OrderChatScreen() {
  const { styles, colors } = useStyles();

  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [callLoading, setCallLoading] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const profileQuery = useQuery(trpc.auth.getMyProfile.queryOptions());
  const profile = profileQuery.data;
  const { data: paymentConfig } = useQuery(trpc.payment.config.queryOptions());
  const {
    data: messages,
    isLoading: messagesLoading,
    isError: messagesError,
    refetch: refetchMessages,
  } = useQuery({
    ...trpc.chat.getMessages.queryOptions({ orderId: id }),
    // Realtime is the fast path. This short foreground poll is the recovery
    // path when a device temporarily loses its Supabase realtime socket.
    refetchInterval: 2500,
    refetchIntervalInBackground: false,
    staleTime: 0,
  });
  const ordersQuery = useQuery(trpc.order.myOrders.queryOptions());
  const order = ordersQuery.data?.find((candidate) => candidate.id === id);

  const isAssigned = Boolean(order?.delivererId);
  const chatActive = Boolean(
    order && isAssigned && ACTIVE_CHAT_STATUSES.includes(order.status),
  );
  const isDeliverer = Boolean(order && order.delivererId === profile?.id);
  const counterpartLabel = isDeliverer ? "Buyer" : "Deliverer";

  const { refetch: refetchContactPhone } = useQuery({
    ...trpc.order.getOrderContactPhoneNumber.queryOptions({ orderId: id }),
    enabled: false,
  });

  useOrderRealtime(paymentConfig?.databaseReady === true ? id : "", {
    onChatUpdate: () => {
      void queryClient.invalidateQueries({
        queryKey: trpc.chat.getMessages.queryKey({ orderId: id }),
      });
    },
  });

  const sendMessageMutation = useMutation(
    trpc.chat.sendMessage.mutationOptions(),
  );

  const handleCallPress = async () => {
    if (!chatActive || callLoading) return;
    setCallLoading(true);
    try {
      const result = await refetchContactPhone();
      if (!result.data?.phoneNumber) {
        showAppAlert(
          "Phone unavailable",
          "A contact number is not available for this order.",
        );
        return;
      }

      const phoneUrl = `tel:${result.data.phoneNumber}`;
      if (!(await Linking.canOpenURL(phoneUrl))) {
        showAppAlert(
          "Dialer unavailable",
          "This device cannot open a phone call.",
        );
        return;
      }
      await Linking.openURL(phoneUrl);
    } catch (error) {
      showAppAlert(
        "Call could not start",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setCallLoading(false);
    }
  };

  const handleSend = async () => {
    const trimmed = message.trim();
    if (!trimmed || !chatActive || sendMessageMutation.isPending) return;
    setSendError(null);
    try {
      await sendMessageMutation.mutateAsync({ orderId: id, message: trimmed });
      setMessage("");
      await queryClient.invalidateQueries({
        queryKey: trpc.chat.getMessages.queryKey({ orderId: id }),
      });
    } catch (error) {
      setSendError(
        error instanceof Error ? error.message : "Message was not sent.",
      );
    }
  };

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace(`/orders/${id}/status`);

  if (ordersQuery.isPending || profileQuery.isPending || messagesLoading) {
    return (
      <SafeAreaView
        style={styles.root}
        edges={["top", "bottom", "left", "right"]}
      >
        <ChatHeader onBack={goBack} />
        <Skeleton label="Opening order chat" style={styles.messageLoading}>
          <View style={styles.messagePlaceholders}>
            <SkeletonBlock height={48} width="62%" />
            <View style={styles.minePlaceholder}>
              <SkeletonBlock height={48} width="58%" />
            </View>
            <SkeletonBlock height={48} width="45%" />
          </View>
          <View style={styles.composerPlaceholder}>
            <View style={styles.placeholderInput}>
              <SkeletonBlock height={48} />
            </View>
            <SkeletonBlock height={48} width={78} />
          </View>
        </Skeleton>
      </SafeAreaView>
    );
  }

  if (!order || !profile) {
    const loadFailed = ordersQuery.isError || profileQuery.isError;
    return (
      <SafeAreaView
        style={styles.root}
        edges={["top", "bottom", "left", "right"]}
      >
        <ChatHeader onBack={goBack} />
        <View style={styles.centerState}>
          <EmptyState
            icon={loadFailed ? "wifi-off" : "message-square"}
            title="Chat is unavailable"
            copy={
              loadFailed
                ? "Check your connection and try again."
                : "This order is not available in your recent history."
            }
            actionLabel={loadFailed ? "Retry" : "Back to orders"}
            onAction={() => {
              if (loadFailed) {
                void profileQuery.refetch();
                void ordersQuery.refetch();
              } else {
                router.replace("/history_tab");
              }
            }}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardRoot}
      >
        <ChatHeader
          onBack={goBack}
          subtitle={`${counterpartLabel} · #${shortId(order.id)}`}
          callLabel={`Call ${counterpartLabel}`}
          onCall={chatActive ? () => void handleCallPress() : undefined}
          callLoading={callLoading}
        />

        {!isAssigned ? (
          <View style={styles.noticeWrap}>
            <InlineNotice
              icon="user-plus"
              title="Chat opens after assignment"
              copy="A buyer and deliverer conversation starts only after another student accepts this order."
            />
          </View>
        ) : !chatActive ? (
          <View style={styles.noticeWrap}>
            <InlineNotice
              icon="archive"
              title="Conversation is read-only"
              copy="This delivery is no longer active. Previous messages remain visible for context."
            />
          </View>
        ) : null}

        <FlatList
          data={messages ?? []}
          keyExtractor={(item) => item.id}
          inverted
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.messageList}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            messagesError ? (
              <View style={styles.emptyMessageWrap}>
                <EmptyState
                  icon="wifi-off"
                  title="Messages could not be loaded"
                  copy="Check your connection and retry."
                  actionLabel="Retry"
                  onAction={() => void refetchMessages()}
                />
              </View>
            ) : (
              <View style={styles.emptyMessageWrap}>
                <EmptyState
                  icon="message-circle"
                  title={
                    chatActive
                      ? `Message the ${counterpartLabel.toLowerCase()}`
                      : "No messages"
                  }
                  copy={
                    chatActive
                      ? "Use chat for pickup details, meeting points, or delivery coordination."
                      : "There are no messages stored for this order."
                  }
                />
              </View>
            )
          }
          renderItem={({ item }) => {
            const isMe = item.senderId === profile.id;
            return (
              <View
                style={[
                  styles.messageRow,
                  isMe ? styles.messageRowMine : styles.messageRowOther,
                ]}
              >
                <View
                  style={[
                    styles.messageBubble,
                    isMe ? styles.messageMine : styles.messageOther,
                  ]}
                >
                  {!isMe ? (
                    <Text style={styles.senderName}>
                      {item.sender.name || counterpartLabel}
                    </Text>
                  ) : null}
                  <Text
                    style={[styles.messageText, isMe && styles.messageTextMine]}
                  >
                    {item.message}
                  </Text>
                  <Text
                    style={[styles.messageTime, isMe && styles.messageTimeMine]}
                  >
                    {new Date(item.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                </View>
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
          {sendError ? (
            <View style={styles.sendErrorWrap}>
              <InlineNotice
                tone="warning"
                icon="alert-circle"
                title="Message not sent"
                copy={sendError}
              />
            </View>
          ) : null}
          <View style={styles.composer}>
            <TextInput
              accessibilityLabel="Order chat message"
              editable={chatActive && !sendMessageMutation.isPending}
              style={styles.input}
              placeholder={
                chatActive ? "Type a message..." : "Chat unavailable"
              }
              placeholderTextColor={colors.faint}
              selectionColor={colors.primary}
              value={message}
              onChangeText={setMessage}
              onSubmitEditing={() => void handleSend()}
              returnKeyType="send"
              multiline
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              disabled={
                !chatActive || sendMessageMutation.isPending || !message.trim()
              }
              onPress={() => void handleSend()}
              style={({ pressed }) => [
                styles.sendButton,
                (!chatActive || !message.trim()) && styles.sendButtonDisabled,
                pressed && chatActive && message.trim() && styles.pressed,
              ]}
            >
              <Feather
                name="send"
                size={16}
                color={
                  chatActive && message.trim() ? colors.white : colors.muted
                }
              />
              <Text
                style={[
                  styles.sendButtonText,
                  (!chatActive || !message.trim()) &&
                    styles.sendButtonTextDisabled,
                ]}
              >
                Send
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ChatHeader({
  onBack,
  subtitle,
  callLabel,
  onCall,
  callLoading = false,
}: {
  onBack: () => void;
  subtitle?: string;
  callLabel?: string;
  onCall?: () => void;
  callLoading?: boolean;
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
        <Feather name="arrow-left" size={21} color={colors.text} aria-hidden />
      </MotionPressable>
      <View style={styles.headerCopy}>
        <Text accessibilityRole="header" style={styles.headerTitle}>
          Order chat
        </Text>
        {subtitle ? (
          <Text style={styles.headerSubtitle}>{subtitle}</Text>
        ) : null}
      </View>
      {callLabel ? (
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={callLabel}
          disabled={!onCall || callLoading}
          onPress={onCall}
          contentStyle={styles.callButton}
          style={({ pressed }) => [
            !onCall && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Feather
            name={callLoading ? "loader" : "phone"}
            size={18}
            color={colors.primary}
            aria-hidden
          />
        </MotionPressable>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    callButton: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    centerState: {
      flex: 1,
      justifyContent: "center",
      padding: 22,
    },
    composer: {
      alignItems: "flex-end",
      alignSelf: "center",
      flexDirection: "row",
      gap: 9,
      maxWidth: layout.detail,
      width: "100%",
    },
    composerPlaceholder: {
      alignItems: "center",
      backgroundColor: colors.panel,
      borderTopColor: colors.border,
      borderTopWidth: 1,
      flexDirection: "row",
      gap: 9,
      padding: 14,
    },
    composerWrap: {
      backgroundColor: colors.panel,
      borderTopColor: colors.border,
      borderTopWidth: 1,
      paddingHorizontal: 14,
      paddingTop: 10,
    },
    disabled: {
      opacity: 0.45,
    },
    emptyMessageWrap: {},
    header: {
      alignItems: "center",
      backgroundColor: colors.bg,
      borderBottomColor: colors.border,
      borderBottomWidth: 1,
      flexDirection: "row",
      gap: 12,
      minHeight: 64,
      paddingHorizontal: 18,
      paddingVertical: 10,
    },
    headerCopy: {
      flex: 1,
    },
    headerSubtitle: {
      color: colors.muted,
      fontSize: 11,
      marginTop: 2,
    },
    headerTitle: {
      color: colors.text,
      fontSize: 18,
      fontWeight: "900",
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
    keyboardRoot: {
      flex: 1,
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
    messageLoading: {
      alignSelf: "center",
      flex: 1,
      justifyContent: "flex-end",
      maxWidth: layout.detail,
      width: "100%",
    },
    messagePlaceholders: { gap: 12, padding: 14 },
    minePlaceholder: { alignItems: "flex-end" },
    messageMine: {
      backgroundColor: colors.action,
      borderBottomRightRadius: 2,
    },
    messageOther: {
      backgroundColor: colors.panel,
      borderBottomLeftRadius: 2,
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
    noticeWrap: {
      alignSelf: "center",
      maxWidth: layout.detail,
      paddingHorizontal: 14,
      paddingTop: 10,
      width: "100%",
    },
    pressed: {
      opacity: 0.78,
    },
    placeholderInput: { flex: 1 },
    root: {
      backgroundColor: colors.bg,
      flex: 1,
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
    sendButtonText: {
      color: colors.white,
      fontSize: 13,
      fontWeight: "900",
    },
    sendButtonDisabled: {
      backgroundColor: colors.panelStrong,
    },
    sendButtonTextDisabled: { color: colors.muted },
    sendErrorWrap: {
      alignSelf: "center",
      marginBottom: 8,
      maxWidth: layout.detail,
      width: "100%",
    },
    senderName: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: "900",
      marginBottom: 4,
    },
  }),
);
