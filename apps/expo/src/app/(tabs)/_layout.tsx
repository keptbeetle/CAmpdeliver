import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Redirect, Tabs, usePathname } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import { FirstGuide } from "~/components/app/BaoGuide";
import { ProfileRecovery } from "~/components/app/ProfileRecovery";
import { radius } from "~/components/app/theme";
import { LoadingState } from "~/components/app/ui";
import { DeliveryPresenceManager } from "~/components/DeliveryPresenceManager";
import { PermissionOnboardingManager } from "~/components/PermissionOnboardingManager";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { useAuthSession } from "~/providers/AuthSessionProvider";
import { trpc } from "~/utils/api";
import { profileGate } from "~/utils/recovery";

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
  const gate = profileGate(profileState);

  if (loading || (session && gate === "loading")) {
    return (
      <View style={styles.loading}>
        <LoadingState
          title="Restoring your session"
          copy="Getting your campus orders and account ready."
        />
      </View>
    );
  }

  if (session && (gate === "retry" || gate === "expired")) {
    return (
      <View style={styles.loading}>
        <ProfileRecovery
          expired={gate === "expired"}
          retry={() => void profileState.refetch({ cancelRefetch: false })}
        />
      </View>
    );
  }
  if (!session || gate === "setup") {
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
          animation: "none",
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

  return (
    <View style={styles.icon} aria-hidden>
      {focused && <View style={styles.iconSelected} />}
      <Feather name={name} size={20} color={focused ? colors.night : color} />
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
