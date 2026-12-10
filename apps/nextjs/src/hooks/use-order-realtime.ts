import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";

import { supabaseClient } from "~/auth/client";
import { useTRPC } from "~/trpc/react";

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
  const [delivererLocation, setDelivererLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const locationRequestRef = useRef<string | null>(null);

  const trpc = useTRPC();
  const { mutateAsync: updateLocation } = useMutation(
    trpc.order.updateLocation.mutationOptions(),
  );

  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    if (!orderId) return;

    const channel = supabaseClient
      .channel(`order:${orderId}`, { config: { private: true } })
      .on("broadcast", { event: "location_update" }, (payload) => {
        const data = payload.payload as DelivererLocationPayload;
        setDelivererLocation({
          latitude: data.latitude,
          longitude: data.longitude,
        });
        optionsRef.current?.onLocationUpdate?.(data);
      })
      .on("broadcast", { event: "chat_update" }, () => {
        optionsRef.current?.onChatUpdate?.();
      })
      .on("broadcast", { event: "order_update" }, () => {
        optionsRef.current?.onOrderUpdate?.();
      });

    channel.subscribe((status) => {
      console.log(`Channel order:${orderId} status:`, status);
    });

    return () => {
      void supabaseClient.removeChannel(channel);
    };
  }, [orderId]);

  // The authorized API persists location and publishes the private hint.
  // Coalesce the watch callback and heartbeat while a request is in flight.
  const broadcastLocation = useCallback(
    async (location: DelivererLocationPayload) => {
      if (!orderId || locationRequestRef.current === orderId) return;
      locationRequestRef.current = orderId;
      setDelivererLocation(location);
      try {
        await updateLocation({ orderId, ...location });
      } catch (error) {
        console.warn("Could not update delivery location:", error);
      } finally {
        if (locationRequestRef.current === orderId)
          locationRequestRef.current = null;
      }
    },
    [orderId, updateLocation],
  );

  return { delivererLocation, broadcastLocation };
}
