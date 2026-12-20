import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { usePathname, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { cartProblem, reviewCart, takingOrders } from "@acme/api/campus-rules";
import { campusCoverage } from "@acme/api/delivery-eligibility";

import type { AppCoordinates } from "~/platform/location.types";
import {
  cartControlWidth,
  CartStepper,
  MotionValue,
} from "~/components/app/cart-motion";
import { ConnectionBanner } from "~/components/app/ConnectionNotice";
import { quickFade } from "~/components/app/motion";
import { MotionPressable } from "~/components/app/MotionPressable";
import { useSkeletonPulse } from "~/components/app/skeleton";
import { formatCurrency, layout, radius } from "~/components/app/theme";
import { Text, TextInput } from "~/components/app/Typography";
import { AppButton, LoadingState } from "~/components/app/ui";
import { useCart } from "~/components/cart/CartContext";
import { DropoffMap } from "~/components/maps/DropoffMap";
import { useCampusPoint } from "~/hooks/use-campus-point";
import { authStorage } from "~/platform/auth-storage";
import { locationService } from "~/platform/location";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { useAuthSession } from "~/providers/AuthSessionProvider";
import { trpc } from "~/utils/api";
import { apiClient } from "~/utils/api-client";
import { guideAfterOrder } from "~/utils/bao-tour";
import { checkCampusLocation } from "~/utils/campus-location";
import { showAppAlert } from "~/utils/dialog";
import { findCheckout, shouldResumeCheckout } from "~/utils/recovery";

type CheckoutStage = "idle" | "checking" | "locating" | "broadcasting";

const issues = {
  denied: "Allow location access or select a pin on the map.",
  outside:
    "You're outside campus. Select a drop-off within the 1 km delivery area.",
  unavailable: "Check your GPS or choose a point on the map.",
  uncertain: "The GPS reading is unclear. Try again or use a map pin.",
};

export default function CheckoutScreen() {
  const { styles, palette } = useStyles();

  const router = useRouter();
  const { session } = useAuthSession();
  const owner = session?.user.id;
  const isCheckout = usePathname() === "/checkout";
  const submitting = useRef(false);
  const [opening, setOpening] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const marker = owner ? "pending-checkout-" + owner : null;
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
    replaceItems,
    prepareOrder,
    foodLimitPaise,
    addItem,
    removeItem,
    clearCart,
  } = useCart();
  const [instructions, setInstructions] = useState("");
  const [stage, setStage] = useState<CheckoutStage>("idle");

  const submittedItems = useRef<typeof items | undefined>(undefined);
  const active = useRef(false);
  const isActive = () => active.current;
  useEffect(() => {
    active.current = isCheckout;
    let cancelled = false;
    if (marker && isCheckout) {
      void authStorage
        .getItem(marker)
        .then((id) => {
          if (!cancelled && !submitting.current && id) setUnconfirmed(id);
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
      active.current = false;
    };
  }, [isCheckout, marker]);

  const hasItems = items.length > 0;
  const [manual, setManual] = useState(false);
  const [pin, setPin] = useState<AppCoordinates | null>(null);
  const { fix, labelFor, retry, places } = useCampusPoint(
    hasItems,
    true,
    manual,
  );
  const campusPlaces = places.filter(
    (place) => campusCoverage(place.latitude, place.longitude) === "inside",
  );
  const point = manual ? pin : fix?.status === "inside" ? fix.point : null;
  function choosePin(next: AppCoordinates) {
    if (busy) return;
    if (campusCoverage(next.latitude, next.longitude) !== "inside") {
      setPin(null);
      showAppAlert(
        "Outside the delivery area",
        "Choose a point inside the 1 km campus circle.",
      );
      return;
    }
    setPin(next);
  }
  const menuCheck = useQuery({
    ...trpc.menu.listByCanteen.queryOptions({ canteenId: canteenId ?? "" }),
    enabled: !!canteenId,
    refetchOnMount: "always",
  });
  const canteenCheck = useQuery({
    ...trpc.canteen.listActive.queryOptions(),
    enabled: !!canteenId,
    refetchInterval: 60000,
  });
  const currentCanteen = canteenCheck.data?.find((c) => c.id === canteenId);
  const changed = reviewCart(items, menuCheck.data);
  const problem =
    canteenCheck.data && (!currentCanteen || !takingOrders(currentCanteen))
      ? "This canteen is closed. Please check its hours."
      : cartProblem(items, foodLimitPaise);
  const reviewRequired = !!(changed ?? problem);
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
  const busy = opening || stage !== "idle" || createOrderMutation.isPending;
  const pulse = useSkeletonPulse(paymentLoading);

  // After a lost response, only read the order list. Never queue a write.
  const recovery = useQuery({
    ...trpc.order.myOrders.queryOptions(),
    enabled: !!unconfirmed && !!owner && isCheckout,
    refetchOnMount: "always",
    refetchInterval: unconfirmed && isCheckout ? 15000 : false,
    retry: false,
  });
  const matching =
    owner && unconfirmed && recovery.data
      ? findCheckout(recovery.data, owner, unconfirmed)
      : undefined;
  const openOrder = useCallback(
    (id: string) => {
      if (!marker || !active.current) return;
      setOpening(true);
      setUnconfirmed(null);
      void authStorage.removeItem(marker).catch(() => undefined);
      // A recovered order may belong to a previous cart after a restart.
      if (submittedItems.current === items) clearCart();
      guideAfterOrder(id, "buyer");
      router.replace(`/orders/${id}/status` as never);
    },
    [clearCart, items, marker, router],
  );

  useEffect(() => {
    if (!matching || busy || !isCheckout || submitting.current) return;
    if (
      shouldResumeCheckout(matching.status, submittedItems.current === items)
    ) {
      openOrder(matching.id);
    } else {
      // Replace the stored key only after a fresh server read on submission.
      setUnconfirmed(null);
    }
  }, [busy, isCheckout, items, matching, openOrder]);

  const placeOrder = async () => {
    if (
      submitting.current ||
      !owner ||
      !marker ||
      busy ||
      reviewRequired ||
      !point
    )
      return;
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

    submitting.current = true;
    setStage("locating");
    let sentId: string | undefined;
    try {
      // Only a user-scoped UUID survives a restart. No GPS or cart data is
      // persisted. A fresh read must succeed before any ambiguous retry.
      let pending = await authStorage.getItem(marker);
      if (pending) {
        setStage("checking");
        const prior = findCheckout(
          await apiClient.order.myOrders.query(),
          owner,
          pending,
        );
        if (prior) {
          if (
            shouldResumeCheckout(prior.status, submittedItems.current === items)
          ) {
            openOrder(prior.id);
            return;
          }
          pending = null;
        }
        setStage("locating");
      }
      const location =
        manual && pin
          ? { status: "inside" as const, point: pin }
          : await checkCampusLocation(locationService);
      if (location.status !== "inside") {
        showAppAlert("Check your location", issues[location.status]);
        retry();
        return;
      }
      const { latitude: deliveryLatitude, longitude: deliveryLongitude } =
        location.point;
      const name = labelFor(location.point);
      if (!manual && labelFor(point) !== name) {
        showAppAlert(
          "Your location changed",
          `Your new drop-off is ${name}. Check the delivery point before placing your order.`,
        );
        retry();
        return;
      }
      const directions = instructions.trim();
      const suffix = directions ? " - " + directions : "";
      const deliveryLocationName = name.slice(0, 200 - suffix.length) + suffix;

      setStage("broadcasting");
      const intent = prepareOrder({
        checkoutId: pending ?? globalThis.expo.uuidv4(),
        expectedFeePaise: paymentConfig.deliveryFeePaise,
        canteenId,
        items: items.map((item) => ({
          menuItemId: item.id,
          quantity: item.quantity,
          expectedPricePaise: item.price,
        })),
        deliveryLocationName,
        deliveryLatitude,
        deliveryLongitude,
      });
      if (!isActive()) return;
      await authStorage.setItem(marker, intent.checkoutId);
      if (!isActive()) return;
      submittedItems.current = items;
      sentId = intent.checkoutId;
      const order = await createOrderMutation.mutateAsync(intent);
      openOrder(order.id);
      void queryClient.invalidateQueries({
        queryKey: trpc.order.myOrders.queryKey(),
      });
    } catch (error) {
      void queryClient.invalidateQueries({
        queryKey: trpc.order.myOrders.queryKey(),
      });
      if (!isActive()) return;
      if (!sentId) {
        showAppAlert(
          "Couldn’t check your order",
          "Nothing new was sent. Check your connection and try again.",
        );
        return;
      }
      const code =
        error && typeof error === "object" && "data" in error
          ? (error.data as { code?: string } | undefined)?.code
          : undefined;
      if (
        !code ||
        code === "INTERNAL_SERVER_ERROR" ||
        code === "TIMEOUT" ||
        code === "CONFLICT"
      ) {
        setUnconfirmed(sentId);
        return;
      }
      setUnconfirmed(null);
      await authStorage.removeItem(marker).catch(() => undefined);
      void menuCheck.refetch();
      void canteenCheck.refetch();
      void paymentConfigQuery.refetch();
      showAppAlert(
        "Order was not placed",
        error instanceof Error
          ? error.message
          : "Check your connection and try again. Your cart is still here.",
      );
    } finally {
      submitting.current = false;
      setStage("idle");
    }
  };

  if (opening)
    return (
      <SafeAreaView style={[styles.root, styles.emptyWrap]}>
        <LoadingState
          title="Opening your order"
          copy="Getting your latest delivery status."
        />
      </SafeAreaView>
    );

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/");
  const buttonDisabled =
    reviewRequired || busy || !databaseReady || !point || !!matching;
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
                <MotionValue
                  amount={totalItems}
                  value={itemCount}
                  style={styles.itemPillText}
                />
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
                    <Text style={styles.itemPrice}>
                      Food limit {formatCurrency(foodLimitPaise)} · Delivery
                      extra
                    </Text>
                    {changed ? (
                      <>
                        <Text
                          accessibilityLiveRegion="polite"
                          style={styles.itemName}
                        >
                          {changed.message}
                        </Text>
                        <AppButton
                          label="Update cart and review"
                          icon="refresh-cw"
                          disabled={busy}
                          onPress={() => replaceItems(changed.adjusted)}
                        />
                      </>
                    ) : null}
                    {problem ? (
                      <Text
                        accessibilityLiveRegion="polite"
                        style={styles.itemName}
                      >
                        {problem}
                      </Text>
                    ) : null}
                    {items.map((item) => (
                      <View key={item.id} style={styles.itemRow}>
                        <View style={styles.itemCopy}>
                          <Text style={styles.itemName}>{item.name}</Text>
                          <Text style={styles.itemPrice}>
                            Max {item.maxQuantity}
                          </Text>
                          <MotionValue
                            amount={item.quantity}
                            value={formatCurrency(item.price * item.quantity)}
                            style={styles.itemPrice}
                          />
                        </View>
                        <View style={styles.stepperWrap}>
                          <CartStepper
                            name={item.name}
                            quantity={item.quantity}
                            disabled={busy}
                            disableAdd={
                              item.quantity >= item.maxQuantity ||
                              !!changed ||
                              totalPrice + item.price > foodLimitPaise
                            }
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
                          {point
                            ? labelFor(point)
                            : manual
                              ? "Choose your drop-off"
                              : fix
                                ? "Location unavailable"
                                : "Finding your location…"}
                        </Text>
                        <Text
                          accessibilityLiveRegion="polite"
                          style={[
                            styles.noticeText,
                            manual && { minHeight: 38 },
                          ]}
                        >
                          {manual
                            ? pin
                              ? "Your deliverer will see this exact pin."
                              : "Tap inside the blue campus circle to set your pin."
                            : fix && fix.status !== "inside"
                              ? issues[fix.status]
                              : "GPS · We’ll confirm your location when you place the order."}
                        </Text>
                      </View>
                    </View>
                    {manual && (
                      <>
                        <DropoffMap point={pin} onPick={choosePin} />
                        {campusPlaces.length > 0 && (
                          <View style={{ gap: 6 }}>
                            <Text style={styles.inputLabel}>
                              Or pin a landmark
                            </Text>
                            <ScrollView
                              horizontal
                              contentContainerStyle={{ gap: 8 }}
                              showsHorizontalScrollIndicator={false}
                            >
                              {campusPlaces.map((place) => {
                                const selected =
                                  pin?.latitude === place.latitude &&
                                  pin.longitude === place.longitude;
                                return (
                                  <Pressable
                                    key={place.id}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                    disabled={busy}
                                    onPress={() =>
                                      choosePin({
                                        latitude: place.latitude,
                                        longitude: place.longitude,
                                      })
                                    }
                                    style={({ pressed }) => ({
                                      paddingHorizontal: 12,
                                      minHeight: 48,
                                      alignItems: "center",
                                      justifyContent: "center",
                                      gap: 5,
                                      flexDirection: "row",
                                      borderRadius: radius.md,
                                      backgroundColor: palette.soft,
                                      opacity: pressed ? 0.7 : 1,
                                    })}
                                  >
                                    <Feather
                                      name={
                                        selected ? "check-circle" : "map-pin"
                                      }
                                      size={14}
                                      color={palette.primary}
                                    />
                                    <Text style={styles.noticeTitle}>
                                      {place.name}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </ScrollView>
                          </View>
                        )}
                      </>
                    )}
                    <AppButton
                      tone="secondary"
                      disabled={busy}
                      icon={manual ? "crosshair" : "map"}
                      label={
                        manual
                          ? "Use my current location"
                          : "Choose on campus map"
                      }
                      onPress={() => {
                        if (manual) retry();
                        setPin(null);
                        setManual(!manual);
                      }}
                    />
                    {!manual && fix && !point && (
                      <AppButton
                        tone="quiet"
                        label="Retry location"
                        onPress={retry}
                        icon="refresh-cw"
                      />
                    )}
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
                      <Animated.View entering={quickFade}>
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
                            amount={finalAmount}
                            value={formatCurrency(finalAmount)}
                            style={styles.totalValue}
                          />
                        </View>
                        <Text style={styles.paymentNote}>
                          Pay your deliverer in cash after your delivery code is
                          verified at handover.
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
                <ConnectionBanner inline />
                {paymentError && !busy ? (
                  <AppButton
                    compact
                    icon="refresh-cw"
                    label="Retry delivery fee"
                    onPress={() =>
                      void paymentConfigQuery.refetch({ cancelRefetch: false })
                    }
                  />
                ) : null}
                {unconfirmed && !busy ? (
                  <Text
                    accessibilityLiveRegion="polite"
                    style={styles.operationText}
                  >
                    {recovery.isFetching || !recovery.data || recovery.isError
                      ? "Order not confirmed. We’ll check My Orders when connected."
                      : "No matching order found yet. Retry to check again before placing."}
                  </Text>
                ) : null}
                {busy ? (
                  <View
                    style={styles.operation}
                    accessibilityLiveRegion="polite"
                  >
                    <ActivityIndicator color={palette.primary} size="small" />
                    <Text style={styles.operationText}>
                      {stage === "checking"
                        ? "Checking your previous order…"
                        : stage === "locating"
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
                      paymentError
                        ? "Delivery fee unavailable"
                        : !point
                          ? "Choose a delivery point"
                          : "Place Order"
                    }
                    accessibilityHint={
                      finalAmount === null
                        ? undefined
                        : "Pay " + formatCurrency(finalAmount) + " on delivery"
                    }
                    disabled={buttonDisabled}
                    onPress={() => void placeOrder()}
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
                            ? "Fee unavailable"
                            : databaseReady
                              ? point
                                ? "Place Order"
                                : "Choose a delivery point"
                              : "Orders paused"}
                      </Text>
                      <Text style={styles.placeSubtext}>
                        {busy
                          ? "Keep this screen open"
                          : paymentError
                            ? "Retry above"
                            : databaseReady
                              ? "Cash on delivery"
                              : "Pay on Delivery unavailable"}
                      </Text>
                    </View>
                    <View style={styles.placeAmountWrap}>
                      {finalAmount !== null ? (
                        <MotionValue
                          amount={finalAmount}
                          value={formatCurrency(finalAmount)}
                          style={styles.placeAmount}
                        />
                      ) : null}
                      <Feather
                        name="arrow-right"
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
