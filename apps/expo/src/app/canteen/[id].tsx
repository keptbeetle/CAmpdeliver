import { FlatList, Image, ScrollView, StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import { takingOrders } from "@acme/api/campus-rules";

import type { RouterOutputs } from "~/utils/api";
import {
  cartControlWidth,
  CartStepper,
  MotionValue,
} from "~/components/app/cart-motion";
import { DietSwitch, DietTag, parseDiet } from "~/components/app/Diet";
import {
  foodCategories,
  isFoodCategory,
} from "~/components/app/food-categories";
import {
  cssEaseOut,
  dockEnter,
  dockExit,
  quickFade,
} from "~/components/app/motion";
import { MotionPressable } from "~/components/app/MotionPressable";
import { useSkeletonPulse } from "~/components/app/skeleton";
import {
  fillPhoto,
  formatCurrency,
  layout,
  radius,
} from "~/components/app/theme";
import { Text } from "~/components/app/Typography";
import { useCart } from "~/components/cart/CartContext";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { confirmAppAction } from "~/utils/dialog";
import menuPhoto from "../../../assets/canteen-spread.webp";

type MenuItem = RouterOutputs["menu"]["listByCanteen"][number];
type Icon = keyof typeof Feather.glyphMap;

// A small bag tilt acknowledges each change, independent of the cart total.
const packItem = {
  animationName: {
    from: { transform: [{ translateY: -3 }, { rotate: "-12deg" }] },
    to: { transform: [{ translateY: 0 }, { rotate: "0deg" }] },
  },
  animationDuration: "140ms" as const,
  animationTimingFunction: cssEaseOut,
};

export default function CanteenDetailScreen() {
  const { styles, palette } = useStyles();

  const {
    id,
    dish,
    category: selectedCategory,
    diet: dietParam,
  } = useLocalSearchParams<{
    id: string;
    dish?: string;
    diet?: string;
    category?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const canteensQuery = useQuery(trpc.canteen.listActive.queryOptions());
  const canteen = canteensQuery.data?.find((item) => item.id === id);
  const menuQuery = useQuery({
    ...trpc.menu.listByCanteen.queryOptions({ canteenId: id }),
    enabled: Boolean(canteen),
  });
  const {
    items,
    canteenId,
    canteenName,
    addItem,
    removeItem,
    totalItems,
    totalPrice,
  } = useCart();
  const category =
    selectedCategory && isFoodCategory(selectedCategory)
      ? selectedCategory
      : "all";
  const query = dish?.trim().toLowerCase() ?? "";
  const diet = parseDiet(dietParam);
  const searched = category !== "all" || query !== "";
  const filtered = searched || !!diet;
  const visibleItems = (menuQuery.data ?? []).filter(
    (item) =>
      !filtered ||
      (item.isAvailable &&
        (!diet || item.diet === diet) &&
        (category === "all" ||
          foodCategories[category].matches.test(item.name)) &&
        item.name.toLowerCase().includes(query)),
  );

  function clearFilters() {
    router.setParams({ dish: "", category: "all", diet: "all" });
  }

  function addDish(item: MenuItem, name: string) {
    const add = () =>
      addItem({
        id: item.id,
        name: item.name,
        price: item.price,
        maxQuantity: item.maxQuantity,
        canteenId: id,
        canteenName: name,
      });

    if (totalItems > 0 && canteenId !== id) {
      confirmAppAction({
        title: "Start a new cart?",
        message:
          "Your cart has items from " +
          (canteenName ?? "another canteen") +
          ". Replace them with this dish?",
        cancelLabel: "Keep cart",
        confirmLabel: "Replace cart",
        onConfirm: add,
      });
      return;
    }
    add();
  }

  const reduced = useReducedMotion();
  const cartVisible = Boolean(canteen) && totalItems > 0;

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <View style={styles.headerSurface}>
        <View style={styles.header}>
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/")
            }
            style={({ pressed }) => pressed && styles.pressed}
            contentStyle={styles.backButton}
          >
            <Feather
              name="arrow-left"
              size={21}
              color={palette.ink}
              aria-hidden
            />
          </MotionPressable>
          <Text style={styles.headerTitle}>Canteen menu</Text>
        </View>
      </View>

      {canteensQuery.isPending || menuQuery.isLoading ? (
        <ScrollView contentContainerStyle={styles.page}>
          <MenuSkeleton />
        </ScrollView>
      ) : !canteen ? (
        <View style={styles.page}>
          {canteensQuery.isError ? (
            <MenuFeedback
              icon="wifi-off"
              title="Canteen could not be loaded"
              copy="Check your connection and try again."
              action="Retry"
              onAction={() => void canteensQuery.refetch()}
            />
          ) : (
            <MenuFeedback
              icon="map-pin"
              title="Canteen unavailable"
              copy="This canteen may have stopped taking orders."
              action="Back to canteens"
              onAction={() => router.replace("/")}
            />
          )}
        </View>
      ) : (
        <Animated.View entering={quickFade} style={styles.menuBody}>
          <FlatList
            data={visibleItems}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.page}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <>
                <CanteenBanner name={canteen.name} />
                {canteen.opensAt ? (
                  <Text style={styles.dishStatus}>
                    {takingOrders(canteen) ? "Open" : "Closed"} ·{" "}
                    {canteen.opensAt} – {canteen.closesAt} IST
                  </Text>
                ) : null}
                <View style={styles.sectionHeader}>
                  <Text accessibilityRole="header" style={styles.sectionTitle}>
                    {filtered ? "Matching dishes" : "Menu"}
                  </Text>
                  {menuQuery.data ? (
                    <Text style={styles.itemCount}>
                      {visibleItems.length}{" "}
                      {visibleItems.length === 1 ? "item" : "items"}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.dietRow}>
                  <DietSwitch
                    value={diet}
                    onChange={(next) =>
                      router.setParams({ diet: next ?? "all" })
                    }
                  />
                </View>
                {searched ? (
                  <MotionPressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear menu filters"
                    onPress={clearFilters}
                    style={({ pressed }) => [
                      styles.filterWrap,
                      pressed && styles.pressed,
                    ]}
                    contentStyle={styles.filterButton}
                  >
                    <Text style={styles.filterText}>
                      {category === "all"
                        ? dish
                        : foodCategories[category].label}
                      {category !== "all" && query ? " · " + dish : ""}
                    </Text>
                    <Feather
                      name="x"
                      size={16}
                      color={palette.primary}
                      aria-hidden
                    />
                  </MotionPressable>
                ) : null}
              </>
            }
            ListEmptyComponent={
              menuQuery.isError && !menuQuery.data ? (
                <MenuFeedback
                  icon="wifi-off"
                  title="Menu could not be loaded"
                  copy="Check your connection and try again."
                  action="Retry"
                  onAction={() => void menuQuery.refetch()}
                />
              ) : filtered ? (
                <MenuFeedback
                  icon="search"
                  title="No matching dishes"
                  copy={
                    diet
                      ? "Tap the dish type switch to try another option. All includes dishes without a label."
                      : "Clear the filter to see the full canteen menu."
                  }
                  {...(searched && {
                    action: "Clear filters",
                    onAction: clearFilters,
                  })}
                />
              ) : (
                <MenuFeedback
                  icon="coffee"
                  title="No dishes available"
                  copy="Check back later for this canteen’s menu."
                />
              )
            }
            renderItem={({ item }) => (
              <DishRow
                item={
                  takingOrders(canteen) ? item : { ...item, isAvailable: false }
                }
                quantity={
                  canteenId === id
                    ? (items.find((entry) => entry.id === item.id)?.quantity ??
                      0)
                    : 0
                }
                onAdd={() => addDish(item, canteen.name)}
                onRemove={() => removeItem(item.id)}
              />
            )}
          />
        </Animated.View>
      )}

      {cartVisible ? (
        <Animated.View
          entering={dockEnter}
          exiting={dockExit}
          style={[
            styles.cartDock,
            { paddingBottom: Math.max(12, insets.bottom + 8) },
          ]}
        >
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel="View cart and checkout"
            accessibilityHint={
              String(totalItems) + " in cart, " + formatCurrency(totalPrice)
            }
            onPress={() => router.push("/checkout")}
            style={({ pressed }) => pressed && styles.pressed}
            contentStyle={styles.cartBar}
          >
            <Animated.View
              key={totalItems}
              aria-hidden
              style={reduced ? undefined : packItem}
            >
              <Feather name="shopping-bag" size={20} color={palette.onAction} />
            </Animated.View>
            <View style={styles.cartCopy} accessibilityLiveRegion="polite">
              <MotionValue
                amount={totalItems}
                value={totalItems + (totalItems === 1 ? " item" : " items")}
                style={styles.cartCount}
              />
              {canteenId !== id && canteenName ? (
                <Text numberOfLines={1} style={styles.cartCanteen}>
                  {canteenName}
                </Text>
              ) : null}
              <MotionValue
                amount={totalPrice}
                value={formatCurrency(totalPrice)}
                style={styles.cartTotal}
              />
            </View>
            <View style={styles.cartAction}>
              <Text style={styles.cartActionText}>View Cart</Text>
              <Feather
                name="arrow-right"
                size={17}
                color={palette.onAction}
                aria-hidden
              />
            </View>
          </MotionPressable>
        </Animated.View>
      ) : null}
    </SafeAreaView>
  );
}

