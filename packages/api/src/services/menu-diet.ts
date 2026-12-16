// The badge describes the complete menu, even if a non-veg dish sells out.
// Older dishes have no confirmed diet and must not be counted as vegetarian.
export function feedMenu<
  T extends { diet: "veg" | "nonVeg" | null; isAvailable: boolean },
>(items: readonly T[]) {
  return {
    pureVeg: items.length > 0 && items.every((item) => item.diet === "veg"),
    menuItems: items.filter((item) => item.isAvailable),
  };
}
