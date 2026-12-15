import type { ReactNode } from "react";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { distanceMetres } from "@acme/api/delivery-eligibility";

import {
  cartControlWidth,
  CartStepper,
  MotionValue,
} from "~/components/app/cart-motion";
import { MotionPressable } from "~/components/app/MotionPressable";
import { useSkeletonPulse } from "~/components/app/skeleton";
import { formatCurrency, layout, radius } from "~/components/app/theme";
import { Text, TextInput } from "~/components/app/Typography";
import { useCart } from "~/components/cart/CartContext";
import { locationService } from "~/platform/location";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { checkCampusLocation } from "~/utils/campus-location";
import { showAppAlert } from "~/utils/dialog";

type CheckoutStage = "idle" | "locating" | "broadcasting";

interface NearestLandmark {
  name: string;
  distance: number;
  radius: number;
}

const amountReveal = FadeIn.duration(200).reduceMotion(ReduceMotion.System);

export default function CheckoutScreen() {
  const { styles, palette } = useStyles();

  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 850;
  const queryClient = useQueryClient();
  const {
    items,
    canteenId,
    canteenName,
    totalItems,
    totalPrice,
    addItem,
    removeItem,
    clearCart,
  } = useCart();
  const [instructions, setInstructions] = useState("");
  const [stage, setStage] = useState<CheckoutStage>("idle");

  const hasItems = items.length > 0;
  const { data: landmarks } = useQuery({
    ...trpc.landmark.list.queryOptions(),
    enabled: hasItems,
  });
  const paymentConfigQuery = useQuery({
    ...trpc.payment.config.queryOptions(),
    enabled: hasItems,
  });
  const createOrderMutation = useMutation(
    trpc.order.createOrder.mutationOptions(),
  );
  const paymentError = paymentConfigQuery.isError;
  const paymentConfig = paymentError ? undefined : paymentConfigQuery.data;
  const paymentLoading = hasItems && paymentConfigQuery.isPending;
  const finalAmount = paymentConfig
    ? totalPrice +
      paymentConfig.deliveryFeePaise +
      paymentConfig.platformFeePaise
    : null;
  const databaseReady = paymentConfig?.databaseReady === true;
  const busy = stage !== "idle" || createOrderMutation.isPending;
  const pulse = useSkeletonPulse(paymentLoading);

  const placeOrder = async () => {
    if (busy) return;
    if (!databaseReady) {
      showAppAlert(
        "Payment upgrade pending",
        "CAmpDeliver is connected, but new orders are paused until the server database migration is applied.",
      );
      return;
    }
    if (!canteenId || items.length === 0) {
      showAppAlert("Cart is empty", "Add dishes before placing an order.");
      return;
    }

    setStage("locating");
    try {
      // Signup is optional. Always check the actual drop-off before ordering.
      const location = await checkCampusLocation(locationService);
      if (location.status !== "inside") {
        const messages = {
          denied:
            "Allow location access in settings to confirm your campus drop-off.",
          unavailable:
            "Turn on location services and try again in an open area.",
          uncertain:
            "We couldn’t confirm your drop-off. Enable precise location and try again.",
          outside:
            "We deliver only on the IIITDMJ campus. Try again when you’re back.",
        };
        showAppAlert(
          location.status === "outside"
            ? "You’re outside the delivery area"
            : "Check your location",
          messages[location.status] + " Your items are still in the cart.",
        );
        return;
      }
      const { latitude: deliveryLatitude, longitude: deliveryLongitude } =
        location.point;

      let nearest: NearestLandmark | null = null;
      for (const landmark of landmarks ?? []) {
        const distance = distanceMetres(
          deliveryLatitude,
          deliveryLongitude,
          landmark.latitude,
          landmark.longitude,
        );

        if (!nearest || distance < nearest.distance) {
          nearest = {
            name: landmark.name,
            distance,
            radius: landmark.radius,
          };
        }
      }

      let deliveryLocationName = "Current location";
      if (nearest) {
        deliveryLocationName =
          nearest.distance <= nearest.radius
            ? nearest.name
            : `Near ${nearest.name}`;
      }

      const trimmedInstructions = instructions.trim();
      if (trimmedInstructions) {
        deliveryLocationName = `${deliveryLocationName} - ${trimmedInstructions}`;
      }

      setStage("broadcasting");
      const order = await createOrderMutation.mutateAsync({
        canteenId,
        items: items.map((item) => ({
          menuItemId: item.id,
          quantity: item.quantity,
        })),
        deliveryLocationName,
        deliveryLatitude,
        deliveryLongitude,
      });

      await queryClient.invalidateQueries({
        queryKey: trpc.order.myOrders.queryKey(),
      });
      clearCart();
      router.replace(`/orders/${order.id}/status` as never);
    } catch (error) {
      showAppAlert(
        "Order was not placed",
        error instanceof Error
          ? error.message
          : "Check your connection and try again. Your cart is still here.",
      );
    } finally {
      setStage("idle");
    }
  };

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/");
  const buttonDisabled = busy || (!databaseReady && !paymentError);
  const itemCount = totalItems + (totalItems === 1 ? " item" : " items");

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardRoot}
      >
        <View style={styles.headerSurface}>
          <View style={styles.header}>
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              disabled={busy}
              onPress={goBack}
              style={({ pressed }) => [
                pressed && styles.pressed,
                busy && styles.disabled,
              ]}
              contentStyle={styles.backButton}
            >
              <Feather
                name="arrow-left"
                size={21}
                color={palette.ink}
                aria-hidden
              />
            </MotionPressable>
            <View style={styles.headerCopy}>
              <Text accessibilityRole="header" style={styles.headerTitle}>
                Checkout
              </Text>
              {canteenName ? (
                <Text style={styles.headerSubtitle}>{canteenName}</Text>
              ) : null}
            </View>
            {hasItems ? (
              <View style={styles.itemPill}>
                <MotionValue value={itemCount} style={styles.itemPillText} />
              </View>
            ) : null}
          </View>
        </View>

        {!hasItems && !busy ? (
          <ScrollView
            contentContainerStyle={[styles.content, styles.emptyWrap]}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.emptyCart}>
              <View style={styles.emptyIcon}>
                <Feather
                  name="shopping-bag"
                  size={26}
                  color={palette.primary}
                  aria-hidden
                />
              </View>
              <Text accessibilityRole="header" style={styles.emptyTitle}>
                Your cart is empty
              </Text>
              <Text style={styles.emptyCopy}>
                Pick something from a campus canteen to get started.
              </Text>
              <MotionPressable
                accessibilityRole="button"
                onPress={() => router.replace("/")}
                style={({ pressed }) => pressed && styles.pressed}
                contentStyle={styles.emptyButton}
              >
                <Text style={styles.placeText}>Browse canteens</Text>
                <Feather
                  name="arrow-right"
                  size={16}
                  color={palette.onAction}
                  aria-hidden
                />
              </MotionPressable>
            </View>
          </ScrollView>
        ) : (
          <>
            <ScrollView
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View
                style={[
                  styles.checkoutColumns,
                  wide && styles.checkoutColumnsWide,
                ]}
              >
                <View
                  style={[
                    styles.checkoutColumn,
                    wide && styles.checkoutColumnWide,
                  ]}
                >
                  <Section title="Order summary" icon="shopping-bag">
                    {items.map((item) => (
                      <View key={item.id} style={styles.itemRow}>
                        <View style={styles.itemCopy}>
                          <Text style={styles.itemName}>{item.name}</Text>
                          <MotionValue
                            value={formatCurrency(item.price * item.quantity)}
                            style={styles.itemPrice}
                          />
                        </View>
                        <View style={styles.stepperWrap}>
                          <CartStepper
                            name={item.name}
                            quantity={item.quantity}
                            disabled={busy}
                            onAdd={() => addItem(item)}
                            onRemove={() => removeItem(item.id)}
                          />
                        </View>
                      </View>
                    ))}
                  </Section>
                </View>

                <View
                  style={[
                    styles.checkoutColumn,
                    wide && styles.checkoutColumnWide,
                  ]}
                >
                  <Section title="Delivery point" icon="map-pin">
                    <View style={styles.locationInfo}>
                      <Feather
                        name="crosshair"
                        size={17}
                        color={palette.primary}
                        aria-hidden
                      />
                      <View style={styles.noticeCopy}>
                        <Text style={styles.noticeTitle}>
                          Auto GPS Location
                        </Text>
                        <Text style={styles.noticeText}>
                          We’ll check that your current drop-off is within the
                          IIITDMJ delivery area when you place your order.
                        </Text>
                      </View>
                    </View>
                    <View>
                      <Text style={styles.inputLabel}>
                        Delivery instructions (optional)
                      </Text>
                      <TextInput
                        accessibilityLabel="Delivery instructions (optional)"
                        value={instructions}
                        onChangeText={setInstructions}
                        editable={!busy}
                        placeholder="Room number, gate, or meeting point"
                        placeholderTextColor={palette.muted}
                        style={styles.instructionsInput}
                        multiline
                        maxLength={160}
                      />
                      <Text style={styles.characterCount}>
                        {instructions.length}/160
                      </Text>
                    </View>
                  </Section>

                  <Section title="Payment summary" icon="credit-card">
                    {paymentLoading ? (
                      <View
                        accessibilityRole="progressbar"
                        accessibilityLabel="Loading delivery fee and order total"
                        accessibilityState={{ busy: true }}
                      >
                        <BillLine
                          label="Items"
                          value={formatCurrency(totalPrice)}
                        />
                        <View style={styles.billLine} aria-hidden>
                          <Text style={styles.billLabel}>Delivery fee</Text>
                          <Animated.View
                            style={[
                              styles.placeholder,
                              styles.feePlaceholder,
                              pulse,
                            ]}
                          />
                        </View>
                        <View style={styles.billLine} aria-hidden>
                          <Text style={styles.billLabel}>Platform fee</Text>
                          <Animated.View
                            style={[
                              styles.placeholder,
                              styles.feePlaceholder,
                              pulse,
                            ]}
                          />
                        </View>
                        <View style={styles.totalCard} aria-hidden>
                          <Text style={styles.totalLabel}>
                            Pay on delivery total
                          </Text>
                          <Animated.View
                            style={[
                              styles.placeholder,
                              styles.totalPlaceholder,
                              pulse,
                            ]}
                          />
                        </View>
                      </View>
                    ) : paymentConfig && finalAmount !== null ? (
                      <Animated.View entering={amountReveal}>
                        <BillLine
                          label="Items"
                          value={formatCurrency(totalPrice)}
                        />
                        <BillLine
                          label="Delivery fee"
                          value={formatCurrency(paymentConfig.deliveryFeePaise)}
                        />
                        <BillLine
                          label="Platform fee"
                          value={
                            paymentConfig.platformFeePaise === 0
                              ? "Free"
                              : formatCurrency(paymentConfig.platformFeePaise)
                          }
                        />
                        <View
                          style={styles.totalCard}
                          accessibilityLiveRegion="polite"
                        >
                          <Text style={styles.totalLabel}>
                            Pay on delivery total
                          </Text>
                          <MotionValue
                            value={formatCurrency(finalAmount)}
                            style={styles.totalValue}
                          />
                        </View>
                        <Text style={styles.paymentNote}>
                          Pay your deliverer by cash or UPI after verifying your
                          delivery code at handover.
                        </Text>
                        {!databaseReady ? (
                          <Text
                            accessibilityRole="alert"
                            style={styles.paymentError}
                          >
                            Pay on Delivery is temporarily unavailable.
                          </Text>
                        ) : null}
                      </Animated.View>
                    ) : (
                      <View
                        accessibilityRole="alert"
                        style={styles.locationInfo}
                      >
                        <Feather
                          name="wifi-off"
                          size={17}
                          color={palette.primary}
                          aria-hidden
                        />
                        <View style={styles.noticeCopy}>
                          <Text style={styles.noticeTitle}>
                            Couldn’t load the delivery fee
                          </Text>
                          <Text style={styles.noticeText}>
                            Your cart is still here. Try again to confirm your
                            total.
                          </Text>
                        </View>
                      </View>
                    )}
                  </Section>
                </View>
              </View>
            </ScrollView>

            <View
              style={[
                styles.footer,
                { paddingBottom: Math.max(12, insets.bottom + 8) },
              ]}
            >
              <View style={styles.footerContent}>
                {busy ? (
                  <View
                    style={styles.operation}
                    accessibilityLiveRegion="polite"
                  >
                    <ActivityIndicator color={palette.primary} size="small" />
                    <Text style={styles.operationText}>
                      {stage === "locating"
                        ? "Confirming your delivery point…"
                        : "Placing your order…"}
                    </Text>
                  </View>
                ) : null}
                {paymentLoading ? (
                  <View
                    style={[styles.placeButton, styles.placePlaceholder]}
                    aria-hidden
                  >
                    <Animated.View style={[styles.placeholderCopy, pulse]}>
                      <View
                        style={[
                          styles.placeholder,
                          styles.buttonTitlePlaceholder,
                        ]}
                      />
                      <View
                        style={[
                          styles.placeholder,
                          styles.buttonNotePlaceholder,
                        ]}
                      />
                    </Animated.View>
                    <Animated.View
                      style={[
                        styles.placeholder,
                        styles.totalPlaceholder,
                        pulse,
                      ]}
                    />
                  </View>
                ) : (
                  <MotionPressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      paymentError ? "Retry checkout" : "Place Order"
                    }
                    accessibilityHint={
                      finalAmount === null
                        ? undefined
                        : "Pay " + formatCurrency(finalAmount) + " on delivery"
                    }
                    disabled={buttonDisabled}
                    onPress={
                      paymentError
                        ? () => void paymentConfigQuery.refetch()
                        : () => void placeOrder()
                    }
                    style={({ pressed }) => [
                      pressed && styles.pressed,
                      buttonDisabled && styles.disabled,
                    ]}
                    contentStyle={styles.placeButton}
                  >
                    <View style={styles.placeCopy}>
                      <Text style={styles.placeText}>
                        {busy
                          ? "Working…"
                          : paymentError
                            ? "Try again"
                            : databaseReady
                              ? "Place Order"
                              : "Orders paused"}
                      </Text>
                      <Text style={styles.placeSubtext}>
                        {busy
                          ? "Keep this screen open"
                          : paymentError
                            ? "Check the delivery fee"
                            : databaseReady
                              ? "Pay cash or UPI at delivery"
                              : "Pay on Delivery unavailable"}
                      </Text>
                    </View>
                    <View style={styles.placeAmountWrap}>
                      {finalAmount !== null ? (
                        <MotionValue
                          value={formatCurrency(finalAmount)}
                          style={styles.placeAmount}
                        />
                      ) : null}
                      <Feather
                        name={paymentError ? "refresh-cw" : "arrow-right"}
                        size={17}
                        color={palette.onAction}
                        aria-hidden
                      />
                    </View>
                  </MotionPressable>
                )}
              </View>
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: keyof typeof Feather.glyphMap;
  children: ReactNode;
}) {
  const { styles, palette } = useStyles();

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <View style={styles.sectionIcon}>
          <Feather name={icon} size={17} color={palette.primary} aria-hidden />
        </View>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

function BillLine({ label, value }: { label: string; value: string }) {
  const { styles } = useStyles();

  return (
    <View style={styles.billLine}>
      <Text style={styles.billLabel}>{label}</Text>
      <MotionValue value={value} style={styles.billValue} />
    </View>
  );
}

const useStyles = createThemedStyles(({ palette }) =>
  StyleSheet.create({
    backButton: {
      backgroundColor: palette.soft,
      borderRadius: radius.lg,
      alignItems: "center",
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    billLabel: {
      color: palette.muted,
      flex: 1,
      fontSize: 14,
      fontWeight: "600",
    },
    billLine: {
      alignItems: "center",
      flexDirection: "row",
      gap: 8,
      justifyContent: "space-between",
      minHeight: 30,
      paddingVertical: 4,
    },
    billValue: {
      color: palette.ink,
      fontSize: 14,
      fontVariant: ["tabular-nums"],
      fontWeight: "800",
    },
    buttonNotePlaceholder: { height: 11, width: "64%" },
    buttonTitlePlaceholder: { height: 16, width: "49%" },
    characterCount: {
      color: palette.muted,
      fontSize: 11,
      marginTop: 5,
      textAlign: "right",
    },
    checkoutColumn: { gap: 0, minWidth: 0 },
    checkoutColumnWide: { flex: 1 },
    checkoutColumns: { gap: 0 },
    checkoutColumnsWide: {
      alignItems: "flex-start",
      flexDirection: "row",
      gap: 20,
    },
    content: {
      alignSelf: "center",
      maxWidth: layout.storefront,
      paddingHorizontal: layout.gutter,
      paddingBottom: 24,
      width: "100%",
    },
    disabled: { opacity: 0.6 },
    emptyButton: {
      alignItems: "center",
      backgroundColor: palette.action,
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 7,
      minHeight: 48,
      paddingHorizontal: 16,
    },
    emptyCart: {
      borderRadius: radius.xl,
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.line,
      gap: 12,
      padding: 24,
      width: "100%",
    },
    emptyCopy: {
      color: palette.muted,
      fontSize: 14,
      lineHeight: 20,
      textAlign: "center",
    },
    emptyIcon: {
      alignItems: "center",
      backgroundColor: palette.selected,
      borderRadius: radius.circle,
      height: 60,
      justifyContent: "center",
      width: 60,
    },
    emptyTitle: {
      color: palette.ink,
      fontSize: 23,
      fontWeight: "800",
      textAlign: "center",
    },
    emptyWrap: { flexGrow: 1, justifyContent: "center", maxWidth: 480 },
    feePlaceholder: { height: 13, width: 59 },
    footer: {
      backgroundColor: palette.background,
      borderTopColor: palette.line,
      borderTopWidth: 1,
      paddingHorizontal: layout.gutter,
      paddingTop: 9,
    },
    footerContent: {
      alignSelf: "center",
      maxWidth: layout.detail,
      width: "100%",
    },
    header: {
      alignItems: "center",
      alignSelf: "center",
      flexDirection: "row",
      gap: 12,
      maxWidth: layout.storefront,
      minHeight: 68,
      paddingHorizontal: layout.gutter,
      paddingVertical: 8,
      width: "100%",
    },
    headerCopy: { flex: 1, minWidth: 0 },
    headerSubtitle: { color: palette.muted, fontSize: 13, marginTop: 2 },
    headerSurface: { borderBottomColor: palette.line, borderBottomWidth: 1 },
    headerTitle: {
      color: palette.ink,
      fontSize: 22,
      fontWeight: "900",
      letterSpacing: -0.5,
    },
    inputLabel: {
      color: palette.ink,
      fontSize: 13,
      fontWeight: "700",
      marginBottom: 7,
    },
    instructionsInput: {
      backgroundColor: palette.background,
      borderColor: palette.inputBorder,
      borderRadius: radius.md,
      borderWidth: 1,
      color: palette.ink,
      fontSize: 16,
      minHeight: 75,
      paddingHorizontal: 12,
      paddingVertical: 10,
      textAlignVertical: "top",
    },
    itemCopy: { flex: 1, gap: 4, minWidth: 0 },
    itemName: { color: palette.ink, fontSize: 16, fontWeight: "800" },
    itemPill: {
      backgroundColor: palette.selected,
      borderRadius: radius.md,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    itemPillText: { color: palette.primary, fontSize: 12, fontWeight: "800" },
    itemPrice: {
      color: palette.primary,
      fontSize: 14,
      fontVariant: ["tabular-nums"],
      fontWeight: "700",
    },
    itemRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: 10,
      paddingVertical: 4,
    },
    keyboardRoot: { flex: 1 },
    locationInfo: {
      alignItems: "flex-start",
      backgroundColor: palette.soft,
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 10,
      padding: 12,
    },
    noticeCopy: { flex: 1, gap: 4 },
    noticeText: { color: palette.muted, fontSize: 13, lineHeight: 19 },
    noticeTitle: { color: palette.ink, fontSize: 14, fontWeight: "800" },
    operation: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 9,
      marginBottom: 8,
      padding: 10,
    },
    operationText: {
      color: palette.primary,
      flex: 1,
      fontSize: 13,
      fontWeight: "700",
    },
    paymentError: {
      color: palette.muted,
      fontSize: 13,
      fontWeight: "700",
      marginTop: 9,
    },
    paymentNote: {
      color: palette.muted,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 9,
    },
    placeAmount: {
      color: palette.onAction,
      flexShrink: 1,
      fontSize: 16,
      fontVariant: ["tabular-nums"],
      fontWeight: "900",
      textAlign: "right",
    },
    placeAmountWrap: {
      alignItems: "center",
      flexDirection: "row",
      gap: 6,
      maxWidth: "45%",
    },
    placeButton: {
      alignItems: "center",
      backgroundColor: palette.action,
      borderRadius: radius.lg,
      flexDirection: "row",
      gap: 8,
      justifyContent: "space-between",
      minHeight: 62,
      paddingHorizontal: 16,
      paddingVertical: 9,
    },
    placeCopy: { flex: 1, gap: 3, minWidth: 0 },
    placePlaceholder: {
      borderRadius: radius.lg,
      backgroundColor: palette.soft,
      borderColor: palette.line,
      borderWidth: 1,
    },
    placeSubtext: { color: palette.onActionMuted, fontSize: 12 },
    placeText: { color: palette.onAction, fontSize: 15, fontWeight: "800" },
    placeholder: {
      backgroundColor: palette.heroAccent,
      borderRadius: radius.sm,
    },
    placeholderCopy: { flex: 1, gap: 7, paddingRight: 18 },
    pressed: { opacity: 0.8 },
    root: { backgroundColor: palette.background, flex: 1 },
    section: {
      backgroundColor: palette.surface,
      borderColor: palette.line,
      borderWidth: 1,
      borderRadius: radius.xl,
      gap: 12,
      marginTop: 12,
      padding: 14,
    },
    sectionHeading: { alignItems: "center", flexDirection: "row", gap: 9 },
    sectionIcon: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderRadius: radius.sm,
      height: 33,
      justifyContent: "center",
      width: 33,
    },
    sectionTitle: {
      color: palette.ink,
      flexShrink: 1,
      fontSize: 18,
      fontWeight: "800",
      letterSpacing: -0.3,
    },
    stepperWrap: { maxWidth: "55%", width: cartControlWidth },
    totalCard: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderRadius: radius.md,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      justifyContent: "space-between",
      marginTop: 7,
      minHeight: 48,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    totalLabel: {
      color: palette.primary,
      flexShrink: 1,
      fontSize: 14,
      fontWeight: "800",
    },
    totalPlaceholder: { height: 17, width: 75 },
    totalValue: {
      color: palette.primary,
      fontSize: 17,
      fontVariant: ["tabular-nums"],
      fontWeight: "900",
    },
  }),
);
