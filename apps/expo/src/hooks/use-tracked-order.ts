import { usePathname } from "expo-router";
import { useQuery } from "@tanstack/react-query";

import { trpc } from "~/utils/api";

export function useTrackedOrder(id: string, screen: "status" | "tracker") {
  const isCurrentScreen = usePathname().endsWith("/" + screen);
  const onMap = screen === "tracker";
  const interval = onMap ? 10_000 : 3_000;
  const query = useQuery({
    ...trpc.order.myOrders.queryOptions(),
    refetchOnMount: "always",
    refetchInterval: isCurrentScreen ? interval : false,
    ...(onMap && { refetchOnWindowFocus: "always" as const, retry: 1 }),
    select: (orders) => orders.find((order) => order.id === id),
  });

  // A successful checkout or acceptance can navigate before the shared list
  // refreshes. Only the first response after opening can confirm absence.
  // Later background polls should leave the current screen in place.
  return {
    isCurrentScreen,
    order: query.data,
    waitingForOrder:
      !query.data && (query.isPending || !query.isFetchedAfterMount),
    isFetching: query.isFetching,
    isError: query.isError,
    refetch: query.refetch,
    dataUpdatedAt: query.dataUpdatedAt,
  };
}
