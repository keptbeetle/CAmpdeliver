import { useRef, useState } from "react";
import { Keyboard, StyleSheet, useWindowDimensions, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { ReportDraft } from "~/components/app/OrderReport";
import {
  AccountScroll,
  Disclosure,
  useAccountStyles,
} from "~/components/app/AccountPanels";
import { BaoThumbnail } from "~/components/app/DeliveryArt";
import { HelpFrame } from "~/components/app/HelpFrame";
import { MotionPressable } from "~/components/app/MotionPressable";
import { OrderReport } from "~/components/app/OrderReport";
import { ReportHistory } from "~/components/app/ReportHistory";
import { SupportConversation } from "~/components/app/SupportConversation";
import { layout, radius } from "~/components/app/theme";
import { Text } from "~/components/app/Typography";
import { AppButton } from "~/components/app/ui";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { askBao, questions } from "~/utils/bao-help";

const tabs = [
  ["faq", "FAQs", "help-circle"],
  ["report", "Report", "flag"],
  ["submitted", "Submitted", "inbox"],
  ["chat", "Chat", "message-circle"],
] as const;
type Tab = (typeof tabs)[number][0];
export default function StudentSupport() {
  const params = useLocalSearchParams<{
    report?: string;
    tab?: string;
    from?: string;
  }>();
  const tab =
    tabs.find(([key]) => key === params.tab)?.[0] ??
    (params.report === "1" ? "report" : "chat");
  const { styles, colors } = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const split = width / fontScale < 350;
  const router = useRouter();
  const client = useQueryClient();
  const [draft, setDraft] = useState<ReportDraft>({ message: "" });
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const send = useMutation(
    trpc.support.send.mutationOptions({
      retry: false,
      networkMode: "always",
      onSuccess: () => {
        void client.invalidateQueries({ queryKey: trpc.support.pathKey() });
      },
    }),
  );
  function select(next: Tab) {
    if (send.isPending) return;
    Keyboard.dismiss();
    if (send.isSuccess) send.reset();
    router.setParams({ tab: next, report: "", from: "" });
  }
  function submit() {
    if (!draft.order || !draft.message.trim() || lock.current) return;
    lock.current = true;
    const id = draft.id ?? globalThis.expo.uuidv4();
    setDraft({ ...draft, id });
    send.mutate(
      {
        id,
        orderId: draft.order.id,
        message: draft.message.trim(),
        report: true,
      },
      {
        onSuccess: () => {
          setDraft({ message: "" });
          Keyboard.dismiss();
          router.setParams({ tab: "submitted", report: "", from: "" });
        },
        onSettled: () => {
          lock.current = false;
        },
      },
    );
  }
  return (
    <HelpFrame
      title="Student support"
      subtitle={
        tab === "chat"
          ? "Private conversation · Admin team"
          : "CampDeliver help centre"
      }
    >
      <View accessibilityRole="tablist" style={styles.bar}>
        {tabs.map(([key, label, icon]) => {
          const selected = tab === key;
          return (
            <MotionPressable
              key={key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              aria-selected={selected}
              accessibilityState={{ selected, disabled: send.isPending }}
              disabled={send.isPending}
              onPress={() => select(key)}
              style={split ? styles.half : styles.quarter}
              contentStyle={[styles.item, selected && styles.active]}
            >
              <Feather
                name={icon}
                color={selected ? colors.white : colors.muted}
                size={17}
                aria-hidden
              />
              <Text style={[styles.tab, selected && styles.selected]}>
                {label}
              </Text>
            </MotionPressable>
          );
        })}
      </View>
      <View style={styles.body}>
        {tab === "faq" ? (
          <FAQs handoff={params.from === "bao"} select={select} />
        ) : tab === "report" ? (
          <OrderReport
            draft={draft}
            change={(value) => {
              setDraft(value);
              if (send.isError) send.reset();
            }}
            pending={send.isPending}
            send={submit}
            failed={
              send.isError
                ? send.error.data?.code === "NOT_FOUND"
                  ? "This order is unavailable. Choose another order or contact the team in Chat."
                  : "Submission could not be confirmed. Retry without changing your report to avoid sending it twice."
                : ""
            }
            chat={() => select("chat")}
          />
        ) : tab === "submitted" ? (
          <ReportHistory
            submitted={send.isSuccess}
            onChat={() => select("chat")}
            onBack={() => select("report")}
          />
        ) : (
          <SupportConversation draft={message} onDraft={setMessage} />
        )}
      </View>
    </HelpFrame>
  );
}

function FAQs({
  handoff,
  select,
}: {
  handoff: boolean;
  select: (next: Tab) => void;
}) {
  const { styles } = useAccountStyles();
  const [open, setOpen] = useState("");
  const router = useRouter();
  return (
    <AccountScroll>
      <View style={styles.hero}>
        <BaoThumbnail pose="wave" size={58} />
        <View style={styles.flex}>
          <Text style={styles.title}>
            {handoff ? "Let’s find another way" : "How can we help?"}
          </Text>
          <Text style={styles.muted}>
            {handoff
              ? "Bao couldn’t answer your question. You can ask the admin team directly. Your question has not been shared."
              : "Browse common questions or ask the admin team for help."}
          </Text>
        </View>
      </View>
      {handoff && (
        <AppButton
          label="Chat with admin"
          icon="message-circle"
          onPress={() => select("chat")}
        />
      )}
      {questions.map((question) => {
        const answer = askBao(question);
        return (
          <Disclosure
            key={question}
            title={question}
            open={open === question}
            toggle={() => setOpen(open === question ? "" : question)}
          >
            <Text style={styles.copy}>{answer.text}</Text>
            {answer.links?.map((link) => (
              <AppButton
                compact
                tone="secondary"
                key={link.path}
                label={link.label}
                onPress={() =>
                  link.path === "/support"
                    ? select("chat")
                    : router.push(link.path as never)
                }
              />
            ))}
          </Disclosure>
        );
      })}
      <AppButton
        label="Report a problem"
        icon="flag"
        tone="secondary"
        onPress={() => select("report")}
      />
      {!handoff && (
        <AppButton
          label="Chat with admin"
          icon="message-circle"
          onPress={() => select("chat")}
        />
      )}
    </AccountScroll>
  );
}
const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    body: { flex: 1, minHeight: 0 },
    bar: {
      flexShrink: 0,
      width: "100%",
      maxWidth: layout.detail,
      alignSelf: "center",
      paddingHorizontal: 12,
      paddingBottom: 8,
      gap: 8,
      flexDirection: "row",
      flexWrap: "wrap",
    },
    quarter: { flex: 1, minWidth: 0 },
    half: { flexBasis: "46%", flexGrow: 1 },
    item: {
      backgroundColor: colors.panel,
      borderRadius: radius.lg,
      minHeight: 58,
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      paddingVertical: 8,
    },
    active: { backgroundColor: colors.action },
    tab: {
      fontSize: 12,
      fontWeight: "700",
      textAlign: "center",
      color: colors.muted,
    },
    selected: { color: colors.white },
  }),
);
