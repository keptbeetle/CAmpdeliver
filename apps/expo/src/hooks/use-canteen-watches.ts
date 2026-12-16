import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { trpc } from "~/utils/api";
import { toggleWatched, watchedIds } from "~/utils/canteen-watch";
import { showAppAlert } from "~/utils/dialog";

interface Draft {
  userId: string;
  ids: string[];
}

// Watching a canteen filters foreground quests even without location alerts.
// Only the separate alerts switch should change the device's consent or services.
export function useCanteenWatches() {
  const client = useQueryClient();
  const profile = useQuery(trpc.auth.getMyProfile.queryOptions());
  const list = useQuery(trpc.canteen.listActive.queryOptions());
  const key = trpc.auth.getMyProfile.queryKey();
  const save = useMutation({
    ...trpc.auth.updateWatchedCanteens.mutationOptions(),
    scope: { id: "canteen-watch-" + profile.data?.id },
  });
  const pending = useRef<Draft | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const userId = profile.data?.id;
  const saving = Boolean(draft && draft.userId === userId);
  const canteens = list.data ?? [];
  const selected = watchedIds(
    canteens,
    (saving && draft ? draft.ids : profile.data?.deliveryCanteenIds) ?? [],
  );

  // Send full snapshots in order. While one is in flight, combine subsequent
  // taps into the newest snapshot instead of disabling the other checkboxes.
  async function flush(first: Draft) {
    let current = first;
    const ownsProfile = () => client.getQueryData(key)?.id === first.userId;
    try {
      while (ownsProfile()) {
        const { canteenIds } = await save.mutateAsync({
          canteenIds: current.ids,
        });
        if (!ownsProfile()) return;
        await client.cancelQueries({ queryKey: key });
        client.setQueryData(key, (old) =>
          old?.id === first.userId
            ? { ...old, deliveryCanteenIds: canteenIds }
            : old,
        );
        if (
          !pending.current ||
          pending.current === current ||
          pending.current.userId !== first.userId
        )
          break;
        current = pending.current;
      }
    } catch {
      if (ownsProfile()) {
        void client.invalidateQueries({ queryKey: key });
        showAppAlert(
          "Couldn’t confirm your watch list",
          "Check your connection and try again. Your last confirmed choices are shown.",
        );
      }
    } finally {
      if (pending.current?.userId === first.userId) {
        pending.current = null;
        setDraft(null);
      }
      if (ownsProfile())
        void client.invalidateQueries({
          queryKey: trpc.order.availableQuests.queryKey(),
        });
    }
  }

  function toggleCanteen(id: string) {
    if (!userId || !canteens.some((c) => c.id === id)) return;
    const previous =
      pending.current?.userId === userId ? pending.current : null;
    const ids = toggleWatched(previous?.ids ?? selected, id);
    if (!ids.length) {
      showAppAlert(
        "Choose at least one canteen",
        "Select another canteen before removing your last pickup point.",
      );
      return;
    }
    const next = { userId, ids };
    pending.current = next;
    setDraft(next);
    if (!previous) void flush(next);
  }
  return { profile, list, canteens, selected, toggleCanteen, saving };
}
