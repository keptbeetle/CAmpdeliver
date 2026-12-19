import { useRef, useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  FadeInDown,
  FadeInRight,
  ReduceMotion,
  useReducedMotion,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { takingOrders } from "@acme/api/campus-rules";

import type { Diet } from "~/components/app/Diet";
import type { FoodCategory } from "~/components/app/food-categories";
import type { RouterOutputs } from "~/utils/api";
import { ActiveOrderBar } from "~/components/app/ActiveOrderBar";
import { BaoLauncher } from "~/components/app/BaoLauncher";
import { CampusSky } from "~/components/app/CampusSky";
import { dietLabel, DietSwitch, DietTag } from "~/components/app/Diet";
import {
  foodCategories,
  foodCategoryKeys,
} from "~/components/app/food-categories";
import { easeOut, quickFade } from "~/components/app/motion";
import { MotionPressable } from "~/components/app/MotionPressable";
import { ShellHeader } from "~/components/app/ShellHeader";
import { Skeleton } from "~/components/app/skeleton";
import {
  fillPhoto,
  formatCurrency,
  isShortLandscape,
  layout,
  radius,
} from "~/components/app/theme";
import { Text, TextInput } from "~/components/app/Typography";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import heroPhoto from "../../../assets/campus-green-hero.webp";
import drinksPhoto from "../../../assets/category-drinks.webp";
import mealsPhoto from "../../../assets/category-meals.webp";
import snacksPhoto from "../../../assets/category-snacks.webp";

type Canteen = RouterOutputs["canteen"]["listActiveWithMenu"][number];

interface CanteenResult {
  canteen: Canteen;
  dishes: Canteen["menuItems"];
  menuQuery: string;
}

const categoryTints = {
  all: "surface",
  meals: "ice",
  snacks: "iris",
  drinks: "surface",
} as const;

const categoryPhotos = {
  meals: mealsPhoto,
  snacks: snacksPhoto,
  drinks: drinksPhoto,
};
const gridGap = 16;
const slide = FadeInRight.duration(240)
  .easing(easeOut)
  .reduceMotion(ReduceMotion.System);
const intro = FadeInDown.duration(190)
  .easing(easeOut)
  .reduceMotion(ReduceMotion.System);

export default function HomeTab() {
  const { styles, palette } = useStyles();

  const [diet, setDiet] = useState<Diet | null>(null);
  const [pureOnly, setPureOnly] = useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width, height, fontScale } = useWindowDimensions();
  const landscape = isShortLandscape(width, height);
  const stackSearch = width / fontScale < 310;
  const compact = width / fontScale < 375;
  const reduceMotion = useReducedMotion();
  const columns = width >= 1000 ? 3 : width >= 640 ? 2 : 1;
  const wide = width / fontScale >= 760;
  const inlineSearch = wide || (landscape && width / fontScale >= 660);
  const cellWidth =
    (Math.min(width, layout.storefront) -
      layout.gutter * 2 -
      gridGap * (columns - 1)) /
    columns;
  const list = useRef<FlatList<CanteenResult>>(null);
  const browseOffset = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<FoodCategory>("all");
  const { data, isLoading, isError, refetch } = useQuery(
    trpc.canteen.listActiveWithMenu.queryOptions(),
  );

  const query = search.trim().toLowerCase();
  const filtered = diet !== null || category !== "all" || query !== "";
  const results = (data ?? []).flatMap((canteen): CanteenResult[] => {
    if (pureOnly && !canteen.pureVeg) return [];
    const nameMatches = canteen.name.toLowerCase().includes(query);
    const dishes = canteen.menuItems.filter(
      (dish) =>
        (!diet || dish.diet === diet) &&
        (category === "all" ||
          foodCategories[category].matches.test(dish.name)) &&
        (nameMatches || dish.name.toLowerCase().includes(query)),
    );

    if (!dishes.length && (diet || category !== "all" || !nameMatches))
      return [];
    return [{ canteen, dishes, menuQuery: nameMatches ? "" : query }];
  });

  async function onRefresh() {
    setRefreshing(true);
    try {
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({
          queryKey: trpc.canteen.listActive.queryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.order.myOrders.queryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.auth.getMyProfile.queryKey(),
        }),
      ]);
    } finally {
      setRefreshing(false);
    }
  }

  function resetFilters() {
    setSearch("");
    setDiet(null);
    setPureOnly(false);
    setCategory("all");
  }

  const searchField = (
    <View
      style={[
        styles.searchFrame,
        inlineSearch && styles.inlineSearch,
        stackSearch && styles.stackedSearch,
      ]}
    >
      <View
        style={[
          styles.search,
          stackSearch && { flex: 0, minHeight: 50 },
          searchFocused && styles.searchFocused,
        ]}
      >
        <Feather name="search" size={19} color={palette.primary} aria-hidden />
        <TextInput
          accessibilityLabel="Search dishes or canteens"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={
            stackSearch || (!inlineSearch && width / fontScale >= 390)
              ? "Search dishes or canteens"
              : "Search food"
          }
          placeholderTextColor={palette.muted}
          returnKeyType="search"
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
        />
        {search ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => setSearch("")}
            style={({ pressed }) => [
              styles.clearSearch,
              pressed && styles.pressed,
            ]}
          >
            <Feather name="x" size={18} color={palette.muted} aria-hidden />
          </Pressable>
        ) : null}
      </View>
      <DietSwitch
        value={diet}
        onChange={(next) => {
          setDiet(next);
          setPureOnly(false);
          list.current?.scrollToOffset({ offset: 0, animated: !reduceMotion });
        }}
      />
    </View>
  );

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <ShellHeader storefront>{inlineSearch ? searchField : null}</ShellHeader>
      {!inlineSearch ? searchField : null}
      <View style={{ flex: 1 }}>
        <FlatList
          ref={list}
          key={columns}
          data={results}
          numColumns={columns}
          keyboardShouldPersistTaps="handled"
          keyExtractor={({ canteen }) => canteen.id}
          columnWrapperStyle={columns > 1 ? styles.gridRow : undefined}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void onRefresh()}
              tintColor={palette.primary}
              colors={[palette.primary]}
            />
          }
          ListHeaderComponent={
            <View>
              {!query ? (
                <View
                  style={[
                    styles.hero,
                    wide && styles.heroWide,
                    landscape && styles.heroShort,
                  ]}
                >
                  <CampusSky poster wide={wide} />
                  <Animated.View
                    entering={intro}
                    style={[
                      styles.heroCopy,
                      wide && styles.heroCopyWide,
                      landscape && styles.heroCopyShort,
                    ]}
                  >
                    <Text
                      accessibilityRole="header"
                      style={[
                        styles.heroTitle,
                        wide && !landscape && styles.heroTitleWide,
                      ]}
                    >
                      {compact ? "Good" : "Good food."}
                      {"\n"}
                      <Text style={styles.heroAccent}>
                        {compact ? "to go." : "Right here."}
                      </Text>
                    </Text>
                    <Text
                      style={[
                        styles.heroDescription,
                        wide && !landscape && styles.heroDescriptionWide,
                      ]}
                    >
                      Campus favourites, delivered by students.
                    </Text>
                    <MotionPressable
                      accessibilityRole="button"
                      accessibilityLabel="Explore menus"
                      onPress={() =>
                        list.current?.scrollToOffset({
                          offset: browseOffset.current,
                          animated: !reduceMotion,
                        })
                      }
                      style={({ pressed }) => [
                        styles.heroButtonWrap,
                        pressed && styles.pressed,
                      ]}
                      contentStyle={[styles.heroButton, styles.explore]}
                    >
                      <Text
                        style={[styles.heroButtonText, styles.exploreLabel]}
                      >
                        Explore menus
                      </Text>
                      <Feather
                        name="arrow-right"
                        size={16}
                        color={palette.midnight}
                        aria-hidden
                      />
                    </MotionPressable>
                  </Animated.View>
                  <Animated.View
                    entering={slide}
                    style={[styles.heroMedia, wide && styles.heroMediaWide]}
                    aria-hidden
                    pointerEvents="none"
                  >
                    <View style={[styles.plate, wide && styles.plateWide]}>
                      <Image
                        source={heroPhoto}
                        accessible={false}
                        style={fillPhoto}
                        resizeMode="contain"
                      />
                    </View>
                    {wide ? (
                      <Image
                        source={drinksPhoto}
                        accessible={false}
                        resizeMode="contain"
                        style={styles.icedCoffee}
                      />
                    ) : null}
                  </Animated.View>
                </View>
              ) : null}

              <View
                onLayout={({ nativeEvent }) => {
                  browseOffset.current = nativeEvent.layout.y;
                }}
                style={styles.discovery}
              >
                <Text accessibilityRole="header" style={styles.discoveryTitle}>
                  What are you craving?
                </Text>
                <View style={styles.categories}>
                  {foodCategoryKeys.map((key) => (
                    <CategoryTile
                      key={key}
                      category={key}
                      selected={category === key}
                      wide={wide}
                      onPress={() => setCategory(key)}
                    />
                  ))}
                </View>
              </View>

              {diet === "veg" && (
                <MotionPressable
                  accessibilityRole="checkbox"
                  aria-checked={pureOnly}
                  accessibilityLabel="Pure veg canteens only"
                  onPress={() => setPureOnly(!pureOnly)}
                  contentStyle={styles.pureToggle}
                >
                  <Feather
                    name={pureOnly ? "check-square" : "square"}
                    color={palette.primary}
                    size={19}
                    aria-hidden
                  />
                  <Text style={styles.cardMeta}>Pure veg canteens only</Text>
                </MotionPressable>
              )}
              <View style={styles.sectionHeader}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  Campus canteens
                </Text>
                {!isLoading && !isError ? (
                  <Text
                    accessibilityLiveRegion="polite"
                    style={styles.sectionCount}
                  >
                    {results.length}{" "}
                    {filtered
                      ? results.length === 1
                        ? "match"
                        : "matches"
                      : "on campus"}
                  </Text>
                ) : null}
              </View>
            </View>
          }
          ListEmptyComponent={
            isLoading ? (
              <Skeleton label="Loading canteens">
                <View style={styles.gridRow}>
                  {Array.from({ length: columns }, (_, index) => (
                    <View
                      key={index}
                      style={[styles.card, styles.skeletonCard]}
                    >
                      <View style={[styles.canteenIcon, styles.skeleton]} />
                      <View style={[styles.skeleton, styles.skeletonTitle]} />
                      <View style={[styles.skeleton, styles.skeletonCopy]} />
                    </View>
                  ))}
                </View>
              </Skeleton>
            ) : isError && !data ? (
              <BrowseFeedback
                icon="wifi-off"
                title="Canteens could not be loaded"
                copy="Check your connection and try again."
                action="Retry"
                onAction={() => void refetch()}
              />
            ) : !data?.length ? (
              <BrowseFeedback
                icon="coffee"
                title="No canteens are taking orders"
                copy="Check back later for campus menus."
                action="Refresh"
                onAction={() => void refetch()}
              />
            ) : filtered ? (
              <BrowseFeedback
                icon="search"
                title="No matches found"
                copy={
                  diet
                    ? "Only available dishes with a confirmed label are shown. Try clearing your filters."
                    : "Try a different dish, canteen name, or category."
                }
                action="Clear filters"
                onAction={resetFilters}
              />
            ) : null
          }
          renderItem={({ item }) => (
            <View style={columns > 1 ? { width: cellWidth } : undefined}>
              <CanteenCard
                result={item}
                onPress={() =>
                  router.push({
                    pathname: "/canteen/[id]",
                    params: {
                      id: item.canteen.id,
                      dish: item.menuQuery,
                      diet: diet ?? "all",
                      category,
                    },
                  })
                }
              />
            </View>
          )}
        />
        <BaoLauncher hidden={searchFocused} />
      </View>
      <ActiveOrderBar />
    </SafeAreaView>
  );
}