function CanteenBanner({ name }: { name: string }) {
  const { styles, palette } = useStyles();

  return (
    <View style={styles.banner}>
      <View style={styles.bannerCopy}>
        <View style={styles.bannerLabel}>
          <Feather
            name="map-pin"
            size={13}
            color={palette.midnight}
            aria-hidden
          />
          <Text style={styles.bannerLabelText}>Campus canteen</Text>
        </View>
        <Text accessibilityRole="header" style={styles.bannerTitle}>
          {name}
        </Text>
        <Text style={styles.bannerDescription}>Delivered by students</Text>
      </View>
      <View style={styles.bannerMedia}>
        <Image
          source={menuPhoto}
          accessible={false}
          resizeMode="cover"
          style={fillPhoto}
        />
      </View>
    </View>
  );
}

function DishRow({
  item,
  quantity,
  onAdd,
  onRemove,
}: {
  item: MenuItem;
  quantity: number;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const { styles, palette } = useStyles();

  return (
    <View
      style={[
        styles.dishCard,
        quantity > 0 && styles.dishInCart,
        !item.isAvailable && styles.dishUnavailable,
      ]}
    >
      <View style={styles.dishCopy}>
        <DietTag value={item.diet} />
        <Text style={styles.dishName}>{item.name}</Text>
        <Text style={styles.dishPrice}>{formatCurrency(item.price)}</Text>
        <Text style={styles.dishStatus}>
          Limit {item.maxQuantity} per order
        </Text>
        {!item.isAvailable ? (
          <Text style={styles.dishStatus}>Temporarily unavailable</Text>
        ) : null}
      </View>

      <View style={styles.quantityControl}>
        {quantity === 0 ? (
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel={"Add " + item.name + " to cart"}
            disabled={!item.isAvailable}
            onPress={onAdd}
            style={({ pressed }) => [
              pressed && styles.pressed,
              !item.isAvailable && styles.disabled,
            ]}
            contentStyle={styles.addButton}
          >
            <Feather
              name="plus"
              size={17}
              color={palette.primary}
              aria-hidden
            />
            <Text style={styles.addText}>ADD</Text>
          </MotionPressable>
        ) : (
          <CartStepper
            name={item.name}
            quantity={quantity}
            disableAdd={!item.isAvailable || quantity >= item.maxQuantity}
            onAdd={onAdd}
            onRemove={onRemove}
          />
        )}
      </View>
    </View>
  );
}

function MenuFeedback({
  icon,
  title,
  copy,
  action,
  onAction,
}: {
  icon: Icon;
  title: string;
  copy: string;
  action?: string;
  onAction?: () => void;
}) {
  const { styles, palette } = useStyles();

  return (
    <View style={styles.feedback}>
      <View style={styles.feedbackIcon}>
        <Feather name={icon} size={22} color={palette.primary} aria-hidden />
      </View>
      <Text accessibilityRole="header" style={styles.dishName}>
        {title}
      </Text>
      <Text style={styles.feedbackText}>{copy}</Text>
      {action && onAction ? (
        <MotionPressable
          accessibilityRole="button"
          onPress={onAction}
          style={({ pressed }) => pressed && styles.pressed}
          contentStyle={styles.addButton}
        >
          <Text style={styles.addText}>{action}</Text>
        </MotionPressable>
      ) : null}
    </View>
  );
}

function MenuSkeleton() {
  const { styles } = useStyles();

  const pulse = useSkeletonPulse();

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading canteen menu"
      accessibilityState={{ busy: true }}
    >
      <View style={styles.banner}>
        <Animated.View style={[styles.bannerCopy, pulse]}>
          <View
            style={[styles.placeholderOnBanner, styles.placeholderKicker]}
          />
          <View
            style={[styles.placeholderOnBanner, styles.placeholderBannerTitle]}
          />
          <View
            style={[styles.placeholderOnBanner, styles.placeholderBannerCopy]}
          />
        </Animated.View>
        <Animated.View
          style={[styles.bannerMedia, styles.placeholderOnBanner, pulse]}
        />
      </View>
      <Animated.View style={[styles.sectionHeader, pulse]}>
        <View style={[styles.placeholder, styles.placeholderSection]} />
        <View style={[styles.placeholder, styles.placeholderCount]} />
      </Animated.View>
      {[0, 1, 2, 3, 4].map((row) => (
        <View key={row} style={styles.dishCard}>
          <Animated.View style={[styles.skeletonRow, pulse]}>
            <View style={styles.skeletonCopy}>
              <View
                style={[
                  styles.placeholder,
                  styles.placeholderDishTitle,
                  row % 2 === 1 && styles.placeholderDishTitleShort,
                ]}
              />
              <View style={[styles.placeholder, styles.placeholderPrice]} />
            </View>
            <View style={[styles.placeholder, styles.placeholderAdd]} />
          </Animated.View>
        </View>
      ))}
    </View>
  );
}

