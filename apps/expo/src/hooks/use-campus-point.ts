import { useCallback, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { useQuery } from "@tanstack/react-query";

import { landmarkLabel } from "@acme/api/delivery-eligibility";

import type { AppCoordinates } from "~/platform/location.types";
import { locationService } from "~/platform/location";
import { trpc } from "~/utils/api";
import { checkCampusLocation } from "~/utils/campus-location";

type Fix = Awaited<ReturnType<typeof checkCampusLocation>>;
export function useCampusPoint(
  enabled: boolean,
  requestPermission: boolean,
  manual = false,
) {
  const [fix, setFix] = useState<Fix | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Android pauses the activity for its permission dialog. Resuming must
  // check the decision, never prompt again until the user taps Retry.
  const promptedAttempt = useRef<number | null>(null);
  const places = useQuery({
    ...trpc.landmark.list.queryOptions(),
    enabled,
    staleTime: 60_000,
  });
  useFocusEffect(
    useCallback(() => {
      if (!enabled || manual) return;
      let pending: AbortController | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let disposed = false;
      function stop() {
        clearTimeout(timer);
        pending?.abort();
        pending = undefined;
      }
      async function locate() {
        if (disposed || pending || AppState.currentState !== "active") return;
        const job = new AbortController();
        pending = job;
        const canPrompt =
          (requestPermission || attempt > 0) &&
          promptedAttempt.current !== attempt;
        const service = {
          ...locationService,
          requestForegroundPermission: () => {
            if (!canPrompt) return locationService.hasForegroundPermission();
            promptedAttempt.current = attempt;
            return locationService.requestForegroundPermission();
          },
        };
        const result = await checkCampusLocation(service, job.signal);
        if (job.signal.aborted) return;
        pending = undefined;
        setFix(result);
        if (result.status !== "denied")
          timer = setTimeout(() => void locate(), 15_000);
      }
      void locate();
      const listener = AppState.addEventListener("change", (state) => {
        if (state === "active") {
          clearTimeout(timer);
          void locate();
        } else stop();
      });
      return () => {
        disposed = true;
        listener.remove();
        stop();
      };
    }, [enabled, requestPermission, attempt, manual]),
  );
  const labelFor = (point: AppCoordinates) =>
    landmarkLabel(point, places.data ?? []) ?? "IIITDMJ campus";
  function retry() {
    setFix(null);
    setAttempt((value) => value + 1);
    if (places.isError) void places.refetch();
  }
  return { fix, labelFor, retry, places: places.data ?? [] };
}
