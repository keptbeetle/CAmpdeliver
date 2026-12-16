import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

import type { LocationSubscription } from "~/platform/location.types";
import { useOrderRealtime } from "~/hooks/use-order-realtime";
import { locationService } from "~/platform/location";
import { useAuthSession } from "~/providers/AuthSessionProvider";
import { trpc } from "~/utils/api";

const TRACKED_STATUSES = [
  "ACCEPTED",
  "ITEM_AVAILABLE",
  "PURCHASED",
  "ON_THE_WAY",
  "NEAR_YOU",
] as const;

export function GlobalTracker() {
  const { session } = useAuthSession();
  const hasSession = Boolean(session);

  const { data: profile } = useQuery({
    ...trpc.auth.getMyProfile.queryOptions(),
    enabled: hasSession,
  });
  const { data: orders } = useQuery({
    ...trpc.order.myOrders.queryOptions(),
    enabled: hasSession && Boolean(profile?.id),
  });
  const { data: paymentConfig } = useQuery({
    ...trpc.payment.config.queryOptions(),
    enabled: hasSession,
  });

  const activeOrder =
    hasSession && paymentConfig?.databaseReady === true
      ? orders?.find(
          (order) =>
            order.delivererId === profile?.id &&
            TRACKED_STATUSES.some((status) => status === order.status),
        )
      : undefined;
  const orderId = activeOrder?.id;

  const { broadcastLocation } = useOrderRealtime(orderId ?? "");
  useEffect(() => {
    if (!orderId || !hasSession) return;

    let locationSubscription: LocationSubscription | null = null;

    const tracking = { cancelled: false };

    const startTracking = async () => {
      if (
        !(await locationService.hasForegroundPermission()) ||
        tracking.cancelled
      )
        return;

      locationSubscription = await locationService.watchPosition(
        { highAccuracy: true, timeInterval: 10_000, distanceInterval: 0 },
        (coordinates) => {
          void broadcastLocation(coordinates);
        },
      );

      // Cleanup can run while the native watch registration is awaiting.
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (tracking.cancelled) {
        locationSubscription.remove();
        return;
      }
    };

    void startTracking().catch((error) =>
      console.warn("GlobalTracker could not start:", error),
    );

    return () => {
      tracking.cancelled = true;
      locationSubscription?.remove();
    };
  }, [broadcastLocation, hasSession, orderId]);

  return null;
}
