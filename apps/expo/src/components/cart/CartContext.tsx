import type React from "react";
import { createContext, useContext, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import type { CartLine, CheckoutIntent } from "@acme/api/campus-rules";
import { cartProblem, checkoutIntent, foodLimit } from "@acme/api/campus-rules";

import { useAuthSession } from "~/providers/AuthSessionProvider";
import { trpc } from "~/utils/api";
import { showAppAlert } from "~/utils/dialog";

export type CartItem = CartLine;
interface CartContextType {
  prepareOrder: (input: CheckoutIntent) => CheckoutIntent;
  foodLimitPaise: number;
  replaceItems: (items: CartItem[]) => void;
  items: CartItem[];
  canteenId: string | null;
  canteenName: string | null;
  addItem: (item: Omit<CartItem, "quantity">) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  totalItems: number;
  totalPrice: number; // in paise
}

const CartContext = createContext<CartContextType | undefined>(undefined);

function freshCart(owner: string | undefined) {
  let last: CheckoutIntent | null = null;
  return {
    owner,
    items: [] as CartItem[],
    prepareOrder: (input: CheckoutIntent) => {
      // Only retries of this exact checkout can reuse the original GPS fix.
      last = checkoutIntent(
        last?.checkoutId === input.checkoutId ? last : null,
        input,
      );
      return last;
    },
  };
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { session, isLoading } = useAuthSession();
  const owner = session?.user.id;
  // Reset only cart data on identity change. Remounting the navigator here
  // would discard the ongoing email verification and profile setup screens.
  const [cart, setCart] = useState(() => freshCart(owner));
  if (cart.owner !== owner) setCart(freshCart(owner));
  const { items, prepareOrder } = cart;
  const canteenId = items[0]?.canteenId ?? null;
  const canteenName = items[0]?.canteenName ?? null;
  const config = useQuery({
    ...trpc.payment.config.queryOptions(),
    enabled: !!session && !isLoading,
    staleTime: 60000,
  });
  const foodLimitPaise = config.data?.foodLimitPaise ?? foodLimit(0);
  const replaceItems = (next: CartItem[]) => {
    setCart((current) =>
      current.owner !== owner
        ? current
        : next.length
          ? { ...current, items: next }
          : freshCart(owner),
    );
  };
  function apply(next: CartItem[], increasing: boolean) {
    const problem = increasing ? cartProblem(next, foodLimitPaise) : null;
    if (problem) {
      showAppAlert("Cart limit", problem);
      return;
    }
    replaceItems(next);
  }
  const addItem = (item: Omit<CartItem, "quantity">) => {
    const switching = canteenId && canteenId !== item.canteenId;

    const current = switching ? [] : items;
    const found = current.find((line) => line.id === item.id);
    apply(
      found
        ? current.map((line) =>
            line.id === item.id
              ? { ...item, quantity: found.quantity + 1 }
              : line,
          )
        : [...current, { ...item, quantity: 1 }],
      true,
    );
  };
  const updateQuantity = (id: string, quantity: number) => {
    const line = items.find((item) => item.id === id);
    if (!line || !Number.isSafeInteger(quantity)) return;
    apply(
      quantity <= 0
        ? items.filter((item) => item.id !== id)
        : items.map((item) => (item.id === id ? { ...item, quantity } : item)),
      quantity > line.quantity,
    );
  };
  const removeItem = (id: string) =>
    updateQuantity(
      id,
      (items.find((item) => item.id === id)?.quantity ?? 0) - 1,
    );
  const clearCart = () => replaceItems([]);

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalPrice = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  return (
    <CartContext.Provider
      value={{
        prepareOrder,
        foodLimitPaise,
        replaceItems,
        items,
        canteenId,
        canteenName,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        totalItems,
        totalPrice,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
