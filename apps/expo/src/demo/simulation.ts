// Pure, local simulation. No identity, backend client, persistence, or device services.
import { cartProblem, foodLimit } from "@acme/api/campus-rules";

export type Role = "buyer" | "deliverer";

// Public demo selectors only. Never send the reserved domain to real sign-in.
export function demoLogin(
  identifier: string,
  password: string,
): Role | "invalid" | null {
  const email = identifier.trim().toLowerCase();
  if (!email.endsWith("@campdeliver.test")) return null;
  if (email === "buyer@campdeliver.test" && password === "BuyerDemo1!")
    return "buyer";
  if (email === "deliverer@campdeliver.test" && password === "DelivererDemo2!")
    return "deliverer";
  return "invalid";
}

export const visitors = { buyer: "Maya", deliverer: "Arjun" } as const;
export const stops = [
  "Library steps",
  "Sports pavilion",
  "East residence",
] as const;
export const menu = [
  { id: "wrap", name: "Paneer wrap", price: 6500, maxQuantity: 4, veg: true },
  {
    id: "noodles",
    name: "Chicken noodles",
    price: 8500,
    maxQuantity: 3,
    veg: false,
  },
  { id: "chai", name: "Masala chai", price: 1500, maxQuantity: 6, veg: true },
  {
    id: "sandwich",
    name: "Grilled sandwich",
    price: 5000,
    maxQuantity: 5,
    veg: true,
  },
] as const;
export const deliveryFee = 500;
export const questTime = 5 * 60 * 1000;
export const sampleCode = "4821";

export const steps = [
  {
    status: "BROADCASTED",
    role: "deliverer",
    title: "Finding a deliverer",
    label: "Accept quest",
    copy: "Arjun is near the café and can pick up Maya’s order.",
  },
  {
    status: "ACCEPTED",
    role: "deliverer",
    title: "Arjun will deliver your food",
    label: "Confirm availability",
    copy: "Check that every item is in stock before asking Maya to approve.",
  },
  {
    status: "ITEM_AVAILABLE",
    role: "buyer",
    title: "All items are available",
    label: "Approve purchase",
    copy: "After approval Arjun can pay the café. Cancellation will close.",
  },
  {
    status: "ITEM_AVAILABLE",
    role: "deliverer",
    title: "Maya approved the purchase",
    label: "Mark as purchased",
    copy: "Simulate Arjun paying for the food at the café.",
  },
  {
    status: "PURCHASED",
    role: "deliverer",
    title: "Food picked up",
    label: "Start delivery",
    copy: "The order is packed. Follow the sample route to the drop-off.",
  },
  {
    status: "ON_THE_WAY",
    role: "deliverer",
    title: "On the way",
    label: "Mark as nearby",
    copy: "Arjun is heading to the meeting point.",
  },
  {
    status: "NEAR_YOU",
    role: "deliverer",
    title: "Ready for handover",
    label: "Verify demo code",
    copy: "Use Maya’s sample code only after meeting at the drop-off.",
  },
  {
    status: "PAYMENT_DUE",
    role: "deliverer",
    title: "Handover verified",
    label: "Confirm simulated cash",
    copy: "Simulate cash on delivery. No money changes hands.",
  },
  {
    status: "DELIVERED",
    role: "deliverer",
    title: "Delivery complete",
    label: "",
    copy: "The demo is complete. No order or payment was recorded.",
  },
] as const;

interface Message {
  role: Role;
  text: string;
}
export interface Demo {
  role: Role;
  quantities: Record<string, number>;
  stop: number;
  stage: number;
  deadline: number;
  error: string;
  messages: Message[];
}
export type Event =
  | { type: "quantity"; id: string; delta: 1 | -1 }
  | { type: "stop"; index: number }
  | { type: "place"; now: number }
  | { type: "cancel" }
  | { type: "advance"; stage: number; role: Role; now: number; code?: string }
  | { type: "partner"; stage: number; now: number }
  | { type: "expire"; now: number }
  | { type: "message"; text: string }
  | { type: "switch" }
  | { type: "restart"; now: number };

