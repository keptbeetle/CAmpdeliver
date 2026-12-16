interface Menu {
  id: string;
  name: string;
  menuItems: {
    name: string;
    price: number;
    isAvailable: boolean;
    diet?: "veg" | "nonVeg" | null;
  }[];
}
export interface Answer {
  handoff?: boolean;
  text: string;
  links?: { label: string; path: string }[];
  suggestions?: string[];
}
const go = (label: string, path: string) => ({ label, path });
const orders = go("My orders", "/history_tab");
const home = go("Browse canteens", "/");
const support = go("Message admin", "/support");
const report = go("Report a problem", "/support?report=1");
export const questions = [
  "How do I order?",
  "How do I send feedback?",
  "How do I filter dishes?",
  "Where’s my order?",
  "How do I pay?",
  "Can I cancel?",
  "How do quests work?",
  "Why do I need GPS?",
  "How do I chat?",
  "How do I verify handover?",
  "Where are my earnings?",
];

const guides: [RegExp, string, Answer["links"]][] = [
  [
    /\b(report|problem|broken|wrong|missing|complaint|issue|refund|late|stuck|delayed)\b/,
    "Select the order in Student support and describe what happened. For general concerns, use Chat. Never share a password or handover code.",
    [report, orders],
  ],
  [
    /\b(feedback|suggestions?)\b/,
    "Open Feedback in the dashboard to share ideas with the admin team. They can see your name and reply in Student support.",
    [go("Share feedback", "/feedback")],
  ],
  [
    /\b(filters?|pure veg)\b/,
    "Tap Veg or Non-veg by search to see available dishes with that label. Tap again to clear it. Select Veg to see the Pure veg canteens only option. Every dish on those menus is marked Veg.",
    [home],
  ],
  [
    /\b(admin|contact|human|support|agent)\b/,
    "You can send a private message to the campus admin team. I won’t send this chat to them.",
    [support, report],
  ],
  [
    /\b(cancel|cancellation)\b/,
    "Open your active order and tap Cancel order before the deliverer confirms purchase. If the option is gone, contact the team.",
    [orders, support],
  ],
  [
    /\b(otp|handover|code|verify)\b/,
    "Share the handover code only with your assigned deliverer when you meet and receive your food. Keep login codes private.",
    [orders],
  ],
  [
    /\b(earnings|earned|income)\b/,
    "Earnings shows delivery fees from completed deliveries. Money spent buying the food is separate.",
    [go("View earnings", "/earnings")],
  ],
  [
    /\b(quest|quests|earn|deliverer|deliver)\b/,
    "Open Quests near a canteen and allow location access. Accept a nearby pickup, buy the items, deliver them and verify handover before collecting payment.",
    [go("Open quests", "/quests")],
  ],
  [
    /\b(pay|payment|payments|upi|fee|fees|cost|cash)\b/,
    "Checkout shows your food and fees. For pay-on-delivery orders, pay the deliverer directly after handover verification. Follow the amount shown on your order.",
    [orders, go("Checkout", "/checkout")],
  ],
  [
    /\b(gps|location|area|outside|campus|permission|permissions)\b/,
    "You can sign up anywhere. Delivery is limited to 1 km around the IIITDMJ campus map center. Turn on precise location and retry at checkout.",
    [go("Checkout", "/checkout")],
  ],
  [
    /\b(chat|call|message)\b/,
    "Open your active order after a deliverer accepts it. Choose Order chat to coordinate pickup or drop-off. Completed conversations are read-only.",
    [orders, support],
  ],
  [
    /\b(track|tracking|status|history|orders|where.*order)\b/,
    "Open Orders and select the order to see progress. Live tracking appears when available.",
    [orders],
  ],
  [
    /\b(notification|notifications|alerts|bell)\b/,
    "Tap the bell to see updates. Select one to open its conversation, quest or order.",
    [go("Notifications", "/notifications")],
  ],
  [
    /\b(cart|checkout)\b/,
    "Add dishes from one canteen, open View Cart, check your quantities and review the total before placing your order.",
    [go("Open cart", "/checkout"), home],
  ],
  [
    /\b(order|works?|start|use|guide|how to)\b/,
    "Pick a campus canteen, add dishes, then review your cart and delivery point. After you place the order, a nearby student can accept it.",
    [home, orders],
  ],
  [/\b(faq|faqs|help|hi|hello|hey)\b/, "What would you like to know?", []],
  [
    /^(find food|food|canteens?|menus?)$/,
    "Type a dish or canteen name, like “cold coffee”. I’ll look through currently available menus.",
    [home],
  ],
];
export function askBao(input: string, menus?: readonly Menu[]): Answer {
  const query = input
    .trim()
    .toLowerCase()
    .replace(/[?!.,]/g, "");
  const topic = guides.find(([pattern]) => pattern.test(query));
  if (topic)
    return {
      text: topic[1],
      links: topic[2],
      suggestions: topic[2]?.length ? undefined : questions,
    };
  const diet = /\bnon[- ]?veg(?:etarian)?\b/.test(query)
    ? "nonVeg"
    : /\bveg(?:etarian)?\b/.test(query)
      ? "veg"
      : null;
  const words = query
    .replace(/\b(?:non[- ]?)?veg(?:etarian)?\b/g, " ")
    .replace(
      /\b(find|a|an|the|any|at|near|me|show|please|i|want|where|can|get|is|there|do|you|have|available|for|looking|buy|some|to|eat)\b/g,
      " ",
    )
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length && !diet)
    return {
      handoff: true,
      text: "Try a dish name or choose a question.",
      suggestions: questions,
    };
  if (!menus)
    return {
      handoff: true,
      text: "I can’t check menus right now. Try again when your connection returns, or choose a guide.",
      suggestions: ["FAQs"],
      links: [home, support],
    };
  const matches = (text: string) =>
    words.every((word) => text.toLowerCase().includes(word));
  const links = menus.flatMap((c) => {
    const path = "/canteen/" + c.id;
    if (!diet && matches(c.name)) return [go(c.name, path)];
    return c.menuItems
      .filter(
        (d) =>
          d.isAvailable &&
          (!diet || d.diet === diet) &&
          matches(d.name + " " + c.name),
      )
      .map((d) =>
        go(
          d.name +
            (d.diet === "veg"
              ? " · Veg"
              : d.diet === "nonVeg"
                ? " · Non-veg"
                : "") +
            " · ₹" +
            (d.price / 100).toFixed(2) +
            " · " +
            c.name,
          path +
            "?dish=" +
            encodeURIComponent(d.name) +
            (diet ? "&diet=" + diet : ""),
        ),
      );
  });
  return links.length
    ? { text: "Here’s what I found on the menu.", links: links.slice(0, 5) }
    : {
        handoff: true,
        text: "I couldn’t find a match. Try a shorter dish name, browse the FAQs or ask an admin.",
        links: [home, support],
        suggestions: ["FAQs"],
      };
}
