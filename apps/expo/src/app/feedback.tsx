import { useRef, useState } from "react";
import { Keyboard, View } from "react-native";
import { useRouter } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  AccountScroll,
  useAccountStyles,
} from "~/components/app/AccountPanels";
import { BaoThumbnail } from "~/components/app/DeliveryArt";
import { HelpFrame } from "~/components/app/HelpFrame";
import { Text, TextInput } from "~/components/app/Typography";
import { AppButton, MotionView } from "~/components/app/ui";
import { trpc } from "~/utils/api";

const limit = 1000;

export default function FeedbackScreen() {
  const { styles, colors } = useAccountStyles();
  const router = useRouter();
  const client = useQueryClient();
  const [message, setMessage] = useState("");
  const [focused, setFocused] = useState(false);
  const sending = useRef(false);
  const send = useMutation(
    trpc.support.send.mutationOptions({
      retry: false,
      networkMode: "always",
      onSuccess: () => {
        void client.invalidateQueries({ queryKey: trpc.support.pathKey() });
      },
    }),
  );
  function submit() {
    const text = message.trim();
    if (!text || sending.current || send.isSuccess) return;
    Keyboard.dismiss();
    // Retry the same request safely if the server saved it but the response was lost.
    const id =
      send.variables?.message === text
        ? send.variables.id
        : globalThis.expo.uuidv4();
    sending.current = true;
    send.mutate(
      { id, message: text, feedback: true },
      {
        onSettled: () => {
          sending.current = false;
        },
      },
    );
  }
  return (
    <HelpFrame title="Feedback" subtitle="CampDeliver team">
      <AccountScroll>
        <View style={styles.hero}>
          <BaoThumbnail pose="wave" size={62} />
          <View style={styles.flex}>
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={styles.title}
            >
              {send.isSuccess ? "Thanks for sharing!" : "How’s CampDeliver?"}
            </Text>
            <Text style={styles.copy}>
              {send.isSuccess
                ? "Your feedback reached the admin team. You can follow up in Student support."
                : "Tell us what works well or what would make ordering easier."}
            </Text>
          </View>
        </View>
        {send.isSuccess ? (
          <MotionView style={styles.card}>
            <Text style={styles.accent}>Feedback sent</Text>
            <Text selectable style={styles.copy}>
              {send.data.message}
            </Text>
            <AppButton
              label="View support chat"
              icon="message-circle"
              onPress={() =>
                router.replace({
                  pathname: "/support",
                  params: { tab: "chat" },
                })
              }
            />
            <AppButton
              label="Back to home"
              tone="quiet"
              onPress={() => router.replace("/")}
            />
          </MotionView>
        ) : (
          <View style={styles.card}>
            <Text style={styles.label}>Your feedback</Text>
            <TextInput
              accessibilityLabel="Your feedback"
              multiline
              textAlignVertical="top"
              style={[
                styles.field,
                { minHeight: 154, maxHeight: 260 },
                focused && styles.focused,
              ]}
              placeholder="One thing I’d like to see…"
              placeholderTextColor={colors.muted}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              maxLength={limit}
              value={message}
              onChangeText={setMessage}
              editable={!send.isPending}
            />
            <Text style={[styles.muted, { textAlign: "right" }]}>
              {message.length} / {limit}
            </Text>
            <Text style={styles.muted}>
              Admins see your name and message. Replies appear in Student
              support under Chat. Please leave out passwords and OTPs.
            </Text>
            {send.isError && (
              <Text accessibilityRole="alert" style={styles.error}>
                We couldn’t confirm delivery. Check your connection and try
                again.
              </Text>
            )}
            <AppButton
              icon="send"
              label={send.isError ? "Try again" : "Send feedback"}
              disabled={!message.trim()}
              loading={send.isPending}
              onPress={submit}
            />
            <AppButton
              icon="flag"
              label="Report an order issue"
              tone="quiet"
              disabled={send.isPending}
              onPress={() =>
                router.push({ pathname: "/support", params: { tab: "report" } })
              }
            />
          </View>
        )}
      </AccountScroll>
    </HelpFrame>
  );
}
