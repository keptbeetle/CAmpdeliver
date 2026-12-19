import { useCallback, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { validHours } from "@acme/api/campus-rules";

import type { Diet } from "~/components/app/Diet";
import type { RouterOutputs } from "~/utils/api";
import {
  AdminEntityCard,
  AdminField,
  AdminListSkeleton,
  AdminScreenHeader,
  AdminSectionTitle,
  AdminSwitchRow,
} from "~/components/admin/AdminControls";
import { DietTag, DishTypePicker } from "~/components/app/Diet";
import { formatCurrency, radius, shadow } from "~/components/app/theme";
import { Text } from "~/components/app/Typography";
import {
  AppButton,
  EmptyState,
  InlineNotice,
  LoadingState,
  SectionCard,
} from "~/components/app/ui";
import { AdminLocationPicker } from "~/components/maps/AdminLocationPicker";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { confirmAppAction, showAppAlert } from "~/utils/dialog";

type Canteen = RouterOutputs["canteen"]["listAll"][number];
type MenuItem = RouterOutputs["menu"]["listByCanteen"][number];

const CAMPUS_LOCATION = { latitude: 23.1765, longitude: 80.0211 };
const NEW_CANTEEN = {
  name: "",
  latitude: CAMPUS_LOCATION.latitude,
  longitude: CAMPUS_LOCATION.longitude,
  opensAt: "",
  closesAt: "",
  radiusText: "50",
  isActive: true,
};

function validLocation(latitude: number, longitude: number) {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Please try again.";
}

export default function ManageCanteensScreen() {
  const { styles, colors } = useStyles();

  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState(NEW_CANTEEN);
  const [newMax, setNewMax] = useState("20");
  const [editMax, setEditMax] = useState("");
  const [newDiet, setNewDiet] = useState<Diet | null>(null);
  const [editDiet, setEditDiet] = useState<Diet | null>(null);
  const [newMenuName, setNewMenuName] = useState("");
  const [newMenuPrice, setNewMenuPrice] = useState("");
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [editMenuName, setEditMenuName] = useState("");
  const [editMenuPrice, setEditMenuPrice] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const profileQuery = useQuery(trpc.auth.getMyProfile.queryOptions());
  const isAdmin = profileQuery.data?.role === "ADMIN";
  const canteensQuery = useQuery({
    ...trpc.canteen.listAll.queryOptions(),
    enabled: isAdmin,
  });
  const menuQuery = useQuery({
    ...trpc.menu.listByCanteen.queryOptions({ canteenId: selectedId ?? "" }),
    enabled: isAdmin && Boolean(selectedId),
  });

  const createCanteen = useMutation(trpc.canteen.create.mutationOptions());
  const updateCanteen = useMutation(trpc.canteen.update.mutationOptions());
  const deleteCanteen = useMutation(trpc.canteen.delete.mutationOptions());
  const createMenu = useMutation(trpc.menu.create.mutationOptions());
  const updateMenu = useMutation(trpc.menu.update.mutationOptions());
  const deleteMenu = useMutation(trpc.menu.delete.mutationOptions());

  const canteens = canteensQuery.data ?? [];
  const selectedCanteen =
    canteens.find((canteen) => canteen.id === selectedId) ?? null;

  const refreshCanteens = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.canteen.listAll.queryKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.canteen.listActive.queryKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.canteen.listActiveWithMenu.queryKey(),
      }),
    ]);
  }, [queryClient]);

  const refreshMenu = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.menu.listByCanteen.queryKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.canteen.listActiveWithMenu.queryKey(),
      }),
    ]);
  }, [queryClient]);

  const beginNew = () => {
    setSelectedId(null);
    setDraft(NEW_CANTEEN);
    setEditingMenuId(null);
    setNewDiet(null);
    setNewMenuName("");
    setNewMenuPrice("");
    setNewMax("20");
  };

  const selectCanteen = (canteen: Canteen) => {
    if (selectedId !== canteen.id) {
      setNewMenuName("");
      setNewMenuPrice("");
      setNewMax("20");
      setNewDiet(null);
    }
    setSelectedId(canteen.id);
    setDraft({
      opensAt: canteen.opensAt ?? "",
      closesAt: canteen.closesAt ?? "",
      name: canteen.name,
      latitude: canteen.latitude,
      longitude: canteen.longitude,
      radiusText: String(canteen.radius),
      isActive: canteen.isActive,
    });
    setEditingMenuId(null);
  };

  const saveCanteen = async () => {
    if (busyKey) return;
    if (!validHours(draft.opensAt, draft.closesAt)) {
      showAppAlert(
        "Check opening hours",
        "Use two different 24-hour times such as 08:00 and 21:30, or leave both blank.",
      );
      return;
    }
    const name = draft.name.trim();
    const radiusMeters = Number(draft.radiusText);
    if (!name) {
      showAppAlert("Canteen name required", "Enter a name before saving.");
      return;
    }
    if (
      !Number.isInteger(radiusMeters) ||
      radiusMeters <= 0 ||
      radiusMeters > 1000
    ) {
      showAppAlert(
        "Invalid pickup radius",
        "Enter a whole number between 1 and 1,000 metres.",
      );
      return;
    }
    if (!validLocation(draft.latitude, draft.longitude)) {
      showAppAlert(
        "Invalid map location",
        "Place the canteen at a valid map coordinate.",
      );
      return;
    }

    setBusyKey("canteen-save");
    try {
      const payload = {
        name,
        latitude: draft.latitude,
        longitude: draft.longitude,
        radius: Math.round(radiusMeters),
        opensAt: draft.opensAt || null,
        closesAt: draft.closesAt || null,
        isActive: draft.isActive,
      };
      if (selectedId) {
        await updateCanteen.mutateAsync({ id: selectedId, ...payload });
        showAppAlert(
          "Canteen updated",
          `${name} is ready with the latest settings.`,
        );
      } else {
        const created = await createCanteen.mutateAsync(payload);
        if (created?.id) setSelectedId(created.id);
        showAppAlert(
          "Canteen created",
          `${name} is now available in admin tools.`,
        );
      }
      await refreshCanteens();
    } catch (error) {
      showAppAlert("Could not save canteen", errorMessage(error));
    } finally {
      setBusyKey(null);
    }
  };

  const requestDeleteCanteen = () => {
    if (!selectedId || busyKey) return;
    confirmAppAction({
      title: "Delete this canteen?",
      message:
        "This removes the canteen and its associated menu data. Historical orders remain governed by the database constraints.",
      confirmLabel: "Delete canteen",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          setBusyKey("canteen-delete");
          try {
            await deleteCanteen.mutateAsync({ id: selectedId });
            await refreshCanteens();
            beginNew();
            showAppAlert("Canteen deleted");
          } catch (error) {
            showAppAlert("Could not delete canteen", errorMessage(error));
          } finally {
            setBusyKey(null);
          }
        })();
      },
    });
  };

  const addMenuItem = async () => {
    if (!selectedId || busyKey) return;
    if (
      !Number.isSafeInteger(Number(newMax)) ||
      Number(newMax) < 1 ||
      Number(newMax) > 2147483647
    ) {
      showAppAlert("Check the dish limit", "Enter a positive whole number.");
      return;
    }
    const name = newMenuName.trim();
    const rupees = Number(newMenuPrice);
    if (!name) {
      showAppAlert("Item name required");
      return;
    }
    if (!Number.isFinite(rupees) || rupees <= 0) {
      showAppAlert("Invalid price", "Enter a price greater than ₹0.");
      return;
    }

    if (!newDiet) {
      showAppAlert(
        "Choose a dish type",
        "Select Veg or Non-veg before adding this item.",
      );
      return;
    }
    setBusyKey("menu-create");
    try {
      await createMenu.mutateAsync({
        maxQuantity: Number(newMax),
        diet: newDiet,
        canteenId: selectedId,
        name,
        price: Math.round(rupees * 100),
        isAvailable: true,
      });
      setNewDiet(null);
      setNewMenuName("");
      setNewMenuPrice("");
      setNewMax("20");
      await refreshMenu();
    } catch (error) {
      showAppAlert("Could not add menu item", errorMessage(error));
    } finally {
      setBusyKey(null);
    }
  };

  const toggleMenuAvailability = async (item: MenuItem, value: boolean) => {
    if (busyKey) return;
    setBusyKey(`menu-toggle-${item.id}`);
    try {
      await updateMenu.mutateAsync({ id: item.id, isAvailable: value });
      await refreshMenu();
    } catch (error) {
      showAppAlert("Could not update availability", errorMessage(error));
    } finally {
      setBusyKey(null);
    }
  };

  const beginEditMenu = (item: MenuItem) => {
    setEditingMenuId(item.id);
    setEditDiet(item.diet ?? null);
    setEditMax(String(item.maxQuantity));
    setEditMenuName(item.name);
    setEditMenuPrice((item.price / 100).toFixed(2));
  };

  const saveMenuEdit = async (item: MenuItem) => {
    if (busyKey) return;
    if (
      !Number.isSafeInteger(Number(editMax)) ||
      Number(editMax) < 1 ||
      Number(editMax) > 2147483647
    ) {
      showAppAlert("Check the dish limit", "Enter a positive whole number.");
      return;
    }
    const name = editMenuName.trim();
    const rupees = Number(editMenuPrice);
    if (!name || !Number.isFinite(rupees) || rupees <= 0) {
      showAppAlert(
        "Check item details",
        "Use a name and a positive rupee price.",
      );
      return;
    }

    if (!editDiet) {
      showAppAlert(
        "Choose a dish type",
        "Select Veg or Non-veg before saving this item.",
      );
      return;
    }
    setBusyKey(`menu-edit-${item.id}`);
    try {
      await updateMenu.mutateAsync({
        id: item.id,
        maxQuantity: Number(editMax),
        diet: editDiet,
        name,
        price: Math.round(rupees * 100),
      });
      setEditingMenuId(null);
      await refreshMenu();
    } catch (error) {
      showAppAlert("Could not update menu item", errorMessage(error));
    } finally {
      setBusyKey(null);
    }
  };

  const requestDeleteMenu = (item: MenuItem) => {
    if (busyKey) return;
    confirmAppAction({
      title: `Delete ${item.name}?`,
      message: "This removes the item from the canteen menu.",
      confirmLabel: "Delete item",
      destructive: true,
      onConfirm: () => {
        void (async () => {
          setBusyKey(`menu-delete-${item.id}`);
          try {
            await deleteMenu.mutateAsync({ id: item.id });
            if (editingMenuId === item.id) setEditingMenuId(null);
            await refreshMenu();
          } catch (error) {
            showAppAlert("Could not delete menu item", errorMessage(error));
          } finally {
            setBusyKey(null);
          }
        })();
      },
    });
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        canteensQuery.refetch(),
        selectedId ? menuQuery.refetch() : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [canteensQuery, menuQuery, selectedId]);

  if (profileQuery.isLoading) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.centerState}>
          <LoadingState title="Checking admin access" />
        </View>
      </SafeAreaView>
    );
  }

  if (!isAdmin) return <Redirect href="/" />;

  const radiusMeters = Number(draft.radiusText);
  const mapRadius =
    Number.isFinite(radiusMeters) && radiusMeters > 0 ? radiusMeters : 1;

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <AdminScreenHeader
        title="Canteen manager"
        subtitle="Catalog, pickup zones & menus"
        icon="shopping-bag"
        onBack={() => router.back()}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void onRefresh()}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          <InlineNotice
            icon="map"
            title="Mobile admin map"
            copy="Tap the map to place the pickup marker. The shaded ring is the radius used by nearby delivery quest logic."
          />

          <SectionCard style={styles.sectionGap}>
            <AdminSectionTitle
              icon="coffee"
              title="Campus canteens"
              copy={`${canteens.length} configured · inactive locations stay editable`}
              action={
                <Pressable
                  accessibilityLabel="Add new canteen"
                  accessibilityRole="button"
                  onPress={beginNew}
                  style={({ pressed }) => [
                    styles.addIcon,
                    pressed && styles.pressed,
                  ]}
                >
                  <Feather name="plus" size={19} color={colors.white} />
                </Pressable>
              }
            />

            {canteensQuery.isLoading ? (
              <AdminListSkeleton label="Loading canteens" />
            ) : canteensQuery.isError ? (
              <EmptyState
                icon="wifi-off"
                title="Canteens could not be loaded"
                copy="Pull to refresh or check the admin session."
              />
            ) : canteens.length === 0 ? (
              <EmptyState
                icon="coffee"
                title="No canteens configured"
                copy="Create the first pickup point below."
              />
            ) : (
              <View style={styles.entityList}>
                {canteens.map((canteen) => (
                  <AdminEntityCard
                    key={canteen.id}
                    icon="coffee"
                    title={canteen.name}
                    meta={`${canteen.radius} m pickup radius · ${canteen.isActive ? "Active" : "Inactive"}`}
                    active={canteen.isActive}
                    selected={selectedId === canteen.id}
                    onPress={() => selectCanteen(canteen)}
                  />
                ))}
              </View>
            )}
          </SectionCard>

          <SectionCard style={styles.sectionGap}>
            <AdminSectionTitle
              icon={selectedId ? "edit-3" : "plus-circle"}
              title={selectedId ? "Edit canteen" : "New canteen"}
              copy={
                selectedCanteen
                  ? `Editing ${selectedCanteen.name}`
                  : "Place the marker, define the pickup radius, then save."
              }
            />

            <View style={styles.formGap}>
              <AdminField
                label="Canteen name"
                value={draft.name}
                onChangeText={(name) =>
                  setDraft((current) => ({ ...current, name }))
                }
                placeholder="e.g. Night Canteen"
                autoCapitalize="words"
                editable={!busyKey}
              />
              <AdminField
                label="Pickup radius (metres)"
                value={draft.radiusText}
                onChangeText={(radiusText) =>
                  setDraft((current) => ({ ...current, radiusText }))
                }
                placeholder="50"
                keyboardType="number-pad"
                inputMode="numeric"
                editable={!busyKey}
                helper="Deliverers use this zone when discovering nearby quests."
              />
              <AdminField
                label="Opens daily · IST"
                placeholder="08:00"
                helper="Use 24-hour times. Leave both blank for manual availability."
                value={draft.opensAt}
                maxLength={5}
                onChangeText={(opensAt) =>
                  setDraft((current) => ({ ...current, opensAt }))
                }
                editable={!busyKey}
              />
              <AdminField
                label="Closes · IST"
                placeholder="21:30"
                helper="An earlier closing time means the following morning."
                value={draft.closesAt}
                maxLength={5}
                onChangeText={(closesAt) =>
                  setDraft((current) => ({ ...current, closesAt }))
                }
                editable={!busyKey}
              />
              <AdminSwitchRow
                label="Active for ordering"
                helper="Inactive canteens stay in admin history but disappear from buyer discovery."
                value={draft.isActive}
                onValueChange={(isActive) =>
                  setDraft((current) => ({ ...current, isActive }))
                }
                disabled={Boolean(busyKey)}
              />

              <AdminLocationPicker
                kind="canteen"
                latitude={draft.latitude}
                longitude={draft.longitude}
                radiusMeters={mapRadius}
                onLocationChange={(latitude, longitude) =>
                  setDraft((current) => ({ ...current, latitude, longitude }))
                }
              />

              <View style={styles.coordinateRow}>
                <View style={styles.coordinateField}>
                  <AdminField
                    label="Latitude"
                    value={draft.latitude.toFixed(6)}
                    editable={false}
                  />
                </View>
                <View style={styles.coordinateField}>
                  <AdminField
                    label="Longitude"
                    value={draft.longitude.toFixed(6)}
                    editable={false}
                  />
                </View>
              </View>

              <View style={styles.actionRow}>
                {selectedId ? (
                  <View style={styles.actionFlex}>
                    <AppButton
                      label="Delete"
                      icon="trash-2"
                      tone="danger"
                      loading={busyKey === "canteen-delete"}
                      disabled={Boolean(
                        busyKey && busyKey !== "canteen-delete",
                      )}
                      onPress={requestDeleteCanteen}
                    />
                  </View>
                ) : null}
                <View style={styles.actionFlexWide}>
                  <AppButton
                    label={selectedId ? "Save changes" : "Create canteen"}
                    icon="check"
                    loading={busyKey === "canteen-save"}
                    disabled={Boolean(busyKey && busyKey !== "canteen-save")}
                    onPress={() => void saveCanteen()}
                  />
                </View>
              </View>
            </View>
          </SectionCard>

          {selectedId ? (
            <SectionCard style={styles.sectionGap}>
              <AdminSectionTitle
                icon="list"
                title="Menu items"
                copy="Choose a dish type for every item. A menu earns the Pure veg label only when every dish is marked Veg, including sold-out items."
              />

              <View style={styles.formGap}>
                <View style={styles.menuAddCard}>
                  <Text style={styles.menuAddTitle}>Add an item</Text>
                  <AdminField
                    label="Item name"
                    value={newMenuName}
                    onChangeText={setNewMenuName}
                    placeholder="e.g. Veg Sandwich"
                    editable={!busyKey}
                  />
                  <AdminField
                    label="Price (₹)"
                    value={newMenuPrice}
                    onChangeText={setNewMenuPrice}
                    placeholder="60"
                    keyboardType="decimal-pad"
                    inputMode="decimal"
                    editable={!busyKey}
                  />
                  <AdminField
                    label="Maximum per order"
                    helper="Set for this dish, for example 30 rotis or 4 burgers."
                    keyboardType="number-pad"
                    inputMode="numeric"
                    value={newMax}
                    onChangeText={setNewMax}
                    editable={!busyKey}
                  />
                  <Text style={styles.menuName}>Dish type (required)</Text>
                  <DishTypePicker
                    value={newDiet}
                    onChange={setNewDiet}
                    disabled={!!busyKey}
                  />
                  <AppButton
                    label="Add menu item"
                    icon="plus"
                    tone="secondary"
                    loading={busyKey === "menu-create"}
                    disabled={Boolean(busyKey && busyKey !== "menu-create")}
                    onPress={() => void addMenuItem()}
                  />
                </View>

                {menuQuery.isLoading ? (
                  <AdminListSkeleton label="Loading menu" />
                ) : menuQuery.isError ? (
                  <InlineNotice
                    tone="danger"
                    icon="alert-circle"
                    title="Menu could not be loaded"
                    copy="Pull to refresh and try again."
                  />
                ) : (menuQuery.data?.length ?? 0) === 0 ? (
                  <EmptyState
                    icon="shopping-bag"
                    title="No menu items yet"
                    copy="Add the first item above."
                  />
                ) : (
                  <View style={styles.menuList}>
                    {menuQuery.data?.map((item) => {
                      const editing = editingMenuId === item.id;
                      const itemBusy = busyKey?.includes(item.id) ?? false;
                      return (
                        <View key={item.id} style={styles.menuCard}>
                          {editing ? (
                            <View style={styles.formGapSmall}>
                              <AdminField
                                label="Item name"
                                value={editMenuName}
                                onChangeText={setEditMenuName}
                                editable={!busyKey}
                              />
                              <AdminField
                                label="Price (₹)"
                                value={editMenuPrice}
                                onChangeText={setEditMenuPrice}
                                keyboardType="decimal-pad"
                                inputMode="decimal"
                                editable={!busyKey}
                              />
                              <AdminField
                                label="Maximum per order"
                                helper="Set for this dish, for example 30 rotis or 4 burgers."
                                keyboardType="number-pad"
                                inputMode="numeric"
                                value={editMax}
                                onChangeText={setEditMax}
                                editable={!busyKey}
                              />
                              <Text style={styles.menuName}>
                                Dish type (required)
                              </Text>
                              <DishTypePicker
                                value={editDiet}
                                onChange={setEditDiet}
                                disabled={!!busyKey}
                              />
                              <View style={styles.inlineActions}>
                                <Pressable
                                  accessibilityRole="button"
                                  onPress={() => setEditingMenuId(null)}
                                  style={({ pressed }) => [
                                    styles.smallButton,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <Text style={styles.smallButtonText}>
                                    Cancel
                                  </Text>
                                </Pressable>
                                <Pressable
                                  accessibilityRole="button"
                                  disabled={Boolean(busyKey)}
                                  onPress={() => void saveMenuEdit(item)}
                                  style={({ pressed }) => [
                                    styles.smallButtonPrimary,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <Feather
                                    name="check"
                                    size={14}
                                    color={colors.white}
                                  />
                                  <Text style={styles.smallButtonPrimaryText}>
                                    {itemBusy ? "Saving…" : "Save"}
                                  </Text>
                                </Pressable>
                              </View>
                            </View>
                          ) : (
                            <>
                              <View style={styles.menuTopRow}>
                                <View style={styles.menuCopy}>
                                  <Text style={styles.menuName}>
                                    {item.name}
                                  </Text>
                                  <DietTag value={item.diet} />
                                  <Text style={styles.menuPrice}>
                                    {formatCurrency(item.price)} · Max{" "}
                                    {item.maxQuantity}
                                  </Text>
                                </View>
                                <View style={styles.menuIconActions}>
                                  <Pressable
                                    accessibilityLabel={`Edit ${item.name}`}
                                    accessibilityRole="button"
                                    disabled={Boolean(busyKey)}
                                    onPress={() => beginEditMenu(item)}
                                    style={({ pressed }) => [
                                      styles.menuIconButton,
                                      pressed && styles.pressed,
                                    ]}
                                  >
                                    <Feather
                                      name="edit-2"
                                      size={15}
                                      color={colors.primaryStrong}
                                    />
                                  </Pressable>
                                  <Pressable
                                    accessibilityLabel={`Delete ${item.name}`}
                                    accessibilityRole="button"
                                    disabled={Boolean(busyKey)}
                                    onPress={() => requestDeleteMenu(item)}
                                    style={({ pressed }) => [
                                      styles.menuIconButtonDanger,
                                      pressed && styles.pressed,
                                    ]}
                                  >
                                    <Feather
                                      name="trash-2"
                                      size={15}
                                      color={colors.danger}
                                    />
                                  </Pressable>
                                </View>
                              </View>
                              <View style={styles.availabilityRow}>
                                <View>
                                  <Text style={styles.availabilityLabel}>
                                    Available to order
                                  </Text>
                                  <Text style={styles.availabilityHelper}>
                                    {item.isAvailable
                                      ? "Visible to buyers"
                                      : "Temporarily hidden"}
                                  </Text>
                                </View>
                                <Switch
                                  accessibilityLabel={`${item.name} availability`}
                                  disabled={Boolean(busyKey)}
                                  value={item.isAvailable}
                                  onValueChange={(value) =>
                                    void toggleMenuAvailability(item, value)
                                  }
                                  trackColor={{
                                    false: colors.borderStrong,
                                    true: colors.success,
                                  }}
                                  thumbColor={colors.white}
                                />
                              </View>
                            </>
                          )}
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </SectionCard>
          ) : (
            <InlineNotice
              tone="caution"
              icon="info"
              title="Save the canteen before adding menu items"
              copy="Once the canteen exists, its menu editor appears here automatically."
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    actionFlex: {
      flex: 0.75,
    },
    actionFlexWide: {
      flex: 1.25,
    },
    actionRow: {
      flexDirection: "row",
      gap: 10,
    },
    addIcon: {
      alignItems: "center",
      backgroundColor: colors.action,
      borderRadius: radius.md,
      height: 48,
      justifyContent: "center",
      width: 48,
    },
    availabilityHelper: {
      color: colors.muted,
      fontSize: 10,
      marginTop: 2,
    },
    availabilityLabel: {
      color: colors.text,
      fontSize: 12,
      fontWeight: "800",
    },
    availabilityRow: {
      alignItems: "center",
      borderTopColor: colors.border,
      borderTopWidth: 1,
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 12,
      paddingTop: 10,
    },
    centerState: {
      flex: 1,
      justifyContent: "center",
      padding: 18,
    },
    content: {
      gap: 14,
      padding: 16,
      paddingBottom: 42,
    },
    coordinateField: {
      flex: 1,
    },
    coordinateRow: {
      flexDirection: "row",
      gap: 10,
    },
    entityList: {
      gap: 9,
      marginTop: 14,
    },
    flex: {
      flex: 1,
    },
    formGap: {
      gap: 14,
      marginTop: 16,
    },
    formGapSmall: {
      gap: 10,
    },
    inlineActions: {
      flexDirection: "row",
      gap: 8,
      justifyContent: "flex-end",
    },
    menuAddCard: {
      backgroundColor: colors.bgElevated,
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      gap: 11,
      padding: 13,
    },
    menuAddTitle: {
      color: colors.text,
      fontSize: 13,
      fontWeight: "900",
    },
    menuCard: {
      backgroundColor: colors.panel,
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      padding: 13,
      ...shadow,
    },
    menuCopy: {
      flex: 1,
      minWidth: 0,
    },
    menuIconActions: {
      flexDirection: "row",
      gap: 7,
    },
    menuIconButton: {
      alignItems: "center",
      backgroundColor: colors.primarySoft,
      borderRadius: radius.md,
      height: 34,
      justifyContent: "center",
      width: 34,
    },
    menuIconButtonDanger: {
      alignItems: "center",
      backgroundColor: colors.dangerSoft,
      borderRadius: radius.md,
      height: 34,
      justifyContent: "center",
      width: 34,
    },
    menuList: {
      gap: 9,
    },
    menuName: {
      color: colors.text,
      fontSize: 14,
      fontWeight: "900",
    },
    menuPrice: {
      color: colors.primaryStrong,
      fontSize: 12,
      fontWeight: "800",
      marginTop: 3,
    },
    menuTopRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: 10,
    },
    pressed: {
      opacity: 0.8,
    },
    root: {
      backgroundColor: colors.bg,
      flex: 1,
    },
    sectionGap: {
      gap: 0,
    },
    smallButton: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: radius.md,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 48,
      paddingHorizontal: 13,
    },
    smallButtonPrimary: {
      alignItems: "center",
      backgroundColor: colors.action,
      borderRadius: radius.md,
      flexDirection: "row",
      gap: 6,
      justifyContent: "center",
      minHeight: 48,
      paddingHorizontal: 13,
    },
    smallButtonPrimaryText: {
      color: colors.white,
      fontSize: 11,
      fontWeight: "900",
    },
    smallButtonText: {
      color: colors.muted,
      fontSize: 11,
      fontWeight: "800",
    },
  }),
);