const useStyles = createThemedStyles(({ palette }) =>
  StyleSheet.create({
    addButton: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.primary,
      borderRadius: radius.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: 5,
      justifyContent: "center",
      minHeight: 48,
      paddingHorizontal: 8,
      paddingVertical: 6,
    },
    addText: { color: palette.primary, fontSize: 13, fontWeight: "800" },
    backButton: {
      backgroundColor: palette.soft,
      borderRadius: radius.lg,
      alignItems: "center",
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    banner: {
      marginTop: 12,
      backgroundColor: palette.hero,
      flexDirection: "row",
      gap: 8,
      minHeight: 171,
      overflow: "hidden",
      borderRadius: radius.xl,
    },
    bannerCopy: {
      alignItems: "flex-start",
      flex: 5,
      gap: 9,
      justifyContent: "center",
      minWidth: 0,
      paddingLeft: layout.gutter,
      paddingVertical: 18,
    },
    bannerDescription: {
      color: palette.muted,
      fontSize: 13,
      lineHeight: 18,
    },
    bannerLabel: {
      alignItems: "center",
      backgroundColor: palette.highlight,
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 4,
      maxWidth: "100%",
      paddingHorizontal: 8,
      paddingVertical: 5,
    },
    bannerLabelText: {
      color: palette.midnight,
      flexShrink: 1,
      fontSize: 11,
      fontWeight: "700",
    },
    bannerMedia: {
      borderRadius: radius.lg,
      margin: 8,
      marginLeft: 0,
      backgroundColor: palette.heroAccent,
      flex: 4,
      minWidth: 0,
      overflow: "hidden",
    },
    bannerTitle: {
      color: palette.ink,
      fontSize: 31,
      fontWeight: "900",
      letterSpacing: -1,
    },
    cartAction: {
      alignItems: "center",
      flexDirection: "row",
      gap: 5,
      maxWidth: "48%",
    },
    cartActionText: {
      color: palette.onAction,
      flexShrink: 1,
      fontSize: 15,
      fontWeight: "800",
    },
    cartBar: {
      alignItems: "center",
      backgroundColor: palette.action,
      borderRadius: radius.lg,
      flexDirection: "row",
      gap: 10,
      justifyContent: "space-between",
      minHeight: 62,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    cartCanteen: { color: palette.onActionMuted, fontSize: 11 },
    cartCopy: { flex: 1, gap: 2, minWidth: 0 },
    cartCount: {
      color: palette.onActionMuted,
      fontSize: 12,
      fontWeight: "700",
    },
    cartDock: {
      alignSelf: "center",
      backgroundColor: palette.background,
      borderTopColor: palette.line,
      borderTopWidth: 1,
      maxWidth: layout.detail,
      paddingHorizontal: layout.gutter,
      paddingTop: 9,
      width: "100%",
    },
    cartTotal: {
      color: palette.onAction,
      fontSize: 17,
      fontVariant: ["tabular-nums"],
      fontWeight: "800",
    },
    disabled: { opacity: 0.46 },
    dishCard: {
      alignItems: "center",
      borderColor: palette.line,
      borderWidth: 1,
      borderRadius: radius.lg,
      backgroundColor: palette.surface,
      paddingHorizontal: 12,
      marginBottom: 10,
      flexDirection: "row",
      gap: 10,
      minHeight: 86,
      paddingVertical: 12,
    },
    dishCopy: { flex: 1, gap: 5, minWidth: 0 },
    dishInCart: { borderColor: palette.primary },
    dishName: { color: palette.ink, fontSize: 16, fontWeight: "800" },
    dishPrice: { color: palette.primary, fontSize: 14, fontWeight: "700" },
    dishStatus: { color: palette.muted, fontSize: 12 },
    dishUnavailable: { backgroundColor: palette.background },
    feedback: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.line,
      borderRadius: radius.xl,
      borderWidth: 1,
      gap: 10,
      padding: 20,
    },
    feedbackIcon: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderRadius: radius.md,
      height: 46,
      justifyContent: "center",
      width: 46,
    },
    feedbackText: {
      color: palette.muted,
      fontSize: 14,
      lineHeight: 20,
      textAlign: "center",
    },
    filterButton: {
      alignItems: "center",
      backgroundColor: palette.soft,
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 7,
      minHeight: 48,
      paddingHorizontal: 13,
      paddingVertical: 5,
    },
    filterText: {
      color: palette.primary,
      flexShrink: 1,
      fontSize: 13,
      fontWeight: "700",
    },
    dietRow: { marginBottom: 14, alignItems: "flex-start" },
    filterWrap: { alignSelf: "flex-start", marginBottom: 12, maxWidth: "100%" },
    header: {
      alignItems: "center",
      alignSelf: "center",
      flexDirection: "row",
      gap: 12,
      maxWidth: layout.detail,
      minHeight: 68,
      paddingHorizontal: layout.gutter,
      width: "100%",
    },
    headerSurface: { borderBottomColor: palette.line, borderBottomWidth: 1 },
    headerTitle: {
      color: palette.ink,
      flexShrink: 1,
      fontSize: 19,
      fontWeight: "800",
      letterSpacing: -0.45,
    },
    itemCount: { color: palette.muted, fontSize: 13, fontWeight: "600" },
    menuBody: { flex: 1 },
    page: {
      alignSelf: "center",
      maxWidth: layout.detail,
      paddingBottom: 20,
      paddingHorizontal: layout.gutter,
      width: "100%",
    },
    placeholder: { backgroundColor: palette.selected, borderRadius: radius.sm },
    placeholderOnBanner: {
      backgroundColor: palette.heroAccent,
      borderRadius: radius.sm,
    },
    placeholderAdd: { height: 48, width: cartControlWidth },
    placeholderBannerCopy: { height: 13, width: "68%" },
    placeholderBannerTitle: { height: 32, width: "88%" },
    placeholderCount: { height: 12, width: 48 },
    placeholderDishTitle: { height: 15, width: "90%" },
    placeholderDishTitleShort: { width: "70%" },
    placeholderKicker: { height: 22, width: "72%" },
    placeholderPrice: { height: 12, width: 51 },
    placeholderSection: { height: 22, width: 64 },
    pressed: { opacity: 0.78 },
    quantityControl: { maxWidth: "55%", width: cartControlWidth },
    root: { backgroundColor: palette.background, flex: 1 },
    sectionHeader: {
      alignItems: "baseline",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      justifyContent: "space-between",
      minHeight: 25,
      paddingBottom: 12,
      marginBottom: 4,
      marginTop: 21,
    },
    sectionTitle: {
      color: palette.ink,
      fontSize: 23,
      fontWeight: "800",
      letterSpacing: -0.5,
    },
    skeletonCopy: { flex: 1, gap: 8 },
    skeletonRow: {
      alignItems: "center",
      flex: 1,
      flexDirection: "row",
      gap: 10,
    },
  }),
);
