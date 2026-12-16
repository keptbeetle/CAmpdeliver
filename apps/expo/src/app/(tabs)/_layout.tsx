import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Redirect, Tabs, usePathname } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import { FirstGuide } from "~/components/app/BaoGuide";
import { radius } from "~/components/app/theme";
import { LoadingState } from "~/components/app/ui";
import { DeliveryPresenceManager } from "~/components/DeliveryPresenceManager";
import { PermissionOnboardingManager } from "~/components/PermissionOnboardingManager";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { useAuthSession } from "~/providers/AuthSessionProvider";
import { trpc } from "~/utils/api";

export default function TabsLayout() {
  const { styles, colors } = useStyles();

  const { isLoading: loading, session } = useAuthSession();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const profileState = useQuery({
    ...trpc.auth.hasProfile.queryOptions(),
    enabled: Boolean(session),
    retry: false,
  });

  if (loading || (session && profileState.isPending)) {
    return (
      <View style={styles.loading}>
        <LoadingState
          title="Restoring your session"
          copy="Getting your campus orders and account ready."
        />
      </View>
    );
  }

  if (
    !session ||
    profileState.isError ||
    profileState.data?.hasProfile === false
  ) {
    return <Redirect href="/auth" />;
  }

  return (
    <>
      {path === "/" && (
        <FirstGuide
          key={session.user.id}
          userId={session.user.id}
          tour="welcome"
        >
          <PermissionOnboardingManager />
        </FirstGuide>
      )}
      <DeliveryPresenceManager />
      <Tabs
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: colors.bg },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          tabBarHideOnKeyboard: true,
          tabBarLabelStyle: styles.label,
          tabBarIconStyle: styles.icon,
          tabBarStyle: [
            styles.tabBar,
            {
              height: 70 + insets.bottom,
              paddingBottom: Math.max(6, insets.bottom),
            },
          ],
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Home",
            tabBarIcon: (props) => <TabIcon name="home" {...props} />,
          }}
        />
        <Tabs.Screen
          name="quests"
          options={{
            title: "Quests",
            tabBarIcon: (props) => <TabIcon name="navigation" {...props} />,
          }}
        />
        <Tabs.Screen
          name="history_tab"
          options={{
            title: "Orders",
            tabBarIcon: (props) => <TabIcon name="package" {...props} />,
          }}
        />
        <Tabs.Screen
          name="earnings"
          options={{
            title: "Earnings",
            tabBarIcon: (props) => <TabIcon name="trending-up" {...props} />,
          }}
        />
      </Tabs>
    </>
  );
}

function TabIcon({
  name,
  color,
  focused,
}: {
  name: keyof typeof Feather.glyphMap;
  color: string;
  focused: boolean;
}) {
  const { styles, colors } = useStyles();

  const reduced = useReducedMotion();
  const selection = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    const next = focused ? 1 : 0;
    selection.set(
      reduced
        ? next
        : withTiming(next, {
            duration: focused ? 245 : 140,
            easing: Easing.out(Easing.cubic),
          }),
    );
  }, [focused, reduced, selection]);
  const indicator = useAnimatedStyle(() => ({
    opacity: selection.get(),
    transform: [{ scaleX: 0.55 + selection.get() * 0.45 }],
  }));
  const lift = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.sin(selection.get() * Math.PI) * 3 }],
  }));
  return (
    <View style={styles.icon} aria-hidden>
      <Animated.View style={[styles.iconSelected, indicator]} />
      <Animated.View style={lift}>
        <Feather name={name} size={20} color={focused ? colors.night : color} />
      </Animated.View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    icon: {
      alignItems: "center",
      height: 30,
      justifyContent: "center",
      width: 54,
    },
    iconSelected: {
      position: "absolute",
      borderRadius: radius.circle,
      width: 52,
      height: 30,
      backgroundColor: colors.highlight,
    },

    label: {
      flexShrink: 0,
      fontSize: 12,
      fontFamily: "JakartaBold",
      lineHeight: 16,
      marginTop: 1,
    },
    loading: {
      backgroundColor: colors.bg,
      flex: 1,
      justifyContent: "center",
      padding: 22,
    },
    tabBar: {
      backgroundColor: colors.panel,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      borderTopColor: colors.border,
      borderTopWidth: 1,
      elevation: 6,
      paddingTop: 6,
      shadowColor: colors.shadow,
      shadowOffset: { height: -5, width: 0 },
      shadowOpacity: 0.03,
      shadowRadius: 14,
    },
  }),
);
