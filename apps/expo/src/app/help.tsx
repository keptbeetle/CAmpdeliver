import { useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import type { Answer } from "~/utils/bao-help";
import type { Tour } from "~/utils/bao-tour";
import { BaoGuide } from "~/components/app/BaoGuide";
import { BaoThumbnail, DeliveryArt } from "~/components/app/DeliveryArt";
import { HelpFrame } from "~/components/app/HelpFrame";
import { MotionPressable } from "~/components/app/MotionPressable";
import { layout, radius } from "~/components/app/theme";
import { Text, TextInput } from "~/components/app/Typography";
import { MotionView } from "~/components/app/ui";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";
import { askBao } from "~/utils/bao-help";

export default function HelpScreen() {
  const { styles, colors } = useStyles();
  const router = useRouter();
  const navigation = useNavigation();
  const { bottom } = useSafeAreaInsets();
  const list = useRef<ScrollView>(null);
  const [tour, setTour] = useState<Tour | null>(null);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<
    { question: string; answer: Answer; id: number }[]
  >([]);
  const next = useRef(0);
  const menu = useQuery({
    ...trpc.canteen.listActiveWithMenu.queryOptions(),
    staleTime: 15000,
    retry: 1,
  });
  function ask(value: string) {
    const question = value.trim();
    if (!question) return;
    const id = ++next.current;
    const answer = askBao(question, menu.data);
    const pending = answer.handoff && !menu.data && menu.isFetching;
    const initial = pending ? { text: "Checking available menus…" } : answer;
    setTurns((prev) => [...prev.slice(-29), { question, answer: initial, id }]);
    if (value === draft) setDraft("");
    function handOff() {
      if (navigation.isFocused() && next.current === id)
        router.push("/support?tab=faq&from=bao" as never);
    }
    if (pending) {
      void menu.refetch({ cancelRefetch: false }).then((result) => {
        const resolved = askBao(question, result.data);
        setTurns((prev) =>
          prev.map((turn) =>
            turn.id === id ? { ...turn, answer: resolved } : turn,
          ),
        );
        if (resolved.handoff) handOff();
      });
    } else if (answer.handoff) handOff();
  }
  function link(
    label: string,
    icon: keyof typeof Feather.glyphMap,
    path?: string,
  ) {
    return (
      <MotionPressable
        key={label}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => (path ? router.push(path as never) : ask(label))}
        contentStyle={styles.link}
      >
        <Feather name={icon} size={17} color={colors.primary} aria-hidden />
        <Text style={styles.linkText}>{label}</Text>
      </MotionPressable>
    );
  }
  return (
    <HelpFrame
      title="Ask Bao"
      subtitle="Campus guide"
      action={<BaoThumbnail pose="wave" size={47} />}
    >
      <ScrollView
        ref={list}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        onContentSizeChange={() => {
          if (turns.length) list.current?.scrollToEnd({ animated: false });
        }}
      >
        <MotionView style={styles.welcome}>
          <DeliveryArt pose="food" width={114} />
          <Text style={styles.title}>What can I help you find?</Text>
          <Text style={styles.note}>
            Ask about a dish or how CampDeliver works. Only messages sent in
            admin chat reach the team.
          </Text>
        </MotionView>
        <View style={styles.links}>
          {tour && <BaoGuide tour={tour} close={() => setTour(null)} />}
          {(["welcome", "buyer", "deliverer"] as const).map((topic, index) => (
            <MotionPressable
              key={topic}
              accessibilityRole="button"
              onPress={() => setTour(topic)}
              contentStyle={styles.link}
            >
              <Feather
                name="play-circle"
                size={17}
                color={colors.primary}
                aria-hidden
              />
              <Text style={styles.linkText}>
                {["Campus tour", "Ordering guide", "Delivery guide"][index]}
              </Text>
            </MotionPressable>
          ))}
          {link("Find food", "search")}
          {link("FAQs", "help-circle")}
          {link("Track my order", "package", "/history_tab")}
          {link("Report a problem", "flag", "/support?report=1")}
          {link("Message admin", "message-circle", "/support")}
        </View>
        {turns.map(({ question, answer, id }) => (
          <View key={id} style={styles.turn}>
            <View style={styles.mine}>
              <Text style={styles.mineText}>{question}</Text>
            </View>
            <MotionView style={styles.answer}>
              <BaoThumbnail pose="wave" size={34} />
              <View style={styles.reply}>
                <Text style={styles.text} accessibilityLiveRegion="polite">
                  {answer.text}
                </Text>
              </View>
            </MotionView>
            <View style={styles.links}>
              {answer.links?.map((item) =>
                link(item.label, "arrow-up-right", item.path),
              )}
              {answer.suggestions?.map((item) => link(item, "help-circle"))}
            </View>
          </View>
        ))}
      </ScrollView>
      <View
        style={[styles.inputRow, { paddingBottom: Math.max(12, bottom + 6) }]}
      >
        <TextInput
          accessibilityLabel="Ask Bao a question"
          style={styles.field}
          placeholder="Find food or ask a question…"
          placeholderTextColor={colors.muted}
          maxLength={300}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => ask(draft)}
          submitBehavior="submit"
          returnKeyType="send"
        />
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Send to Bao"
          disabled={!draft.trim()}
          onPress={() => ask(draft)}
          contentStyle={[styles.send, !draft.trim() && styles.disabled]}
        >
          <Feather
            name="send"
            size={19}
            color={draft.trim() ? colors.white : colors.muted}
          />
        </MotionPressable>
      </View>
    </HelpFrame>
  );
}
const useStyles = createThemedStyles(({ colors, palette }) =>
  StyleSheet.create({
    list: {
      alignSelf: "center",
      width: "100%",
      maxWidth: layout.detail,
      padding: 16,
      gap: 14,
    },
    welcome: {
      backgroundColor: palette.hero,
      padding: 18,
      borderRadius: radius.xl,
      alignItems: "center",
      gap: 8,
    },
    title: {
      color: colors.text,
      fontSize: 20,
      fontWeight: "800",
      textAlign: "center",
    },
    note: {
      color: colors.muted,
      fontSize: 13,
      lineHeight: 19,
      textAlign: "center",
      maxWidth: 350,
    },
    links: { gap: 8, flexDirection: "row", flexWrap: "wrap" },
    link: {
      minHeight: 48,
      paddingHorizontal: 14,
      paddingVertical: 9,
      backgroundColor: colors.panel,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      maxWidth: "100%",
    },
    linkText: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.primary,
      flexShrink: 1,
    },
    turn: { gap: 10 },
    mine: {
      alignSelf: "flex-end",
      maxWidth: "84%",
      borderRadius: radius.lg,
      borderBottomRightRadius: radius.sm,
      backgroundColor: colors.action,
      padding: 14,
    },
    mineText: { color: colors.white, fontSize: 14, lineHeight: 20 },
    answer: { flexDirection: "row", gap: 7, alignItems: "flex-end" },
    reply: {
      maxWidth: "82%",
      borderRadius: radius.lg,
      borderBottomLeftRadius: radius.sm,
      backgroundColor: colors.panel,
      padding: 14,
    },
    text: { color: colors.text, fontSize: 14, lineHeight: 20 },
    inputRow: {
      alignSelf: "center",
      maxWidth: layout.detail,
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      padding: 12,
      backgroundColor: colors.panel,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
    },
    field: {
      flex: 1,
      minHeight: 48,
      paddingHorizontal: 15,
      borderRadius: radius.xl,
      backgroundColor: colors.bg,
      color: colors.text,
      fontSize: 14,
    },
    send: {
      alignItems: "center",
      justifyContent: "center",
      width: 48,
      height: 48,
      borderRadius: radius.circle,
      backgroundColor: colors.action,
    },
    disabled: { backgroundColor: colors.panelStrong },
  }),
);
