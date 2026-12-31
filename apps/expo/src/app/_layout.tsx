import { useCallback, useState } from "react";
import { View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { Stack } from "expo-router/stack";
import { QueryClientProvider } from "@tanstack/react-query";

import { AppDialogHost } from "~/components/app/AppDialogHost";
import { BaoLaunch } from "~/components/app/BaoLaunch";
import { BaoPalette } from "~/components/app/BaoPalette";
import { ConnectionNotice } from "~/components/app/ConnectionNotice";
import { layout } from "~/components/app/theme";
import { fonts } from "~/components/app/Typography";
import { EmptyState, LoadingState } from "~/components/app/ui";
import { CartProvider } from "~/components/cart/CartContext";
import { GlobalTracker } from "~/components/GlobalTracker";
import { PushNotificationManager } from "~/components/PushNotificationManager";
import {
  AppearanceProvider,
  useAppTheme,
} from "~/providers/AppearanceProvider";
import {
  AuthSessionProvider,
  useAuthSession,
} from "~/providers/AuthSessionProvider";
import { InboxProvider } from "~/providers/InboxProvider";
import { queryClient } from "~/utils/api";

import "../styles.css";

function RootNavigator() {
  const { colors } = useAppTheme();
  const { isLoading, isInitialized, session, restoreFailed, retryRestore } =
    useAuthSession();
  const reduceMotion = useReducedMotion();
  const taskAnimation = reduceMotion ? "fade" : "slide_from_bottom";
  // Preserve a cold-start deep link until the saved identity and its cache are
  // ready. Later account transitions keep AuthScreen mounted for signup/OTP.
  if (restoreFailed && !session)
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          backgroundColor: colors.bg,
          paddingHorizontal: layout.gutter,
        }}
      >
        <EmptyState
          icon="wifi-off"
          title="Waiting to reconnect"
          copy="We couldn’t restore your saved session. We’ll keep trying while the app is open."
          actionLabel="Retry now"
          onAction={retryRestore}
        />
      </View>
    );
  if (!isInitialized)
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          backgroundColor: colors.bg,
          paddingHorizontal: layout.gutter,
        }}
      >
        <LoadingState
          title="Restoring your session"
          copy="Getting your campus account ready."
        />
      </View>
    );
  return (
    <InboxProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: reduceMotion ? "fade" : "default",
          animationMatchesGesture: true,
          gestureEnabled: true,
        }}
      >
        <Stack.Screen name="auth" options={{ animation: "fade" }} />
        <Stack.Protected guard={Boolean(session) && !isLoading}>
          <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
          <Stack.Screen name="canteen/[id]" />
          <Stack.Screen
            name="checkout"
            options={{ animation: taskAnimation }}
          />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="help" options={{ animation: taskAnimation }} />
          <Stack.Screen name="profile" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="rules" />
          <Stack.Screen name="privacy" />
          <Stack.Screen name="feedback" />
          <Stack.Screen name="support" />
          <Stack.Screen name="admin/support" />
          <Stack.Screen
            name="orders/[id]/status"
            options={{ animation: "fade" }}
          />
          <Stack.Screen name="order/[id]/tracker" />
          <Stack.Screen name="order/[id]/chat" />
          <Stack.Screen name="admin/canteens" />
          <Stack.Screen name="admin/landmarks" />
          <Stack.Screen name="admin/payments" />
        </Stack.Protected>
      </Stack>
      {session && !isLoading && (
        <>
          <ConnectionNotice />
          <GlobalTracker />
          <PushNotificationManager />
        </>
      )}
    </InboxProvider>
  );
}

export default function RootLayout() {
  const [fontsReady, fontError] = useFonts(fonts);
  return (
    <AppearanceProvider>
      <AppContent fontsReady={fontsReady || Boolean(fontError)} />
    </AppearanceProvider>
  );
}
function AppContent({ fontsReady }: { fontsReady: boolean }) {
  const { colors } = useAppTheme();
  const [launched, setLaunched] = useState(false);
  const finish = useCallback(() => setLaunched(true), []);
  if (!fontsReady)
    return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <QueryClientProvider client={queryClient}>
      <AuthSessionProvider>
        <CartProvider>
          <SafeAreaProvider>
            <BaoPalette />
            {launched ? <RootNavigator /> : <BaoLaunch finish={finish} />}
            <AppDialogHost />
          </SafeAreaProvider>
        </CartProvider>
      </AuthSessionProvider>
    </QueryClientProvider>
  );
}
