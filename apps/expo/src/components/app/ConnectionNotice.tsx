import { useEffect, useSyncExternalStore } from "react";
import { AppState, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePathname } from "expo-router";
import { Feather } from "@expo/vector-icons";

import { useAppTheme } from "~/providers/AppearanceProvider";
import { queryClient } from "~/utils/api";
import { networkState, observeNetwork } from "~/utils/network";
import { Text } from "./Typography";

// Keep recovery mounted even when the checkout screen owns the notice.
export function ConnectionNotice() {
  const path = usePathname();
  const offline =
    useSyncExternalStore(observeNetwork, networkState, networkState) ===
    "unreachable";
  useEffect(() => {
    if (!offline) return;
    const timer = setInterval(() => {
      if (AppState.currentState !== "active") return;
      void queryClient.refetchQueries(
        { type: "active", stale: true },
        { cancelRefetch: false },
      );
    }, 15000);
    return () => clearInterval(timer);
  }, [offline]);

  useEffect(() => {
    let wasOffline = networkState() === "unreachable";
    let lastRefresh = 0;
    const refresh = () => {
      // Mixed successes and failures in different batches must not create
      // a refetch loop during a partial outage.
      if (AppState.currentState !== "active" || Date.now() - lastRefresh < 5000)
        return;
      lastRefresh = Date.now();
      void queryClient.refetchQueries(
        {
          type: "active",
          predicate: (query) => query.state.status === "error",
        },
        { cancelRefetch: false },
      );
    };
    const unsubscribe = observeNetwork(() => {
      if (networkState() === "unreachable") {
        wasOffline = true;
      } else if (wasOffline) {
        wasOffline = false;
        refresh();
      }
    });
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      unsubscribe();
      listener.remove();
    };
  }, []);
  return path === "/checkout" ? null : <ConnectionBanner />;
}

export function ConnectionBanner({ inline = false }: { inline?: boolean }) {
  const state = useSyncExternalStore(
    observeNetwork,
    networkState,
    networkState,
  );
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const offline = state === "unreachable";
  if (state === "ok") return null;
  return (
    <View
      style={{
        backgroundColor: colors.panel,
        paddingBottom: inline ? 0 : insets.bottom,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLiveRegion="polite"
        onPress={() =>
          void queryClient.refetchQueries(
            { type: "active" },
            { cancelRefetch: false },
          )
        }
        style={{
          flexDirection: "row",
          gap: 8,
          alignItems: "center",
          minHeight: 48,
          paddingHorizontal: 16,
          paddingVertical: 8,
        }}
      >
        <Feather
          name={offline ? "wifi-off" : "clock"}
          color={colors.warning}
          size={16}
        />
        <Text
          style={{
            flex: 1,
            color: colors.text,
            fontSize: 12,
            fontWeight: "700",
          }}
        >
          {offline
            ? "Offline. Showing last known details."
            : "Slow connection. Still working…"}
        </Text>
        <Text
          style={{ color: colors.primary, fontSize: 13, fontWeight: "800" }}
        >
          Refresh
        </Text>
      </Pressable>
    </View>
  );
}
