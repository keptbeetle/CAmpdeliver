import { useEffect, useSyncExternalStore } from "react";
import { AppState, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import { useAppTheme } from "~/providers/AppearanceProvider";
import { queryClient } from "~/utils/api";
import { networkState, observeNetwork } from "~/utils/network";
import { Text } from "./Typography";

export function ConnectionNotice() {
  const state = useSyncExternalStore(
    observeNetwork,
    networkState,
    networkState,
  );
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const offline = state === "unreachable";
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
  if (state === "ok") return null;
  return (
    <View
      style={{ backgroundColor: colors.panel, paddingBottom: insets.bottom }}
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
            ? "Can’t connect. Details may be out of date."
            : "Slow connection. Still waiting…"}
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
