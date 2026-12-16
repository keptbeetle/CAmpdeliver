import type { ReactNode } from "react";
import { createContext, useContext, useEffect } from "react";
import { Platform } from "react-native";
import { usePathname } from "expo-router";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";

import type { InboxItem } from "~/utils/inbox";
import { parseLedger, questLedgerKey } from "~/background/quest-alert-delivery";
import { ACTIVE_ORDER_STATUSES } from "~/components/app/theme";
import { authStorage } from "~/platform/auth-storage";
import { trpc } from "~/utils/api";
import {
  deviceAlertsKey,
  mergeDeviceAlerts,
  readDeviceAlerts,
} from "~/utils/device-alerts";
import { showAppAlert } from "~/utils/dialog";
import {
  addReceipts,
  chatUpdate,
  orderUpdates,
  readReceipts,
  recentInbox,
} from "~/utils/inbox";
import { useAuthSession } from "./AuthSessionProvider";

const InboxContext = createContext<ReturnType<typeof useInboxData> | null>(
  null,
);
let writes = Promise.resolve();

function useInboxData() {
  const { session, isLoading } = useAuthSession();
  const userId = session?.user.id ?? "";
  const client = useQueryClient();
  const path = usePathname();
  const enabled = Boolean(userId) && !isLoading;
  const polling = [
    "/",
    "/quests",
    "/earnings",
    "/history_tab",
    "/notifications",
  ].includes(path);
  const storageKey = "campdeliver.inbox.v1." + userId;
  const readKey = ["inbox", "read", userId] as const;
  const receipts = useQuery({
    queryKey: readKey,
    enabled,
    staleTime: Infinity,
    queryFn: async () => {
      await writes;
      return readReceipts(await authStorage.getItem(storageKey));
    },
  });
  const orders = useQuery({
    ...trpc.order.myOrders.queryOptions(),
    enabled,
    refetchInterval: polling ? 5000 : false,
  });
  const { data: profile } = useQuery({
    ...trpc.auth.getMyProfile.queryOptions(),
    enabled,
  });
  const support = useQuery({
    ...trpc.support.unread.queryOptions(),
    enabled: enabled && Boolean(profile),
    retry: false,
    refetchInterval: polling ? 30000 : false,
  });
  const device = useQuery({
    queryKey: ["inbox", "device", userId],
    enabled: enabled && Platform.OS !== "web",
    queryFn: async () => {
      const [pushes, ledger] = await Promise.all([
        authStorage.getItem(deviceAlertsKey(userId)),
        authStorage.getItem(questLedgerKey(userId)),
      ]);
      return {
        stored: readDeviceAlerts(pushes),
        nearby: parseLedger(ledger, Date.now()),
      };
    },
    refetchInterval: polling ? 30000 : false,
  });
  const mine = enabled
    ? (orders.data ?? []).filter(
        (o) => o.buyerId === userId || o.delivererId === userId,
      )
    : [];
  const live = mine.filter(
    (order) =>
      order.delivererId && ACTIVE_ORDER_STATUSES.includes(order.status),
  );
  const chats = useQueries({
    queries: live.map((order) =>
      trpc.chat.getMessages.queryOptions(
        { orderId: order.id },
        { enabled: polling, refetchInterval: polling ? 15000 : false },
      ),
    ),
  });
  const activity = mine.flatMap((order) => orderUpdates(order, userId));
  live.forEach((order, index) => {
    const chat = chatUpdate(order, chats[index]?.data?.[0], userId);
    if (chat) activity.push(chat);
  });
  const asOf = Math.max(
    orders.dataUpdatedAt,
    device.dataUpdatedAt,
    support.dataUpdatedAt,
    receipts.dataUpdatedAt,
  );
  if (enabled && device.data) {
    const owned = new Map(mine.map((o) => [o.id, o.canteenName]));
    activity.push(
      ...mergeDeviceAlerts(
        device.data.stored,
        device.data.nearby,
        owned,
        profile?.role === "ADMIN",
        asOf,
      ),
    );
  }
  for (const entry of support.data ?? []) {
    const reply = entry.kind === "reply";
    activity.push({
      id: "support." + entry.id,
      orderId: entry.studentId,
      at: new Date(entry.createdAt).getTime(),
      kind: reply ? "support" : "adminSupport",
      status: "",
      title: reply
        ? "Admin replied"
        : entry.kind === "report"
          ? "New problem report"
          : entry.kind === "feedback"
            ? "New app feedback"
            : "New support message",
      detail: reply ? "Read your reply" : "Open the support conversation",
    });
  }
  const items = recentInbox(activity, receipts.data ?? [], asOf);
  const loading = orders.isPending || receipts.isPending;
  const unread = loading ? 0 : items.filter((item) => item.unread).length;
  function markRead(entries: InboxItem[]) {
    if (!enabled || loading || !entries.length) return;
    const next = addReceipts(
      client.getQueryData<string[]>(readKey) ?? [],
      entries.map((item) => item.id),
    );
    client.setQueryData(readKey, next);
    // Serialize rapid taps and persist only opaque IDs, never chat content or codes.
    writes = writes
      .then(() => authStorage.setItem(storageKey, JSON.stringify(next)))
      .catch(() => {
        showAppAlert(
          "Read status wasn’t saved",
          "Your changes will last until you close the app.",
        );
      });
  }
  // A deep link, push or tracker shortcut can open an update without using the bell.
  useEffect(() => {
    if (loading || !unread) return;
    const viewed = items.filter(
      (item) =>
        item.unread &&
        ((item.kind === "quest" && path === "/quests") ||
          (item.kind === "canteen" && path === "/") ||
          (item.kind === "admin" && path === "/admin/payments") ||
          (item.kind === "earnings" && path === "/earnings") ||
          (item.kind === "chat" &&
            path === "/order/" + item.orderId + "/chat") ||
          ((item.kind === "order" ||
            item.kind === "issue" ||
            item.kind === "payment") &&
            path === "/orders/" + item.orderId + "/status")),
    );
    if (viewed.length) markRead(viewed);
  });
  async function refresh() {
    await Promise.all([
      orders.refetch(),
      support.refetch(),
      ...chats.map((chat) => chat.refetch()),
      ...(Platform.OS === "web" ? [] : [device.refetch()]),
      ...(receipts.isError ? [receipts.refetch()] : []),
    ]);
  }
  return {
    admin: profile?.role === "ADMIN",
    asOf,
    items,
    unread,
    loading,
    markRead,
    refresh,
    failed:
      orders.isError ||
      receipts.isError ||
      device.isError ||
      chats.some((chat) => chat.isError),
  };
}

export function InboxProvider({ children }: { children: ReactNode }) {
  const inbox = useInboxData();
  return (
    <InboxContext.Provider value={inbox}>{children}</InboxContext.Provider>
  );
}

export function useInbox() {
  const inbox = useContext(InboxContext);
  if (!inbox) throw new Error("InboxProvider is missing");
  return inbox;
}
