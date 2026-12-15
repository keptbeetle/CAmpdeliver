import { useState } from "react";
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { MessageThread } from "~/components/app/MessageThread";
import { MotionPressable } from "~/components/app/MotionPressable";
import { Skeleton, SkeletonBlock } from "~/components/app/skeleton";
import { layout, radius, shortId } from "~/components/app/theme";
import { Text } from "~/components/app/Typography";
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
  const { styles } = useStyles();

  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [callLoading, setCallLoading] = useState(false);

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

        <MessageThread
          key={id}
          thread={"order:" + id}
          userId={profile.id}
          rows={messages ?? []}
          active={chatActive}
          peer={counterpartLabel}
          error={messagesError}
          refresh={() => void refetchMessages()}
          send={async (row) => {
            const input = { orderId: id, message: row.message };
            try {
              return await sendMessageMutation.mutateAsync({
                ...input,
                clientMessageId: row.id,
              });
            } catch (error) {
              // Older servers reject unknown fields before inserting anything.
              // Never resend automatically on a timeout or ambiguous failure.
              if (
                error instanceof Error &&
                /unrecognized_key/i.test(error.message) &&
                error.message.includes("clientMessageId")
              )
                return sendMessageMutation.mutateAsync(input);
              throw error;
            }
          }}
        />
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
    composerPlaceholder: {
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      alignItems: "center",
      backgroundColor: colors.panel,
      borderTopColor: colors.border,
      borderTopWidth: 1,
      flexDirection: "row",
      gap: 9,
      padding: 14,
    },
    disabled: {
      opacity: 0.45,
    },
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
    keyboardRoot: {
      flex: 1,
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
  }),
);
