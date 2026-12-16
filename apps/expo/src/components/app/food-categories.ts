export const foodCategories = {
  all: { label: "All", icon: "grid", matches: /./ },
  meals: {
    label: "Meals",
    icon: "box",
    matches:
      /\b(rice|biryani|pulao|thali|noodles|chow ?mein|pasta|pizza|burger|wrap|roll|parathas?|dosa|idli|chole|curry|dal|roti|meals?)\b/i,
  },
  snacks: {
    label: "Snacks",
    icon: "pie-chart",
    matches:
      /\b(samosas?|pakoras?|fries|sandwi(?:ch|ches)|toast|momos?|vada|chaat|maggi|poha|nachos|puffs?|biscuits?)\b/i,
  },
  drinks: {
    label: "Drinks",
    icon: "coffee",
    matches:
      /\b(chai|tea|coffee|juice|shake|shakes|lassi|soda|lemonade|water|cold drink|buttermilk)\b/i,
  },
} as const;

export type FoodCategory = keyof typeof foodCategories;
export const foodCategoryKeys: FoodCategory[] = [
  "all",
  "meals",
  "snacks",
  "drinks",
];

export function isFoodCategory(value: string): value is FoodCategory {
  return Object.hasOwn(foodCategories, value);
}
