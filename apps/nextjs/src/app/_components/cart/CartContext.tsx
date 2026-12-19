"use client";

import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import type { CartLine, CheckoutIntent } from "@acme/api/campus-rules";
import {
  cartProblem,
  createCheckoutSession,
  foodLimit,
  restoredCart,
} from "@acme/api/campus-rules";

import { useTRPC } from "~/trpc/react";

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

export function CartProvider({
  children,
  owner,
}: {
  children: ReactNode;
  owner?: string;
}) {
  const [checkout] = useState(createCheckoutSession);
  const storageKey = "campdeliver_cart_v2_" + (owner ?? "guest");
  const trpc = useTRPC();
  const signedIn = !!owner;
  const [items, setItems] = useState<CartItem[]>([]);
  const [canteenId, setCanteenId] = useState<string | null>(null);
  const [canteenName, setCanteenName] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);

  // Restore cart from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          items: CartItem[];
          canteenId: string | null;
          canteenName: string | null;
        };
        if (Array.isArray(parsed.items)) {
          const restored = restoredCart(parsed.items);
          setItems(restored);
          setCanteenId(restored[0]?.canteenId ?? null);
          setCanteenName(restored[0]?.canteenName ?? null);
        }
      }
    } catch (err) {
      console.error("Failed to restore cart:", err);
    } finally {
      setIsInitialized(true);
    }
  }, [storageKey]);

  // Save cart to localStorage on updates
  useEffect(() => {
    if (!isInitialized) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ items, canteenId, canteenName }),
      );
    } catch (err) {
      console.error("Failed to save cart:", err);
    }
  }, [items, canteenId, canteenName, isInitialized, storageKey]);

  const config = useQuery({
    ...trpc.payment.config.queryOptions(),
    enabled: signedIn,
    staleTime: 60000,
  });
  const foodLimitPaise = config.data?.foodLimitPaise ?? foodLimit(0);
  const replaceItems = (next: CartItem[]) => {
    if (!next.length) checkout.reset();
    setItems(next);
    setCanteenId(next[0]?.canteenId ?? null);
    setCanteenName(next[0]?.canteenName ?? null);
  };
  function apply(next: CartItem[], increasing: boolean) {
    const problem = increasing ? cartProblem(next, foodLimitPaise) : null;
    if (problem) {
      window.alert(problem);
      return;
    }
    replaceItems(next);
  }
  const addItem = (item: Omit<CartItem, "quantity">) => {
    const switching = canteenId && canteenId !== item.canteenId;
    if (
      switching &&
      !window.confirm(
        "Replace the current cart with items from " + item.canteenName + "?",
      )
    )
      return;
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
  const clearCart = () => {
    checkout.reset();
    setItems([]);
    setCanteenId(null);
    setCanteenName(null);
    try {
      localStorage.removeItem(storageKey);
    } catch (err) {
      console.warn("Failed to clear cart storage:", err);
    }
  };

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalPrice = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  return (
    <CartContext.Provider
      value={{
        prepareOrder: checkout.prepareOrder,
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