function CategoryTile({
  category,
  selected,
  wide,
  onPress,
}: {
  category: FoodCategory;
  selected: boolean;
  wide: boolean;
  onPress: () => void;
}) {
  const { styles, palette } = useStyles();

  const { label } = foodCategories[category];

  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.categoryButton,
        pressed && styles.pressed,
      ]}
      contentStyle={[styles.categoryTile, wide && styles.categoryTileWide]}
    >
      <View
        style={[
          styles.categoryArt,
          wide && styles.categoryArtWide,
          { backgroundColor: palette[categoryTints[category]] },
        ]}
      >
        <Image
          source={category === "all" ? heroPhoto : categoryPhotos[category]}
          accessible={false}
          style={styles.categoryImage}
          resizeMode="contain"
        />
        {selected ? (
          <Animated.View entering={quickFade} style={styles.categorySelected} />
        ) : null}
      </View>
      <Text
        style={[styles.categoryName, selected && styles.categoryNameSelected]}
      >
        {label}
      </Text>
    </MotionPressable>
  );
}

function BrowseFeedback({
  icon,
  title,
  copy,
  action,
  onAction,
}: {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  copy: string;
  action: string;
  onAction: () => void;
}) {
  const { styles, palette } = useStyles();

  return (
    <View style={[styles.card, styles.feedback]}>
      <View style={styles.canteenIcon}>
        <Feather name={icon} size={23} color={palette.primary} aria-hidden />
      </View>
      <Text accessibilityRole="header" style={styles.cardTitle}>
        {title}
      </Text>
      <Text style={styles.feedbackCopy}>{copy}</Text>
      <MotionPressable
        accessibilityRole="button"
        onPress={onAction}
        style={({ pressed }) => pressed && styles.pressed}
        contentStyle={styles.heroButton}
      >
        <Text style={styles.heroButtonText}>{action}</Text>
      </MotionPressable>
    </View>
  );
}

