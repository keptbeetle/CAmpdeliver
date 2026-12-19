import { View } from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery } from "@tanstack/react-query";

import {
  AccountScroll,
  useAccountStyles,
} from "~/components/app/AccountPanels";
import { HelpFrame } from "~/components/app/HelpFrame";
import { Skeleton, SkeletonBlock } from "~/components/app/skeleton";
import { Text } from "~/components/app/Typography";
import { AppButton, MotionView } from "~/components/app/ui";
import { trpc } from "~/utils/api";
import { supabase } from "~/utils/auth";
import { confirmAppAction } from "~/utils/dialog";

export default function Settings() {
  const { styles, colors } = useAccountStyles();
  const router = useRouter();
  const devices = useQuery({
    ...trpc.auth.sessions.queryOptions(),
    refetchOnMount: "always",
    retry: 1,
  });
  const allowance = useQuery(trpc.payment.config.queryOptions());
  const others = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.signOut({ scope: "others" });
      if (error) throw error;
    },
    onSuccess: async () => {
      await devices.refetch();
    },
  });
  const sessions = devices.data ?? [];
  return (
    <HelpFrame
      title="Settings & devices"
      subtitle="Account access and order limits"
    >
      <AccountScroll>
        <View style={styles.hero}>
          <Feather
            name="shopping-bag"
            size={28}
            color={colors.primary}
            aria-hidden
          />
          <View style={styles.flex}>
            <Text style={styles.label}>Food limit per order</Text>
            {allowance.data ? (
              <>
                <Text style={styles.title}>
                  ₹{allowance.data.foodLimitPaise / 100} · Delivery extra
                </Text>
                <Text style={styles.muted}>
                  {allowance.data.paid} completed and paid ·{" "}
                  {allowance.data.paid >= 15
                    ? "Highest limit"
                    : allowance.data.paid >= 3
                      ? "₹750 after 15"
                      : "₹600 after 3"}
                </Text>
              </>
            ) : allowance.isError ? (
              <AppButton
                label="Retry limit"
                tone="secondary"
                onPress={() => void allowance.refetch()}
              />
            ) : (
              <Skeleton label="Checking limit">
                <SkeletonBlock width="80%" height={22} />
              </Skeleton>
            )}
          </View>
        </View>
        <View style={styles.card}>
          <View style={styles.row}>
            <Feather
              name="shield"
              color={colors.primary}
              size={20}
              aria-hidden
            />
            <Text style={[styles.title, styles.flex]}>
              Signed-in devices{devices.data ? " · " + sessions.length : ""}
            </Text>
          </View>
          <Text style={styles.muted}>
            Each sign-in is a session. One device may appear more than once.
            Times show the latest session refresh.
          </Text>
          {devices.isPending ? (
            <Skeleton label="Checking sessions">
              <SkeletonBlock width="100%" height={72} />
            </Skeleton>
          ) : devices.isError ? (
            <Text style={styles.error} accessibilityRole="alert">
              Couldn’t check devices. Please refresh.
            </Text>
          ) : !sessions.length ? (
            <Text style={styles.muted}>No session details available.</Text>
          ) : (
            sessions.map((s, i) => (
              <MotionView key={s.started + i} style={styles.row}>
                <Feather
                  name={/Android|iOS/.test(s.label) ? "smartphone" : "monitor"}
                  color={colors.primary}
                  size={20}
                  aria-hidden
                />
                <View style={styles.flex}>
                  {s.current ? (
                    <Text style={styles.accent}>This session</Text>
                  ) : null}
                  <Text style={styles.label}>{s.label}</Text>
                  <Text style={styles.muted}>
                    {new Date(s.recent).toLocaleString()}
                  </Text>
                </View>
              </MotionView>
            ))
          )}
          <AppButton
            label="Refresh devices"
            icon="refresh-cw"
            tone="secondary"
            loading={devices.isFetching}
            onPress={() => void devices.refetch()}
          />
          {sessions.some((s) => !s.current) && (
            <AppButton
              label="Sign out other sessions"
              icon="log-out"
              loading={others.isPending}
              onPress={() =>
                confirmAppAction({
                  title: "Sign out other sessions?",
                  message:
                    "This session stays signed in. Other sessions may remain active until their current access expires.",
                  confirmLabel: "Sign out others",
                  destructive: true,
                  onConfirm: () => others.mutate(),
                })
              }
            />
          )}
          {others.isError ? (
            <Text style={styles.error} accessibilityRole="alert">
              Sign-out failed. Check your connection and retry.
            </Text>
          ) : others.isSuccess ? (
            <Text style={styles.accent} accessibilityLiveRegion="polite">
              Other sessions signed out. Existing access may take time to
              expire.
            </Text>
          ) : null}
        </View>
        <AppButton
          label="Campus rules"
          tone="secondary"
          icon="book-open"
          onPress={() => router.navigate("/rules" as never)}
        />
      </AccountScroll>
    </HelpFrame>
  );
}