export function begin(role: Role, now: number): Demo {
  const seeded = role === "deliverer";
  return {
    role,
    quantities: seeded ? { wrap: 1, chai: 2 } : {},
    stage: seeded ? 0 : -1,
    stop: 0,
    deadline: seeded ? now + questTime : 0,
    error: "",
    messages: [],
  };
}
export function lines(state: Demo) {
  return menu.flatMap((dish) => {
    const quantity = state.quantities[dish.id] ?? 0;
    return quantity
      ? [
          {
            ...dish,
            quantity,
            canteenId: "sample",
            canteenName: "Skyline Café",
          },
        ]
      : [];
  });
}
export function subtotal(state: Demo) {
  return lines(state).reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
}
export function canCancel(s: Demo) {
  return s.role === "buyer" ? s.stage >= 0 && s.stage <= 2 : s.stage === 1;
}
export function simulate(s: Demo, event: Event): Demo {
  const fail = (error: string) => ({ ...s, error });
  switch (event.type) {
    case "restart":
      return begin(s.role, event.now);
    case "switch":
      return {
        ...s,
        role: s.role === "buyer" ? "deliverer" : "buyer",
        error: "",
      };
    case "quantity": {
      if (
        s.role !== "buyer" ||
        s.stage !== -1 ||
        !menu.some((m) => m.id === event.id) ||
        Math.abs(event.delta) !== 1
      )
        return s;
      const quantity = (s.quantities[event.id] ?? 0) + event.delta;
      if (quantity < 0) return s;
      const next = {
        ...s,
        quantities: { ...s.quantities, [event.id]: quantity },
        error: "",
      };
      const problem = cartProblem(lines(next), foodLimit(0));
      return problem ? fail(problem) : next;
    }
    case "stop":
      return s.stage === -1 && s.role === "buyer" && stops[event.index]
        ? { ...s, stop: event.index, error: "" }
        : s;
    case "place": {
      if (s.stage !== -1 || s.role !== "buyer") return s;
      const items = lines(s);
      if (!items.length) return fail("Add food before placing an order.");
      const problem = cartProblem(items, foodLimit(0));
      if (problem) return fail(problem);
      return { ...s, stage: 0, deadline: event.now + questTime, error: "" };
    }
    case "expire":
    case "advance": {
      if (s.stage === 0 && event.now >= s.deadline)
        return { ...s, stage: -3, error: "" };
      if (event.type === "expire") return s;
      const step = steps[s.stage];
      if (
        !step ||
        s.stage >= steps.length - 1 ||
        s.stage !== event.stage ||
        event.role !== step.role ||
        event.role !== s.role
      )
        return s;
      if (step.status === "NEAR_YOU" && event.code !== sampleCode)
        return fail("That code didn’t match. Use the four digits in the demo.");
      return { ...s, stage: s.stage + 1, error: "" };
    }
    case "partner": {
      const partner = steps[s.stage]?.role;
      if (
        !partner ||
        partner === s.role ||
        s.stage !== event.stage ||
        s.stage === steps.length - 1
      )
        return s;
      // The simulated participant follows the same transition guards.
      const next = simulate(
        { ...s, role: partner },
        {
          type: "advance",
          role: partner,
          stage: s.stage,
          now: event.now,
          code: sampleCode,
        },
      );
      return { ...next, role: s.role };
    }
    case "cancel":
      return canCancel(s) ? { ...s, stage: -2, error: "", messages: [] } : s;
    case "message": {
      const text = event.text.trim();
      if (
        !text ||
        text.length > 240 ||
        s.stage < 1 ||
        s.stage >= steps.length - 1
      )
        return s;
      return {
        ...s,
        messages: [...s.messages.slice(-39), { text, role: s.role }],
      };
    }
    default:
      return s;
  }
}
