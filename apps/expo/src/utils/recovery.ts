// A failed background refresh can have both a cached value and an error.
// Auth and tabs must agree on which screen owns that state.
export function profileGate(profile: {
  data?: { hasProfile: boolean };
  isPending: boolean;
  error: { data?: { code?: string } | null } | null;
}) {
  if (
    profile.error?.data?.code === "UNAUTHORIZED" ||
    profile.error?.data?.code === "FORBIDDEN"
  )
    return "expired";
  if (profile.data) return profile.data.hasProfile ? "ready" : "setup";
  return profile.isPending ? "loading" : "retry";
}

export function findCheckout<
  T extends { buyerId: string; checkoutId: string | null },
>(orders: readonly T[], owner: string, checkoutId: string) {
  return orders.find(
    (order) => order.buyerId === owner && order.checkoutId === checkoutId,
  );
}

// An interrupted checkout can finish while the app is closed. A new cart
// must not reopen that order or reuse its idempotency key.
export function shouldResumeCheckout(status: string, submittedHere: boolean) {
  return (
    submittedHere ||
    !["DELIVERED", "CANCELLED", "COMPLETED", "FAILED"].includes(status)
  );
}
