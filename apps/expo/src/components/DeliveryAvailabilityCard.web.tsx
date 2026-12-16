import { useCanteenWatches } from "~/hooks/use-canteen-watches";
import { useAppTheme } from "~/providers/AppearanceProvider";
import { Text } from "./app/Typography";
import { AppButton, InlineNotice, SectionCard } from "./app/ui";
import { CanteenWatches } from "./CanteenWatches";

export function DeliveryAvailabilityCard() {
  const { colors } = useAppTheme();
  const { profile, list, canteens, selected, toggleCanteen, saving } =
    useCanteenWatches();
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
            disabled={!profile.data}
          />
          <Text
            accessibilityLiveRegion="polite"
            style={{ fontSize: 13, lineHeight: 20, color: colors.muted }}
          >
            {saving
              ? "Saving your choices…"
              : "Your choices also apply on your phone. Turn on Nearby requests in the Android app for alerts when it’s closed."}
          </Text>
        </>
      )}
    </SectionCard>
  );
}
