import { useCallback, useEffect, useRef, useState } from "react";

import { apiClient } from "../utils/api-client";
import { supabase } from "../utils/auth";

interface DelivererLocationPayload {
  latitude: number;
  longitude: number;
}

interface UseOrderRealtimeOptions {
  onLocationUpdate?: (payload: DelivererLocationPayload) => void;
  onChatUpdate?: () => void;
  onOrderUpdate?: () => void;
}

export function useOrderRealtime(
  orderId: string,
  options?: UseOrderRealtimeOptions,
) {
  const [lastFix, setLastFix] = useState<{
    orderId: string;
    receivedAt: number;
    latitude: number;
    longitude: number;
  } | null>(null);
  const locationRequestRef = useRef<string | null>(null);

  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    if (!orderId) return;

    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const subscribe = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        console.warn(
          `Could not authenticate realtime order:${orderId}:`,
          error,
        );
        return;
      }
      const accessToken = data.session?.access_token;
      if (!accessToken || cancelled) return;

      await supabase.realtime.setAuth(accessToken);
      // Cleanup can run while realtime authentication is awaiting.
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (cancelled) return;

      channel = supabase
        .channel(`order:${orderId}`, { config: { private: true } })
        .on("broadcast", { event: "location_update" }, (payload) => {
          const location = payload.payload as DelivererLocationPayload;
          if (cancelled) return;
          setLastFix({
            orderId,
            receivedAt: Date.now(),
            latitude: location.latitude,
            longitude: location.longitude,
          });
          optionsRef.current?.onLocationUpdate?.(location);
        })
        .on("broadcast", { event: "chat_update" }, () => {
          optionsRef.current?.onChatUpdate?.();
        })
        .on("broadcast", { event: "order_update" }, () => {
          optionsRef.current?.onOrderUpdate?.();
        });

      channel.subscribe();
    };

    void subscribe().catch(() =>
      console.warn("Realtime unavailable. Using order refresh."),
    );

    return () => {
      cancelled = true;
      const activeChannel = channel;
      if (activeChannel) void supabase.removeChannel(activeChannel);
    };
  }, [orderId]);

  // The authorized API persists location and publishes the private hint.
  // Coalesce location updates while a request is in flight.
  const broadcastLocation = useCallback(
    async (location: DelivererLocationPayload) => {
      if (!orderId || locationRequestRef.current === orderId) return;
      locationRequestRef.current = orderId;

      try {
        await apiClient.order.updateLocation.mutate({ orderId, ...location });
      } catch (error) {
        console.warn("Could not update delivery location:", error);
      } finally {
        if (locationRequestRef.current === orderId)
          locationRequestRef.current = null;
      }
    },
    [orderId],
  );

  return {
    delivererLocation: lastFix?.orderId === orderId ? lastFix : null,
    broadcastLocation,
  };
}