function CanteenCard({
  result,
  onPress,
}: {
  result: CanteenResult;
  onPress: () => void;
}) {
  const { styles, palette } = useStyles();

  const { canteen, dishes } = result;
  const lowestPrice = dishes.reduce(
    (lowest, dish) => Math.min(lowest, dish.price),
    Infinity,
  );
  const hasDishes = dishes.length > 0;
  const kind = foodCategoryKeys.find(
    (key) =>
      key !== "all" && foodCategories[key].matches.test(dishes[0]?.name ?? ""),
  );
  const thumbnail = kind && kind !== "all" ? categoryPhotos[kind] : heroPhoto;
  const status = !takingOrders(canteen)
    ? "Closed · Opens " + canteen.opensAt
    : hasDishes
      ? "Taking orders"
      : "No dishes available";
  const description = dishes
    .slice(0, 3)
    .map(({ name, diet }) => name + ", " + dietLabel(diet))
    .join(" · ");

  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={[
        canteen.name,
        canteen.pureVeg ? "Pure veg" : "",
        status,
        description,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={onPress}
      style={({ pressed }) => [styles.cardWrap, pressed && styles.pressed]}
      contentStyle={styles.card}
    >
      <View style={styles.cardTop}>
        <View style={styles.canteenIcon}>
          <Image
            source={thumbnail}
            accessible={false}
            style={styles.categoryImage}
            resizeMode="contain"
          />
        </View>
        <View style={styles.cardCopy}>
          <Text style={styles.cardTitle}>{canteen.name}</Text>
          {canteen.pureVeg && <DietTag value="veg" pure />}
          <Text
            style={[
              styles.availability,
              !hasDishes && styles.availabilityEmpty,
            ]}
          >
            {status}
          </Text>
        </View>
        <View style={styles.menuArrow}>
          <Feather
            name="arrow-up-right"
            size={18}
            color={palette.primary}
            aria-hidden
          />
        </View>
      </View>
      {hasDishes ? (
        <>
          <View style={styles.previews}>
            {dishes.slice(0, 3).map((dish) => (
              <View key={dish.id} style={styles.previewItem}>
                <DietTag value={dish.diet} iconOnly />
                <Text numberOfLines={1} style={styles.cardPreview}>
                  {dish.name}
                </Text>
              </View>
            ))}
          </View>
          <View style={styles.cardFooter}>
            <Text style={styles.cardMeta}>
              {dishes.length} {dishes.length === 1 ? "dish" : "dishes"}
            </Text>
            <Text style={styles.cardPrice}>
              From {formatCurrency(lowestPrice)}
            </Text>
          </View>
        </>
      ) : null}
    </MotionPressable>
  );
}

const useStyles = createThemedStyles(({ palette }) =>
  StyleSheet.create({
    availability: { color: palette.primary, fontSize: 12, fontWeight: "700" },
    availabilityEmpty: { color: palette.muted },
    canteenIcon: {
      alignItems: "center",
      justifyContent: "center",
      width: 48,
      height: 48,
      backgroundColor: palette.soft,
      borderRadius: radius.lg,
    },
    card: {
      backgroundColor: palette.surface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: palette.line,
      flex: 1,
      gap: 10,
      padding: 14,
    },
    cardCopy: { flex: 1, minWidth: 0, gap: 3 },
    cardFooter: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      marginTop: "auto",
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: palette.line,
    },
    cardMeta: {
      color: palette.muted,
      fontSize: 12,
      fontWeight: "600",
    },
    cardPreview: {
      flexShrink: 1,
      color: palette.muted,
      fontSize: 13,
      lineHeight: 19,
    },
    cardPrice: {
      color: palette.primary,
      fontSize: 13,
      fontWeight: "800",
      marginLeft: "auto",
    },
    cardTitle: {
      color: palette.ink,
      fontSize: 18,
      fontWeight: "800",
      letterSpacing: -0.35,
    },
    cardTop: { alignItems: "center", flexDirection: "row", gap: 10 },
    cardWrap: { flex: 1, marginBottom: 14 },
    menuArrow: {
      width: 34,
      height: 34,
      borderRadius: radius.circle,
      backgroundColor: palette.soft,
      alignItems: "center",
      justifyContent: "center",
    },
    categories: { flexDirection: "row", justifyContent: "space-between" },
    categoryArt: {
      height: 62,
      width: 62,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.circle,
    },
    categoryImage: { width: "88%", height: "88%" },
    categoryArtWide: { height: 72, width: 72 },
    categoryButton: { flex: 1, flexBasis: 0, minWidth: 0 },
    categoryName: {
      color: palette.ink,
      fontSize: 13,
      fontWeight: "700",
      textAlign: "center",
    },
    categoryNameSelected: { color: palette.primary, fontWeight: "800" },
    categorySelected: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: radius.circle,
      borderWidth: 2,
      borderColor: palette.primary,
    },
    categoryTile: {
      alignItems: "center",
      flex: 1,
      gap: 4,
      justifyContent: "center",
      minHeight: 82,
      paddingBottom: 3,
    },
    categoryTileWide: {
      flexDirection: "row",
      gap: 14,
      minHeight: 84,
      paddingVertical: 9,
    },
    clearSearch: {
      alignItems: "center",
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    discovery: { paddingTop: 19 },
    discoveryTitle: {
      color: palette.ink,
      fontSize: 20,
      fontWeight: "800",
      letterSpacing: -0.5,
      marginBottom: 11,
    },
    feedback: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderRadius: radius.lg,
      padding: 20,
    },
    feedbackCopy: {
      color: palette.muted,
      fontSize: 14,
      lineHeight: 20,
      textAlign: "center",
    },
    gridRow: { gap: gridGap },
    hero: {
      backgroundColor: palette.hero,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: palette.line,
      flexDirection: "row",
      marginHorizontal: -5,
      overflow: "hidden",
    },
    heroAccent: { color: palette.primary, fontWeight: "800" },
    explore: {
      backgroundColor: palette.highlight,
      borderRadius: radius.circle,
      gap: 8,
    },
    exploreLabel: { color: palette.midnight },
    heroButton: {
      alignItems: "center",
      backgroundColor: palette.action,
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 6,
      minHeight: 48,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    heroButtonText: {
      color: palette.onAction,
      flexShrink: 1,
      fontSize: 13,
      fontWeight: "800",
    },
    heroButtonWrap: { alignSelf: "flex-start" },
    heroCopy: {
      alignItems: "flex-start",
      flex: 6,
      gap: 9,
      justifyContent: "center",
      paddingVertical: 20,
      paddingLeft: layout.gutter,
      paddingRight: 0,
      zIndex: 1,
    },
    heroCopyWide: { gap: 12, paddingLeft: 36, paddingVertical: 24 },
    heroDescription: {
      paddingRight: 10,
      color: palette.muted,
      fontSize: 13,
      lineHeight: 18,
      maxWidth: 350,
    },
    heroDescriptionWide: { fontSize: 16, lineHeight: 23 },
    heroMedia: {
      flex: 5,
      minWidth: 0,
      alignItems: "center",
      justifyContent: "center",
    },
    heroMediaWide: { flex: 5, marginRight: 20 },
    plate: {
      position: "absolute",
      width: "104%",
      height: "100%",
      left: "-1%",
      top: "5%",
      transform: [{ rotate: "-14deg" }],
    },
    plateWide: { top: "0%", height: "100%", width: "75%", left: "4%" },
    icedCoffee: {
      position: "absolute",
      height: "73%",
      width: "39%",
      right: "1%",
      bottom: "5%",
      transform: [{ rotate: "11deg" }],
    },
    heroTitle: {
      color: palette.ink,
      fontSize: 31,
      fontWeight: "900",
      letterSpacing: -1.2,
      lineHeight: 40,
      paddingBottom: 3,
    },
    heroTitleWide: { fontSize: 49, letterSpacing: -2.2, lineHeight: 63 },
    heroWide: { minHeight: 268, marginHorizontal: 0, marginTop: 10 },
    heroShort: { minHeight: 182, marginTop: 0 },
    heroCopyShort: { gap: 7, paddingVertical: 12 },
    listContent: {
      alignSelf: "center",
      maxWidth: layout.storefront,
      paddingBottom: 90,
      paddingHorizontal: layout.gutter,
      width: "100%",
    },
    pressed: { opacity: 0.8 },
    root: { flex: 1 },
    search: {
      flex: 1,
      minWidth: 0,
      alignItems: "center",
      backgroundColor: palette.ground,
      borderRadius: radius.circle,
      borderColor: palette.line,
      borderWidth: 1,
      flexDirection: "row",
      gap: 10,
      paddingLeft: 14,
    },
    searchFocused: { borderColor: palette.primary },
    inlineSearch: { flex: 1, maxWidth: 550, paddingTop: 0, paddingBottom: 0 },
    stackedSearch: { flexDirection: "column", alignItems: "stretch" },
    pureToggle: {
      flexDirection: "row",
      minHeight: 48,
      alignItems: "center",
      gap: 8,
      alignSelf: "flex-start",
    },
    previews: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
    previewItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      maxWidth: "100%",
    },
    searchFrame: {
      flexDirection: "row",
      gap: 8,
      alignItems: "center",
      alignSelf: "center",
      maxWidth: layout.storefront,
      paddingHorizontal: layout.gutter,
      paddingBottom: 14,
      paddingTop: 2,
      width: "100%",
    },
    searchInput: {
      color: palette.ink,
      flex: 1,
      fontSize: 16,
      minHeight: 48,
      minWidth: 0,
      paddingRight: 10,
    },
    sectionCount: { color: palette.muted, fontSize: 13, fontWeight: "600" },
    sectionHeader: {
      alignItems: "baseline",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      justifyContent: "space-between",
      paddingBottom: 12,
      marginTop: 22,
    },
    sectionTitle: {
      color: palette.ink,
      fontSize: 23,
      fontWeight: "800",
      letterSpacing: -0.65,
    },
    skeleton: { backgroundColor: palette.selected, borderRadius: radius.sm },
    skeletonCard: { minHeight: 133 },
    skeletonCopy: { height: 12, width: "80%" },
    skeletonTitle: { height: 16, width: "62%" },
  }),
);
