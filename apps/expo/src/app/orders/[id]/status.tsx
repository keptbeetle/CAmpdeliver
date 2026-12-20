import { useEffect, useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { RouterOutputs } from "~/utils/api";
import { FirstGuide } from "~/components/app/BaoGuide";
import { MotionValue } from "~/components/app/cart-motion";
import { OrderScene, useSceneWidth } from "~/components/app/DeliveryArt";
import { badgeReveal, easeMove } from "~/components/app/motion";
import { MotionPressable } from "~/components/app/MotionPressable";
import { useSkeletonPulse } from "~/components/app/skeleton";
import {
  formatCurrency,
  layout,
  radius,
  shortId,
  statusLabels,
} from "~/components/app/theme";
import { Text, TextInput } from "~/components/app/Typography";
import {
  AppButton,
  EmptyState,
  InlineNotice,
  MotionView,
} from "~/components/app/ui";
import { useTrackedOrder } from "~/hooks/use-tracked-order";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { orderGuide } from "~/utils/bao-tour";
import { confirmAppAction, showAppAlert } from "~/utils/dialog";

type Order = RouterOutputs["order"]["myOrders"][number];

type ActionKey =
  | "approve"
  | "cancelBuyer"
  | "availability"
  | "cancelDeliverer"
  | "purchase"
  | "onTheWay"
  | "nearYou"
  | "verify"
  | "confirmPaymentReceived"
  | "reportIssue"
  | null;

const milestones = [
  { label: "Placed", short: "Placed", icon: "shopping-bag" },
  { label: "Accepted", short: "Taken", icon: "user-check" },
  { label: "En route", short: "En route", icon: "navigation" },
  { label: "Handover", short: "Meet", icon: "key" },
  { label: "Delivered", short: "Done", icon: "check-circle" },
] as const;

function getMilestone(status: string) {
  switch (status) {
    case "ACCEPTED":
    case "ITEM_AVAILABLE":
    case "PREPARING":
    case "PURCHASED":
      return 1;
    case "ON_THE_WAY":
      return 2;
    case "NEAR_YOU":
    case "PAYMENT_DUE":
      return 3;
    case "DELIVERED":
    case "COMPLETED":
      return 4;
    default:
      return 0;
  }
}

export default function OrderStatusScreen() {
  const { styles, palette } = useStyles();

  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const actionInFlight = useRef(false);
  const [activeAction, setActiveAction] = useState<ActionKey>(null);
  const [attemptId, setAttemptId] = useState<string>();
  const [otpInput, setOtpInput] = useState("");
  const [issueReason, setIssueReason] = useState("");

  const { data: profile } = useQuery(trpc.auth.getMyProfile.queryOptions());
  const { data: paymentConfig } = useQuery(trpc.payment.config.queryOptions());
  const {
    order,
    waitingForOrder,
    isCurrentScreen,
    isError,
    isFetching,
    refetch,
  } = useTrackedOrder(id, "status");

  const cancelOrderMutation = useMutation(
    trpc.order.cancelOrder.mutationOptions(),
  );
  const confirmAvailabilityMutation = useMutation(
    trpc.order.confirmAvailability.mutationOptions(),
  );
  const rejectOrderMutation = useMutation(
    trpc.order.rejectOrder.mutationOptions(),
  );
  const approval = useMutation(trpc.order.authorizePurchase.mutationOptions());
  const markPurchasedMutation = useMutation(
    trpc.order.markPurchased.mutationOptions(),
  );
  const updateStatusMutation = useMutation(
    trpc.order.updateOrderStatus.mutationOptions(),
  );
  const verifyDeliveryMutation = useMutation(
    trpc.order.verifyDelivery.mutationOptions(),
  );
  const confirmPaymentReceivedMutation = useMutation(
    trpc.order.confirmPaymentReceived.mutationOptions(),
  );
  const reportPaymentIssueMutation = useMutation(
    trpc.order.reportPaymentIssue.mutationOptions(),
  );

  const refreshOrder = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.order.myOrders.queryKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.payment.earnings.queryKey(),
      }),
    ]);
  };

  const runAction = async (
    key: Exclude<ActionKey, null>,
    operation: () => Promise<unknown>,
    errorTitle: string,
  ) => {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setActiveAction(key);
    try {
      await operation();
      await refreshOrder();
    } catch (error) {
      // A missing reply can follow a successful handover or payment.
      // Reconcile from the server without replaying the action.
      void refreshOrder();
      showAppAlert(
        errorTitle,
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      actionInFlight.current = false;
      setActiveAction(null);
    }
  };

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/history_tab");

  if (!order) {
    return (
      <SafeAreaView style={styles.root} edges={["top"]}>
        <TrackingHeader onBack={goBack} />
        <ScrollView contentContainerStyle={styles.content}>
          {waitingForOrder ? (
            <TrackingSkeleton />
          ) : isError ? (
            <EmptyState
              icon="wifi-off"
              title="Order could not be loaded"
              copy="Check your connection and try again."
              actionLabel="Retry"
              onAction={() => void refetch()}
            />
          ) : (
            <EmptyState
              icon="package"
              title="Order not found"
              copy="This order is not in your order history."
              actionLabel="Back to orders"
              onAction={() => router.replace("/history_tab")}
            />
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  const isBuyer = order.buyerId === profile?.id;
  const isDeliverer = order.delivererId === profile?.id;
  const tour = orderGuide(order.id, isBuyer, isDeliverer);
  const isDirectPod = order.paymentModel === "DIRECT_PAY_ON_DELIVERY";
  const databaseReady = paymentConfig?.databaseReady === true;
  const totalDue = order.foodPrice + order.deliveryFee;
  const paid = order.status === "DELIVERED";
  const isTerminal = ["DELIVERED", "COMPLETED", "CANCELLED", "FAILED"].includes(
    order.status,
  );
  const awaiting =
    order.status === "ITEM_AVAILABLE" &&
    order.requiresApproval &&
    !order.purchaseAuthorizedAt;
  const canCancelBeforePurchase =
    !order.purchaseAuthorizedAt &&
    isDirectPod &&
    order.purchasedAt === null &&
    ["BROADCASTED", "ACCEPTED", "ITEM_AVAILABLE"].includes(order.status);
  const canReportPostPurchaseIssue =
    databaseReady &&
    isDirectPod &&
    (isBuyer || isDeliverer) &&
    ((order.status === "ITEM_AVAILABLE" && !!order.purchaseAuthorizedAt) ||
      (order.purchasedAt !== null &&
        ["PURCHASED", "ON_THE_WAY", "NEAR_YOU", "PAYMENT_DUE"].includes(
          order.status,
        ))) &&
    order.paymentReceivedAt === null &&
    (!order.paymentIssueAt || Boolean(order.paymentIssueResolvedAt));

  const confirmBuyerCancel = () =>
    confirmAppAction({
      title: "Cancel this order?",
      illustration: "cancelled",
      message: "Only cancel if the canteen purchase has not been authorised.",
      cancelLabel: "Keep order",
      confirmLabel: "Cancel order",
      destructive: true,
      onConfirm: () =>
        void runAction(
          "cancelBuyer",
          () => cancelOrderMutation.mutateAsync({ orderId: order.id }),
          "Could not cancel order",
        ),
    });

  const confirmDelivererCancel = () =>
    confirmAppAction({
      title: "End this delivery?",
      illustration: "cancelled",
      message:
        "Use this only before canteen purchase, for example when the requested items are unavailable.",
      cancelLabel: "Keep delivery",
      confirmLabel: "End delivery",
      destructive: true,
      onConfirm: () =>
        void runAction(
          "cancelDeliverer",
          () => rejectOrderMutation.mutateAsync({ orderId: order.id }),
          "Could not end delivery",
        ),
    });

  const confirmPurchase = () =>
    confirmAppAction({
      title: "Confirm canteen purchase",
      illustration: "pickup",
      message:
        "Confirm that you paid " +
        formatCurrency(order.foodPrice) +
        " at the canteen from your own money. Normal cancellation ends after this step.",
      cancelLabel: "Not yet",
      confirmLabel: "I paid the canteen",
      onConfirm: () =>
        void runAction(
          "purchase",
          () => markPurchasedMutation.mutateAsync({ orderId: order.id }),
          "Could not confirm purchase",
        ),
    });

  const verifyOtp = () =>
    void runAction(
      "verify",
      () =>
        verifyDeliveryMutation.mutateAsync({
          orderId: order.id,
          attemptId,
          otp: otpInput,
        }),
      "Could not verify handover code",
    );

  const confirmPaymentReceived = () =>
    confirmAppAction({
      title: "Confirm payment received?",
      illustration: "pay",
      message:
        "Confirm that you received " +
        formatCurrency(totalDue) +
        " directly from the buyer. This completes the order and records " +
        formatCurrency(order.deliveryFee) +
        " as your delivery earning.",
      cancelLabel: "Not yet",
      confirmLabel: "Payment received",
      onConfirm: () =>
        void runAction(
          "confirmPaymentReceived",
          () =>
            confirmPaymentReceivedMutation.mutateAsync({
              orderId: order.id,
            }),
          "Could not confirm payment",
        ),
    });

  const submitIssue = () => {
    const reason = issueReason.trim();
    if (reason.length < 3) {
      showAppAlert(
        "Describe the issue",
        "Add a short note explaining the payment problem for admin review.",
      );
      return;
    }
    void runAction(
      "reportIssue",
      async () => {
        await reportPaymentIssueMutation.mutateAsync({
          orderId: order.id,
          reason,
        });
        setIssueReason("");
      },
      "Could not report payment issue",
    );
  };

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <TrackingHeader
        onBack={goBack}
        title={"Order #" + shortId(order.id)}
        canteenName={order.canteenName}
        role={isDeliverer ? "Deliverer" : isBuyer ? "Buyer" : undefined}
      />

      {tour && profile && !isTerminal && isCurrentScreen && (
        <FirstGuide key={profile.id + tour} userId={profile.id} tour={tour} />
      )}
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(32, insets.bottom + 22) },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TrackingCard
          order={order}
          isDeliverer={isDeliverer}
          showMilestones={
            isDirectPod &&
            order.status !== "CANCELLED" &&
            order.status !== "FAILED"
          }
        />

        {isError ? (
          <View style={styles.actionCard}>
            <InlineNotice
              tone="warning"
              icon="wifi-off"
              title="Live updates are delayed"
              copy="You’re seeing the last confirmed status."
            />
            <AppButton
              compact
              tone="quiet"
              label="Retry update"
              loading={isFetching}
              onPress={() => void refetch()}
            />
          </View>
        ) : null}

        {databaseReady && isBuyer && awaiting ? (
          <MotionView style={styles.actionCard}>
            <InlineNotice
              title={
                order.stateExpiresAt
                  ? "Approve by " +
                    new Date(order.stateExpiresAt).toLocaleTimeString()
                  : "Approve the canteen purchase"
              }
              icon="clock"
              tone="warning"
              copy={
                "Your deliverer is waiting. Approve within 90 seconds of availability or the order expires. Pay " +
                formatCurrency(totalDue) +
                " in cash at handover. You cannot cancel after approval."
              }
            />
            <AppButton
              icon="check-circle"
              label={"Approve " + formatCurrency(totalDue)}
              disabled={activeAction !== null}
              loading={activeAction === "approve"}
              onPress={() =>
                confirmAppAction({
                  title: "Authorise the purchase?",
                  message:
                    "Your deliverer can spend " +
                    formatCurrency(order.foodPrice) +
                    " now. You agree to pay " +
                    formatCurrency(totalDue) +
                    " on delivery. This locks cancellation.",
                  confirmLabel: "Approve",
                  cancelLabel: "Go back",
                  onConfirm: () =>
                    void runAction(
                      "approve",
                      () => approval.mutateAsync({ orderId: order.id }),
                      "Could not approve purchase",
                    ),
                })
              }
            />
          </MotionView>
        ) : null}
        {isBuyer &&
        order.status === "ITEM_AVAILABLE" &&
        order.purchaseAuthorizedAt ? (
          <MotionView style={styles.actionCard}>
            <InlineNotice
              icon="check-circle"
              title="Purchase approved"
              copy="Your deliverer can pay the canteen now. Contact them by chat or call if anything changes."
            />
            <AppButton
              label="Report a problem"
              tone="secondary"
              onPress={() => router.push("/support?tab=report" as never)}
            />
          </MotionView>
        ) : null}
        {!isTerminal && order.delivererId ? (
          <MotionView style={styles.toolsCard}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Follow the delivery
            </Text>
            <View style={styles.toolRow}>
              <ToolButton
                icon="map"
                label="Live map"
                onPress={() =>
                  router.push(("/order/" + order.id + "/tracker") as never)
                }
              />
              <ToolButton
                icon="message-square"
                label="Order chat"
                onPress={() =>
                  router.push(("/order/" + order.id + "/chat") as never)
                }
              />
            </View>
          </MotionView>
        ) : null}

        {isBuyer && isDirectPod && order.otp && order.status === "NEAR_YOU" ? (
          <MotionView style={styles.otpCard}>
            <View style={styles.otpIcon}>
              <Feather
                name="key"
                size={19}
                color={palette.primary}
                aria-hidden
              />
            </View>
            <Text style={styles.otpEyebrow}>HANDOVER CODE</Text>
            <Text testID="delivery-otp" style={styles.otpValue}>
              {order.otp}
            </Text>
            <Text style={styles.otpCopy}>
              Share this code only while physically receiving the food. After
              OTP verification, pay {formatCurrency(totalDue)} directly to your
              deliverer.
            </Text>
          </MotionView>
        ) : null}

        {!isDirectPod ? (
          <InlineNotice
            icon="archive"
            title="Legacy payment record"
            copy="This older order keeps its historical financial data for reference. Historical financial actions are read-only in the current app."
          />
        ) : null}

        {paymentConfig?.databaseReady === false ? (
          <InlineNotice
            icon="database"
            tone="warning"
            title="Server upgrade pending"
            copy="Delivery actions are paused until the direct Pay on Delivery database migration is available on the backend."
          />
        ) : null}

        {isDirectPod && order.status !== "CANCELLED" ? (
          <MotionView style={styles.paymentCard}>
            <View style={styles.sectionHeading}>
              <View style={styles.sectionIcon}>
                <Feather
                  name="shield"
                  size={16}
                  color={palette.primary}
                  aria-hidden
                />
              </View>
              <View style={styles.sectionHeadingCopy}>
                <Text style={styles.sectionTitle}>
                  {paid
                    ? "Paid at handover"
                    : isTerminal
                      ? "Payment summary"
                      : isDeliverer
                        ? "Collect at handover"
                        : "Pay at handover"}
                </Text>
              </View>
            </View>

            <SummaryLine
              label="Food subtotal"
              value={formatCurrency(order.foodPrice)}
            />
            <SummaryLine
              label="Delivery fee"
              value={formatCurrency(order.deliveryFee)}
            />
            <View style={styles.summaryDivider} />
            <SummaryLine
              label={
                paid ? "Total paid" : isTerminal ? "Order total" : "Total due"
              }
              value={formatCurrency(totalDue)}
              strong
            />

            {order.status === "PAYMENT_DUE" ? (
              <InlineNotice
                icon="credit-card"
                tone="warning"
                title={
                  isDeliverer
                    ? "Collect " + formatCurrency(totalDue)
                    : "Pay " + formatCurrency(totalDue) + " to your deliverer"
                }
                copy={
                  isDeliverer
                    ? "OTP is verified. Collect the full amount directly from the buyer in cash, then confirm receipt."
                    : "OTP is verified. Pay the full amount directly to your deliverer. CampDeliver does not receive or verify this payment."
                }
              />
            ) : paid ? (
              <InlineNotice
                icon="check-circle"
                tone="success"
                title="Direct payment confirmed"
                copy={
                  "This order is complete. The deliverer's earning is " +
                  formatCurrency(order.deliveryFee) +
                  "."
                }
              />
            ) : isTerminal ? null : (
              <InlineNotice
                icon="info"
                title="No payment needed in the app"
                copy="The deliverer pays the canteen first. Buyer payment becomes due only after the handover OTP is verified."
              />
            )}

            {order.paymentIssueAt ? (
              <InlineNotice
                icon="alert-triangle"
                tone={order.paymentIssueResolvedAt ? "success" : "warning"}
                title={
                  order.paymentIssueResolvedAt
                    ? "Payment issue reviewed"
                    : "Payment issue reported"
                }
                copy={
                  order.paymentIssueResolvedAt
                    ? (order.paymentIssueResolution ??
                      "An administrator reviewed this issue.")
                    : (order.paymentIssueReason ??
                      "An administrator needs to review this handover.")
                }
              />
            ) : null}
          </MotionView>
        ) : null}

        {databaseReady && isDirectPod && isBuyer && canCancelBeforePurchase ? (
          <MotionView style={styles.actionCard}>
            <InlineNotice
              icon="x-circle"
              title="Cancellation is still available"
              copy="You can cancel before approving the purchase. If the canteen cannot fulfil your order, contact your deliverer."
            />
            <AppButton
              label="Cancel order"
              icon="x"
              tone="warning"
              loading={activeAction === "cancelBuyer"}
              disabled={activeAction !== null && activeAction !== "cancelBuyer"}
              onPress={confirmBuyerCancel}
            />
          </MotionView>
        ) : null}

        {databaseReady && isDirectPod && isDeliverer && !isTerminal ? (
          <MotionView style={styles.actionCard}>
            <Text style={styles.sectionEyebrow}>YOUR NEXT ACTION</Text>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Deliverer controls
            </Text>

            {order.status === "ACCEPTED" ? (
              <>
                <InlineNotice
                  icon="shopping-bag"
                  title="Check item availability"
                  copy="Confirm only after the canteen can fulfil the requested items."
                />
                <AppButton
                  label="Items are available"
                  icon="check"
                  loading={activeAction === "availability"}
                  disabled={
                    activeAction !== null && activeAction !== "availability"
                  }
                  onPress={() =>
                    void runAction(
                      "availability",
                      () =>
                        confirmAvailabilityMutation.mutateAsync({
                          orderId: order.id,
                        }),
                      "Could not confirm availability",
                    )
                  }
                />
                <AppButton
                  label="Items unavailable"
                  icon="x"
                  tone="warning"
                  loading={activeAction === "cancelDeliverer"}
                  disabled={
                    activeAction !== null && activeAction !== "cancelDeliverer"
                  }
                  onPress={confirmDelivererCancel}
                />
              </>
            ) : null}

            {awaiting ? (
              <>
                <InlineNotice
                  icon="clock"
                  tone="warning"
                  title="Waiting for buyer approval"
                  copy="Do not spend money yet. The buyer has 90 seconds to approve. If you lose connection, refresh this order before paying."
                />
                <AppButton
                  label="Items unavailable"
                  tone="warning"
                  disabled={!!activeAction}
                  onPress={confirmDelivererCancel}
                />
              </>
            ) : null}
            {order.status === "ITEM_AVAILABLE" && !awaiting ? (
              <>
                <InlineNotice
                  icon="credit-card"
                  tone="warning"
                  title={
                    "Pay " + formatCurrency(order.foodPrice) + " at the canteen"
                  }
                  copy={
                    "Use your own money for the food purchase. At handover you will collect " +
                    formatCurrency(totalDue) +
                    " from the buyer and keep " +
                    formatCurrency(order.deliveryFee) +
                    " as your earning."
                  }
                />
                <AppButton
                  label="I paid the canteen / Confirm purchase"
                  icon="shopping-bag"
                  loading={activeAction === "purchase"}
                  disabled={activeAction !== null}
                  onPress={confirmPurchase}
                />
                <AppButton
                  label="End delivery before purchase"
                  icon="x"
                  tone="warning"
                  loading={activeAction === "cancelDeliverer"}
                  disabled={
                    activeAction !== null && activeAction !== "cancelDeliverer"
                  }
                  onPress={confirmDelivererCancel}
                />
              </>
            ) : null}

            {order.status === "PURCHASED" ? (
              <>
                <InlineNotice
                  tone="success"
                  icon="check-circle"
                  title="Canteen purchase confirmed"
                  copy="Normal cancellation is now disabled. Continue to the fixed delivery point."
                />
                <AppButton
                  label="Start delivery"
                  icon="navigation"
                  loading={activeAction === "onTheWay"}
                  disabled={
                    activeAction !== null && activeAction !== "onTheWay"
                  }
                  onPress={() =>
                    void runAction(
                      "onTheWay",
                      () =>
                        updateStatusMutation.mutateAsync({
                          orderId: order.id,
                          status: "ON_THE_WAY",
                        }),
                      "Could not start delivery",
                    )
                  }
                />
              </>
            ) : null}

            {order.status === "ON_THE_WAY" ? (
              <>
                <InlineNotice
                  icon="map-pin"
                  title="Deliver to the fixed drop-off"
                  copy="Use the live map and chat. Mark Near You only when you reach the handover point."
                />
                <AppButton
                  label="Mark near you"
                  icon="map-pin"
                  loading={activeAction === "nearYou"}
                  disabled={activeAction !== null && activeAction !== "nearYou"}
                  onPress={() =>
                    void runAction(
                      "nearYou",
                      () =>
                        updateStatusMutation.mutateAsync({
                          orderId: order.id,
                          status: "NEAR_YOU",
                        }),
                      "Could not update arrival",
                    )
                  }
                />
              </>
            ) : null}

            {order.status === "NEAR_YOU" ? (
              <>
                <InlineNotice
                  tone="success"
                  icon="key"
                  title="Verify handover OTP first"
                  copy="Ask the buyer for the 4-digit code while physically handing over the food. Payment becomes due only after this succeeds."
                />
                <View style={styles.otpInputRow}>
                  <TextInput
                    value={otpInput}
                    onChangeText={(value) => {
                      setAttemptId(globalThis.expo.uuidv4());
                      setOtpInput(value.replace(/\D/g, "").slice(0, 4));
                    }}
                    keyboardType="number-pad"
                    maxLength={4}
                    accessibilityLabel="Delivery OTP"
                    placeholder="0000"
                    placeholderTextColor={palette.muted}
                    style={styles.otpInput}
                  />
                  <View style={styles.verifyAction}>
                    <AppButton
                      label="Verify"
                      loading={activeAction === "verify"}
                      disabled={otpInput.length !== 4 || activeAction !== null}
                      onPress={verifyOtp}
                    />
                  </View>
                </View>
              </>
            ) : null}

            {order.status === "PAYMENT_DUE" ? (
              <>
                <AppButton
                  label={"Payment received · " + formatCurrency(totalDue)}
                  icon="check-circle"
                  loading={activeAction === "confirmPaymentReceived"}
                  disabled={
                    activeAction !== null &&
                    activeAction !== "confirmPaymentReceived"
                  }
                  onPress={confirmPaymentReceived}
                />
              </>
            ) : null}
          </MotionView>
        ) : null}

        {canReportPostPurchaseIssue ? (
          <MotionView style={styles.actionCard}>
            <InlineNotice
              icon="alert-triangle"
              tone="warning"
              title={
                order.status === "PAYMENT_DUE"
                  ? "Problem with payment or handover?"
                  : "Problem after canteen purchase?"
              }
              copy="Report a delivery or handover problem for admin review. Contact the other student first if possible."
            />
            <TextInput
              value={issueReason}
              onChangeText={setIssueReason}
              editable={activeAction === null}
              accessibilityLabel="Describe the delivery, handover, or payment problem"
              placeholder="Describe the delivery, handover, or payment problem"
              placeholderTextColor={palette.muted}
              multiline
              maxLength={300}
              style={styles.issueInput}
            />
            <AppButton
              label="Report handover issue"
              icon="alert-triangle"
              tone="warning"
              loading={activeAction === "reportIssue"}
              disabled={activeAction !== null || issueReason.trim().length < 3}
              onPress={submitIssue}
            />
          </MotionView>
        ) : null}

        <MotionView style={styles.summaryCard}>
          <Text style={styles.sectionEyebrow}>ORDER DETAILS</Text>
          <SummaryLine label="Canteen" value={order.canteenName} />
          <SummaryLine label="Food" value={formatCurrency(order.foodPrice)} />
          <SummaryLine
            label="Delivery fee"
            value={formatCurrency(order.deliveryFee)}
          />
          <SummaryLine
            label="Platform fee"
            value={formatCurrency(order.platformFee)}
          />
          <View style={styles.summaryDivider} />
          <SummaryLine
            label={
              isDirectPod && order.status !== "CANCELLED"
                ? "Pay on Delivery total"
                : "Original order total"
            }
            value={formatCurrency(
              isDirectPod
                ? totalDue
                : order.foodPrice + order.deliveryFee + order.platformFee,
            )}
            strong
          />
        </MotionView>
      </ScrollView>
    </SafeAreaView>
  );
}

function TrackingHeader({
  onBack,
  title = "Track order",
  canteenName,
  role,
}: {
  onBack: () => void;
  title?: string;
  canteenName?: string;
  role?: "Buyer" | "Deliverer";
}) {
  const { styles, palette } = useStyles();

  return (
    <View style={styles.headerSurface}>
      <View style={styles.header}>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={onBack}
          style={({ pressed }) => pressed && styles.pressed}
          contentStyle={styles.iconButton}
        >
          <Feather
            name="arrow-left"
            size={21}
            color={palette.ink}
            aria-hidden
          />
        </MotionPressable>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>{title}</Text>
          {canteenName ? (
            <Text style={styles.headerSubtitle}>{canteenName}</Text>
          ) : null}
        </View>
        {role ? (
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>{role}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function TrackingCard({
  order,
  isDeliverer,
  showMilestones,
}: {
  order: Order;
  isDeliverer: boolean;
  showMilestones: boolean;
}) {
  const { colors, palette, styles } = useStyles();

  const current = getMilestone(order.status);
  const reduced = useReducedMotion();
  const completed =
    order.status === "DELIVERED" || order.status === "COMPLETED";
  const needsAttention =
    order.status === "FAILED" || order.status === "PAYMENT_DUE";
  const cancelled = order.status === "CANCELLED";
  const statusColor = cancelled
    ? colors.danger
    : needsAttention
      ? colors.warning
      : palette.primary;
  const statusSurface = cancelled
    ? colors.dangerSoft
    : needsAttention
      ? colors.warningSoft
      : palette.surface;
  const statusIcon = cancelled
    ? "slash"
    : order.status === "FAILED"
      ? "alert-triangle"
      : completed
        ? "check-circle"
        : order.status === "NEAR_YOU"
          ? "map-pin"
          : milestones[current].icon;

  return (
    <View style={styles.statusCard}>
      <View style={styles.statusIntro}>
        <View style={styles.statusTop}>
          <Animated.View
            key={order.status}
            style={[
              styles.statusBadge,
              { backgroundColor: statusSurface },
              !reduced && badgeReveal,
            ]}
          >
            <Feather
              name={statusIcon}
              size={15}
              color={statusColor}
              aria-hidden
            />
            <Text style={[styles.statusLabel, { color: statusColor }]}>
              {statusLabels[order.status] ?? order.status}
            </Text>
          </Animated.View>
          {showMilestones ? (
            <Text style={styles.progressCaption}>
              Step {current + 1} of {milestones.length}
            </Text>
          ) : null}
          <Text testID="order-status" style={styles.rawStatus} aria-hidden>
            {order.status}
          </Text>
        </View>

        <View accessibilityLiveRegion="polite" aria-live="polite">
          <MotionValue
            value={headline(order, isDeliverer)}
            style={styles.statusTitle}
            accessibilityRole="header"
          />
        </View>
        {!isDeliverer &&
          order.delivererName?.trim() &&
          !completed &&
          !cancelled &&
          !needsAttention && (
            <Text
              style={[
                styles.statusCopy,
                { fontWeight: "800", color: palette.primary },
              ]}
            >
              {order.delivererName.trim()} will deliver your food.
            </Text>
          )}
        <Text style={styles.statusCopy}>{statusCopy(order, isDeliverer)}</Text>
      </View>
      <OrderScene status={order.status} />
      <View style={styles.journey}>
        {showMilestones ? (
          <TrackingTimeline current={current} completed={completed} />
        ) : null}

        {order.deliveryLocationName ? (
          <View style={styles.dropOff}>
            <Feather
              name="map-pin"
              size={17}
              color={palette.primary}
              aria-hidden
            />
            <View style={styles.dropOffCopy}>
              <Text style={styles.dropOffLabel}>Drop-off</Text>
              <Text style={styles.dropOffName}>
                {order.deliveryLocationName}
              </Text>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function TrackingTimeline({
  current,
  completed,
}: {
  current: number;
  completed: boolean;
}) {
  const { styles, palette } = useStyles();

  const reduceMotion = useReducedMotion();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 360;
  const percent = (current / (milestones.length - 1)) * 100;
  const progress = useSharedValue(percent);
  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: progress.get() / 100 }],
  }));

  useEffect(() => {
    progress.set(
      reduceMotion
        ? percent
        : withTiming(percent, {
            duration: 260,
            easing: easeMove,
            reduceMotion: ReduceMotion.System,
          }),
    );
    return () => cancelAnimation(progress);
  }, [percent, progress, reduceMotion]);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Delivery progress"
      accessibilityValue={{
        min: 1,
        now: current + 1,
        max: milestones.length,
        text: milestones[current]?.label,
      }}
      style={styles.timeline}
    >
      <View style={styles.timelineTrack} aria-hidden>
        <Animated.View
          testID="delivery-progress-fill"
          style={[styles.timelineFill, fill]}
        />
      </View>
      {milestones.map((step, index) => {
        const done = index < current || completed;
        const active = index === current && !completed;
        return (
          <View key={step.label} style={styles.step} aria-hidden>
            <Animated.View
              key={done ? "done" : active ? "current" : "waiting"}
              style={[
                styles.stepNode,
                !reduceMotion && (active || done) && badgeReveal,
                done && styles.stepDone,
                active && styles.stepCurrent,
              ]}
            >
              <Feather
                name={done ? "check" : step.icon}
                size={15}
                color={
                  done
                    ? palette.onAction
                    : active
                      ? palette.primary
                      : palette.muted
                }
                aria-hidden
              />
            </Animated.View>
            <Text
              style={[
                styles.stepLabel,
                (done || active) && styles.stepLabelActive,
              ]}
            >
              {compact ? step.short : step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function TrackingSkeleton() {
  const { styles } = useStyles();

  const pulse = useSkeletonPulse();
  const sceneWidth = useSceneWidth();

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading order tracking"
      accessibilityState={{ busy: true }}
      style={styles.loadingSections}
    >
      <View style={styles.statusCard}>
        <Animated.View style={[styles.skeletonHead, pulse]}>
          <View style={[styles.skeleton, styles.skeletonBadge]} />
          <View style={[styles.skeleton, styles.skeletonStepCount]} />
          <View style={[styles.skeleton, styles.skeletonHeadline]} />
          <View style={[styles.skeleton, styles.skeletonCopy]} />
        </Animated.View>
        <Animated.View
          style={[styles.skeleton, { height: sceneWidth * 0.82 }, pulse]}
        />
        <View style={styles.journey}>
          <Animated.View style={[styles.timeline, pulse]}>
            <View style={[styles.timelineTrack, styles.skeleton]} />
            {milestones.map((step) => (
              <View key={step.label} style={styles.step}>
                <View
                  style={[
                    styles.stepNode,
                    styles.skeleton,
                    styles.skeletonNode,
                  ]}
                />
                <View style={[styles.skeleton, styles.skeletonLabel]} />
              </View>
            ))}
          </Animated.View>
          <Animated.View style={[styles.dropOff, pulse]}>
            <View style={[styles.skeleton, styles.skeletonDropOff]} />
          </Animated.View>
        </View>
      </View>
      <View style={styles.paymentCard}>
        <Animated.View style={[styles.skeletonDetails, pulse]}>
          <View style={[styles.skeleton, styles.skeletonDetailTitle]} />
          {[0, 1, 2].map((row) => (
            <View key={row} style={styles.summaryLine}>
              <View style={[styles.skeleton, styles.skeletonDetailLabel]} />
              <View style={[styles.skeleton, styles.skeletonDetailValue]} />
            </View>
          ))}
        </Animated.View>
      </View>
    </View>
  );
}

function ToolButton({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  onPress: () => void;
}) {
  const { styles, palette } = useStyles();

  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.toolWrap, pressed && styles.pressed]}
      contentStyle={styles.toolButton}
    >
      <View style={styles.toolIcon}>
        <Feather name={icon} size={17} color={palette.primary} aria-hidden />
      </View>
      <Text style={styles.toolLabel}>{label}</Text>
    </MotionPressable>
  );
}

function SummaryLine({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  const { styles } = useStyles();

  return (
    <View style={[styles.summaryLine, strong && styles.summaryTotal]}>
      <Text style={[styles.summaryLabel, strong && styles.summaryStrong]}>
        {label}
      </Text>
      <Text style={[styles.summaryValue, strong && styles.summaryStrong]}>
        {value}
      </Text>
    </View>
  );
}

function headline(order: Order, isDeliverer: boolean) {
  if (
    order.status === "ITEM_AVAILABLE" &&
    order.requiresApproval &&
    !order.purchaseAuthorizedAt
  )
    return isDeliverer ? "Waiting for approval" : "Confirm your order";
  switch (order.status) {
    case "BROADCASTED":
      return "Finding a nearby deliverer";
    case "ACCEPTED":
      return isDeliverer ? "Check the canteen" : "Deliverer found";
    case "ITEM_AVAILABLE":
    case "PREPARING":
      return isDeliverer
        ? "Purchase the food at the canteen"
        : "Your items are available";
    case "PURCHASED":
      return isDeliverer ? "Purchase confirmed" : "Canteen purchase complete";
    case "ON_THE_WAY":
      return isDeliverer ? "Deliver to the buyer" : "Your order is on the way";
    case "NEAR_YOU":
      return isDeliverer
        ? "Verify the handover code"
        : "Your deliverer is nearby";
    case "PAYMENT_DUE":
      return isDeliverer
        ? "Collect payment from the buyer"
        : "Pay your deliverer directly";
    case "DELIVERED":
    case "COMPLETED":
      return "Delivery completed";
    case "CANCELLED":
      return "Order cancelled";
    case "FAILED":
      return "Order needs admin review";
    default:
      return statusLabels[order.status] ?? order.status;
  }
}

function statusCopy(order: Order, isDeliverer: boolean) {
  if (
    order.status === "ITEM_AVAILABLE" &&
    order.requiresApproval &&
    !order.purchaseAuthorizedAt
  )
    return isDeliverer
      ? "Wait for buyer approval before paying the canteen."
      : "Confirm now so your deliverer can pay the canteen.";
  switch (order.status) {
    case "BROADCASTED":
      return "We’re looking for a student near the canteen to bring you your food.";
    case "ACCEPTED":
      return isDeliverer
        ? "Check whether the canteen can fulfil the requested items."
        : "The deliverer is checking item availability.";
    case "ITEM_AVAILABLE":
    case "PREPARING":
      return isDeliverer
        ? "Pay the canteen from your own money, then confirm the purchase."
        : "No payment is due yet. You will pay the deliverer only at handover after OTP verification.";
    case "PURCHASED":
      return "Your deliverer has paid the canteen. You can no longer cancel this order.";
    case "ON_THE_WAY":
      return isDeliverer
        ? "Head to the drop-off point. Use the live map or message the buyer if you need directions."
        : "Follow the live map or message your deliverer if they need directions.";
    case "NEAR_YOU":
      return "The handover OTP must be verified before buyer payment becomes due.";
    case "PAYMENT_DUE":
      return isDeliverer
        ? "Collect food reimbursement plus your delivery fee directly from the buyer, then confirm receipt."
        : "Pay the full order amount directly to the deliverer. CAmpDeliver does not handle this payment.";
    case "DELIVERED":
    case "COMPLETED":
      return order.paymentModel === "DIRECT_PAY_ON_DELIVERY"
        ? "Your handover and payment are confirmed."
        : "Your campus delivery is complete.";
    case "CANCELLED":
      return order.cancellationReason ?? "This order ended before delivery.";
    case "FAILED":
      return "An admin needs to check what happened with this delivery.";
    default:
      return "Check back for the next delivery update.";
  }
}

const useStyles = createThemedStyles(({ palette }) =>
  StyleSheet.create({
    actionCard: {
      borderColor: palette.line,
      borderWidth: 1,
      backgroundColor: palette.surface,
      borderRadius: radius.xl,
      gap: 12,
      padding: 14,
    },
    content: {
      alignSelf: "center",
      gap: 13,
      maxWidth: layout.detail,
      paddingHorizontal: layout.gutter,
      paddingBottom: layout.gutter,
      width: "100%",
    },
    dropOff: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 9,
      minHeight: 49,
      paddingHorizontal: 11,
      paddingVertical: 8,
    },
    dropOffCopy: { flex: 1, gap: 2, minWidth: 0 },
    dropOffLabel: { color: palette.muted, fontSize: 11, fontWeight: "600" },
    dropOffName: { color: palette.ink, fontSize: 13, fontWeight: "800" },
    header: {
      alignItems: "center",
      alignSelf: "center",
      flexDirection: "row",
      gap: 12,
      maxWidth: layout.detail,
      minHeight: 68,
      paddingHorizontal: layout.gutter,
      paddingVertical: 8,
      width: "100%",
    },
    headerCopy: { flex: 1, gap: 2, minWidth: 0 },
    headerSubtitle: { color: palette.muted, fontSize: 13 },
    headerSurface: { borderBottomColor: palette.line, borderBottomWidth: 1 },
    headerTitle: {
      color: palette.ink,
      fontSize: 20,
      fontWeight: "900",
      letterSpacing: -0.4,
    },
    iconButton: {
      backgroundColor: palette.soft,
      borderRadius: radius.lg,
      alignItems: "center",
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    issueInput: {
      backgroundColor: palette.surface,
      borderColor: palette.inputBorder,
      borderRadius: radius.md,
      borderWidth: 1,
      color: palette.ink,
      fontSize: 15,
      minHeight: 78,
      padding: 12,
      textAlignVertical: "top",
    },
    loadingSections: { gap: 13 },
    otpCard: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderColor: palette.line,
      borderRadius: radius.lg,
      borderWidth: 1,
      padding: 17,
    },
    otpCopy: {
      color: palette.muted,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 7,
      maxWidth: 385,
      textAlign: "center",
    },
    otpEyebrow: {
      color: palette.primary,
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.65,
      marginTop: 8,
    },
    otpIcon: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderRadius: radius.md,
      height: 40,
      justifyContent: "center",
      width: 40,
    },
    otpInput: {
      backgroundColor: palette.background,
      borderColor: palette.inputBorder,
      borderRadius: radius.md,
      borderWidth: 1,
      color: palette.ink,
      flex: 1,
      fontSize: 23,
      fontWeight: "900",
      height: 52,
      letterSpacing: 8,
      paddingHorizontal: 14,
      textAlign: "center",
    },
    otpInputRow: { alignItems: "center", flexDirection: "row", gap: 10 },
    otpValue: {
      color: palette.ink,
      fontSize: 35,
      fontVariant: ["tabular-nums"],
      fontWeight: "900",
      letterSpacing: 7,
      marginTop: 4,
    },
    paymentCard: {
      borderColor: palette.line,
      borderWidth: 1,
      backgroundColor: palette.surface,
      borderRadius: radius.xl,
      gap: 10,
      padding: 14,
    },
    pressed: { opacity: 0.8 },
    progressCaption: { color: palette.muted, fontSize: 12, fontWeight: "700" },
    rawStatus: { display: "none" },
    rolePill: {
      backgroundColor: palette.selected,
      borderRadius: radius.md,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    roleText: { color: palette.primary, fontSize: 12, fontWeight: "800" },
    root: { backgroundColor: palette.background, flex: 1 },
    sectionEyebrow: {
      color: palette.primary,
      fontSize: 11,
      fontWeight: "800",
      letterSpacing: 0.65,
    },
    sectionHeading: { alignItems: "center", flexDirection: "row", gap: 10 },
    sectionHeadingCopy: { flex: 1 },
    sectionIcon: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderRadius: radius.sm,
      height: 34,
      justifyContent: "center",
      width: 34,
    },
    sectionTitle: {
      color: palette.ink,
      fontSize: 17,
      fontWeight: "800",
      letterSpacing: -0.25,
    },
    skeleton: { backgroundColor: palette.heroAccent, borderRadius: radius.sm },
    skeletonBadge: { height: 28, width: "53%" },
    skeletonCopy: { height: 15, width: "76%" },
    skeletonDetailLabel: { height: 13, width: "35%" },
    skeletonDetailTitle: { height: 20, marginBottom: 4, width: "55%" },
    skeletonDetailValue: { height: 13, width: 60 },
    skeletonDetails: { gap: 12 },
    skeletonDropOff: { height: 16, width: "68%" },
    skeletonHead: {
      padding: 16,
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      justifyContent: "space-between",
    },
    skeletonHeadline: { height: 29, width: "92%" },
    skeletonLabel: { height: 9, marginTop: 6, width: "65%" },
    skeletonNode: { borderRadius: radius.circle, borderWidth: 0 },
    skeletonStepCount: { height: 12, width: "20%" },
    statusBadge: {
      alignItems: "center",
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 6,
      maxWidth: "100%",
      paddingHorizontal: 9,
      paddingVertical: 6,
    },
    statusCard: {
      marginTop: 12,
      backgroundColor: palette.sky,
      overflow: "hidden",
      borderRadius: radius.xl,
    },
    statusIntro: {
      paddingBottom: 6,
      paddingHorizontal: layout.gutter,
      paddingTop: 16,
      gap: 8,
    },
    journey: {
      borderRadius: radius.lg,
      backgroundColor: palette.ground,
      gap: 12,
      padding: 12,
      paddingTop: 6,
    },

    statusCopy: { color: palette.ink, fontSize: 14, lineHeight: 21 },
    statusLabel: { flexShrink: 1, fontSize: 12, fontWeight: "800" },
    statusTitle: {
      color: palette.ink,
      fontSize: 25,
      fontWeight: "900",
      letterSpacing: -0.7,
    },
    statusTop: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 7,
      justifyContent: "space-between",
    },
    step: { alignItems: "center", flex: 1, minWidth: 0, paddingHorizontal: 2 },
    stepCurrent: {
      backgroundColor: palette.currentStep,
      borderColor: palette.primary,
      borderWidth: 2,
    },
    stepDone: { backgroundColor: palette.action, borderColor: palette.primary },
    stepLabel: {
      color: palette.muted,
      fontSize: 11,
      fontWeight: "700",
      marginTop: 6,
      textAlign: "center",
    },
    stepLabelActive: { color: palette.primary, fontWeight: "800" },
    stepNode: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderColor: palette.heroAccent,
      borderRadius: radius.circle,
      borderWidth: 1,
      height: 33,
      justifyContent: "center",
      width: 33,
    },
    summaryCard: {
      borderColor: palette.line,
      borderWidth: 1,
      backgroundColor: palette.surface,
      borderRadius: radius.xl,
      gap: 10,
      padding: 14,
    },
    summaryDivider: { backgroundColor: palette.line, height: 1 },
    summaryLabel: { color: palette.muted, flex: 1, fontSize: 13 },
    summaryLine: {
      alignItems: "center",
      flexDirection: "row",
      gap: 12,
      justifyContent: "space-between",
    },
    summaryStrong: { color: palette.primary, fontWeight: "900" },
    summaryTotal: {
      backgroundColor: palette.soft,
      borderRadius: radius.sm,
      minHeight: 42,
      padding: 9,
    },
    summaryValue: {
      color: palette.ink,
      flexShrink: 1,
      fontSize: 13,
      fontWeight: "800",
      textAlign: "right",
    },
    timeline: { flexDirection: "row", minHeight: 54, marginTop: 3 },
    timelineFill: {
      transformOrigin: "left center",
      backgroundColor: palette.action,
      borderRadius: radius.md,
      height: "100%",
    },
    timelineTrack: {
      backgroundColor: palette.heroAccent,
      borderRadius: radius.md,
      height: 4,
      left: "10%",
      overflow: "hidden",
      position: "absolute",
      right: "10%",
      top: 15,
    },
    toolButton: {
      alignItems: "center",
      backgroundColor: palette.background,
      borderColor: palette.line,
      borderRadius: radius.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: 7,
      minHeight: 48,
      paddingHorizontal: 7,
      paddingVertical: 6,
    },
    toolIcon: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderRadius: radius.sm,
      height: 31,
      justifyContent: "center",
      width: 31,
    },
    toolLabel: { color: palette.ink, flex: 1, fontSize: 13, fontWeight: "800" },
    toolRow: { flexDirection: "row", gap: 8 },
    toolWrap: { flex: 1, minWidth: 0 },
    toolsCard: {
      borderColor: palette.line,
      borderWidth: 1,
      backgroundColor: palette.surface,
      borderRadius: radius.xl,
      gap: 9,
      padding: 14,
    },
    verifyAction: { minWidth: 104 },
  }),
);
