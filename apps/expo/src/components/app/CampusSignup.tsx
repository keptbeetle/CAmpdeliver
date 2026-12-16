import { useCallback, useRef, useState } from "react";
import {
  BackHandler,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Feather } from "@expo/vector-icons";

import type { LocationIssue } from "~/utils/campus-location";
import { locationService } from "~/platform/location";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { checkCampusLocation } from "~/utils/campus-location";
import { showAppAlert } from "~/utils/dialog";
import campusScene from "../../../assets/bao/campus.webp";
import { DeliveryArt } from "./DeliveryArt";
import { MotionPressable } from "./MotionPressable";
import { Skeleton, SkeletonBlock } from "./skeleton";
import { layout, radius } from "./theme";
import { Text } from "./Typography";
import { AppButton, MotionView } from "./ui";

type Phase = "intro" | "checking" | LocationIssue;

const messages = {
  intro: {
    title: "Are you on campus?",
    copy: "We deliver within IIITDMJ. Check your location once to see if you’re in the delivery area, or sign up from anywhere.",
    pose: "near",
  },
  checking: {
    title: "Finding your location…",
    copy: "Bao is checking whether you’re in the campus delivery area.",
    pose: "search",
  },
  outside: {
    title: "Campus delivery only",
    copy: "You’re outside the IIITDMJ delivery area. You can still create your account and browse menus. Order when you’re back on campus.",
    pose: "wave",
  },
  denied: {
    title: "Location access is off",
    copy: "You can still sign up. To check now, allow location access in settings, then try again.",
    pose: "accept",
  },
  unavailable: {
    title: "We couldn’t find you",
    copy: "Check that location services are on and try again in an open area. You can also sign up without sharing your location.",
    pose: "search",
  },
  uncertain: {
    title: "We need a clearer signal",
    copy: "We couldn’t tell which side of the campus boundary you’re on. Turn on precise location and retry, or sign up now.",
    pose: "search",
  },
} as const;

export function CampusSignup({
  onContinue,
  onBack,
}: {
  onContinue: () => void;
  onBack: () => void;
}) {
  const { styles, colors } = useStyles();
  const { width } = useWindowDimensions();
  const [phase, setPhase] = useState<Phase>("intro");
  const pending = useRef<AbortController | null>(null);
  const checking = phase === "checking";
  const intro = phase === "intro";
  const { title, copy, pose } = messages[phase];

  const stop = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
  }, []);
  useFocusEffect(
    useCallback(() => {
      setPhase((current) => (current === "checking" ? "intro" : current));
      const back = BackHandler.addEventListener("hardwareBackPress", () => {
        stop();
        onBack();
        return true;
      });
      return () => {
        stop();
        back.remove();
      };
    }, [onBack, stop]),
  );

  async function check() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setPhase("checking");
    const result = await checkCampusLocation(
      locationService,
      controller.signal,
    );
    if (controller.signal.aborted) return;
    pending.current = null;
    if (result.status === "inside") onContinue();
    else setPhase(result.status);
  }

  function proceed() {
    stop();
    onContinue();
  }

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.frame}>
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel="Back to sign in"
            onPress={() => {
              stop();
              onBack();
            }}
            style={styles.back}
            contentStyle={styles.backContent}
          >
            <Feather
              name="arrow-left"
              size={19}
              color={colors.primary}
              aria-hidden
            />
            <Text style={styles.backText}>Sign in</Text>
          </MotionPressable>
          <MotionView style={styles.card}>
            <View style={styles.sky}>
              <View style={styles.badge}>
                <Feather
                  name="map-pin"
                  size={15}
                  color={colors.night}
                  aria-hidden
                />
                <Text style={styles.badgeText}>IIITDMJ campus</Text>
              </View>
              <DeliveryArt
                key={phase}
                pose={pose}
                scene={campusScene}
                width={Math.min(220, width * 0.52)}
              />
            </View>
            <View style={styles.body}>
              <View accessibilityLiveRegion="polite">
                <MotionView key={phase} style={styles.message}>
                  <Text accessibilityRole="header" style={styles.title}>
                    {title}
                  </Text>
                  <Text style={styles.copy}>{copy}</Text>
                </MotionView>
              </View>
              {checking && (
                <Skeleton label="Checking campus location">
                  <SkeletonBlock height={6} />
                </Skeleton>
              )}
              <View style={styles.actions}>
                {intro || checking ? (
                  <>
                    <AppButton
                      label={
                        checking ? "Checking location" : "Check my location"
                      }
                      icon="crosshair"
                      loading={checking}
                      onPress={() => void check()}
                    />
                    <AppButton
                      label="Continue without location"
                      tone="quiet"
                      onPress={proceed}
                    />
                  </>
                ) : (
                  <>
                    <AppButton
                      label="Create account anyway"
                      icon="arrow-right"
                      onPress={proceed}
                    />
                    <AppButton
                      label="Check again"
                      tone="secondary"
                      icon="refresh-cw"
                      onPress={() => void check()}
                    />
                    {phase === "denied" && Platform.OS !== "web" && (
                      <AppButton
                        label="Open settings"
                        tone="quiet"
                        icon="settings"
                        onPress={() =>
                          void Linking.openSettings().catch(() =>
                            showAppAlert(
                              "Open app settings",
                              "Allow location for CampDeliver in your phone’s settings.",
                            ),
                          )
                        }
                      />
                    )}
                  </>
                )}
              </View>
            </View>
          </MotionView>
          <View style={styles.privacy}>
            <Feather name="shield" size={15} color={colors.muted} aria-hidden />
            <Text style={styles.note}>
              This check stays on your device. We’ll check your drop-off again
              at checkout.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ colors, palette }) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    content: {
      flexGrow: 1,
      justifyContent: "center",
      paddingHorizontal: layout.gutter,
      paddingVertical: 16,
    },
    frame: { alignSelf: "center", width: "100%", maxWidth: 460, gap: 12 },
    back: { alignSelf: "flex-start" },
    backContent: {
      minHeight: 48,
      flexDirection: "row",
      gap: 8,
      alignItems: "center",
      paddingHorizontal: 8,
    },
    backText: { color: colors.primary, fontSize: 14, fontWeight: "800" },
    card: {
      backgroundColor: colors.panel,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.xl,
      overflow: "hidden",
    },
    sky: { backgroundColor: palette.sky, paddingTop: 20, gap: 8 },
    badge: {
      backgroundColor: colors.highlight,
      borderRadius: radius.circle,
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "center",
      paddingHorizontal: 13,
      paddingVertical: 7,
      gap: 6,
    },
    badgeText: { fontSize: 12, fontWeight: "800", color: colors.night },
    body: { padding: 20, gap: 20 },
    message: { gap: 9 },
    title: {
      color: colors.text,
      textAlign: "center",
      fontSize: 23,
      fontWeight: "800",
      letterSpacing: -0.5,
    },
    copy: {
      color: colors.muted,
      textAlign: "center",
      fontSize: 14,
      lineHeight: 21,
    },
    actions: { gap: 10 },
    privacy: {
      flexDirection: "row",
      gap: 8,
      alignItems: "flex-start",
      paddingHorizontal: 12,
      paddingTop: 4,
    },
    note: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 18 },
  }),
);
