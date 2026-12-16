import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAppTheme } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { showAppAlert } from "~/utils/dialog";
import { Text } from "./app/Typography";
import { AppButton, InlineNotice, SectionCard } from "./app/ui";
import { CanteenWatches } from "./CanteenWatches";

export function DeliveryAvailabilityCard() {
  const { colors } = useAppTheme();
  const client = useQueryClient();
  const profile = useQuery(trpc.auth.getMyProfile.queryOptions());
  const list = useQuery(trpc.canteen.listActive.queryOptions());
  const save = useMutation(
    trpc.auth.updateWatchedCanteens.mutationOptions({
      onSuccess: async ({ canteenIds }) => {
        const key = trpc.auth.getMyProfile.queryKey();
        await client.cancelQueries({ queryKey: key });
        client.setQueryData(key, (old) =>
          old ? { ...old, deliveryCanteenIds: canteenIds } : old,
        );
        await client.invalidateQueries({
          queryKey: trpc.order.availableQuests.queryKey(),
        });
      },
      onError: () =>
        showAppAlert(
          "Watch list not saved",
          "Check your connection and try again.",
        ),
    }),
  );
  const saved = profile.data?.deliveryCanteenIds ?? [];
  const canteens = list.data ?? [];
  const selected = canteens
    .filter((c) => !saved.length || saved.includes(c.id))
    .map((c) => c.id);
  function toggleCanteen(id: string) {
    const canteenIds = selected.includes(id)
      ? selected.filter((value) => value !== id)
      : [...selected, id];
    if (!canteenIds.length) {
      showAppAlert("Choose a canteen", "Select at least one pickup point.");
      return;
    }
    save.mutate({ canteenIds });
  }
  return (
    <SectionCard style={{ gap: 12, marginBottom: 16 }}>
      {list.isError || profile.isError ? (
        <>
          <InlineNotice icon="wifi-off" title="Couldn’t load your watch list" />
          <AppButton
            label="Retry"
            disabled={list.isFetching || profile.isFetching}
            onPress={() => {
              if (list.isError) void list.refetch();
              if (profile.isError) void profile.refetch();
            }}
          />
        </>
      ) : list.isPending || profile.isPending ? (
        <Text style={{ color: colors.muted }}>Loading canteens…</Text>
      ) : !canteens.length ? (
        <InlineNotice title="No active canteens" />
      ) : (
        <>
          <CanteenWatches
            canteens={canteens}
            selectedCanteenIds={selected}
            toggleCanteen={toggleCanteen}
            disabled={save.isPending || !profile.data}
          />
          <Text
            accessibilityLiveRegion="polite"
            style={{ fontSize: 13, lineHeight: 20, color: colors.muted }}
          >
            {save.isPending
              ? "Saving your choices…"
              : "Your choices also apply on your phone. Turn on Nearby requests in the Android app for alerts when it’s closed."}
          </Text>
        </>
      )}
    </SectionCard>
  );
}
