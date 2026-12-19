export const tours = {
  welcome: [
    [
      "wave",
      "Hi, I’m Bao!",
      "I can help you order food or earn a delivery fee. Tap my face in the corner anytime to find a dish or ask for help.",
    ],
    [
      "food",
      "Find your favourites",
      "Search by dish or canteen. Tap All to cycle through Non-veg and Veg. A Pure veg badge means every dish on the menu is vegetarian.",
    ],
    [
      "near",
      "Choose where to meet",
      "Check the landmark under CampDeliver. At checkout, use GPS or pin a spot on campus. Your deliverer will see the exact pin.",
    ],
    [
      "ride",
      "Pick up a quest",
      "Open Quests near a canteen. Check the dishes, time left and fee before accepting. You pay for the food first and collect cash at handover.",
    ],
    [
      "accept",
      "Stay in the loop",
      "Orders shows your progress. The bell holds updates, and Student support in your profile lets you report a problem or chat with an admin.",
    ],
  ],
  buyer: [
    [
      "search",
      "Your order is out for pickup",
      "Nearby students can accept your request until it expires. If nobody accepts, check Orders before trying again.",
    ],
    [
      "ride",
      "Follow your delivery",
      "Once a student accepts, you’ll see their name, a live map and chat. You can cancel before approving the purchase.",
    ],
    [
      "near",
      "Meet at your pin",
      "Your four-digit handover code appears when the deliverer marks themselves nearby. Share it in person only when you receive your food.",
    ],
    [
      "pay",
      "Pay once, in cash",
      "After the code is verified, pay the total shown, including the delivery fee. If anything goes wrong, use Student support in your profile.",
    ],
  ],
  deliverer: [
    [
      "accept",
      "Check the whole order",
      "Ask the canteen about every dish and quantity. Confirm availability only if they can prepare everything. Choose Items unavailable if they can’t.",
    ],
    [
      "pickup",
      "Pay for the food",
      "Wait for buyer approval, pay the canteen yourself and then confirm purchase. You can’t cancel normally after this step.",
    ],
    [
      "ride",
      "Head to the pin",
      "Tap Start delivery. Follow the map to the exact pin and use chat for directions. Tap Mark near you when you arrive.",
    ],
    [
      "near",
      "Verify the handover",
      "When you hand over the food, ask the buyer for their four-digit code and enter it here. Verify it before collecting cash.",
    ],
    [
      "pay",
      "Collect the full total",
      "Collect the food cost plus your delivery fee. Confirm payment only after receiving the cash. Report a problem if payment fails.",
    ],
  ],
} as const;

export type Tour = keyof typeof tours;
export const tourKey = (userId: string, tour: Tour) =>
  "campdeliver.bao.tour.v1." + userId + "." + tour;
// Only successful actions can start a walkthrough. Opening an old order or
// tapping a push notification must never interrupt a handover.
let recent: { id: string; role: "buyer" | "deliverer" } | undefined;
export function guideAfterOrder(id: string, role: "buyer" | "deliverer") {
  recent = { id, role };
}
export function orderGuide(id: string, buyer: boolean, deliverer: boolean) {
  if (recent?.id !== id) return null;
  if (recent.role === "buyer" && buyer) return "buyer";
  if (recent.role === "deliverer" && deliverer) return "deliverer";
  return null;
}
