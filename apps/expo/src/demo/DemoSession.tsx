import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import {
  AppState,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";

import type { Role } from "./simulation";
import { BaoThumbnail, OrderScene } from "~/components/app/DeliveryArt";
import { MotionPressable } from "~/components/app/MotionPressable";
import { formatCurrency, layout, radius } from "~/components/app/theme";
import { Text, TextInput } from "~/components/app/Typography";
import { AppButton, InlineNotice, MotionView } from "~/components/app/ui";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import wrap from "../../assets/campus-green-hero.webp";
import drinks from "../../assets/category-drinks.webp";
import meals from "../../assets/category-meals.webp";
import snacks from "../../assets/category-snacks.webp";
import {
  begin,
  canCancel,
  deliveryFee,
  lines,
  menu,
  sampleCode,
  simulate,
  steps,
  stops,
  subtotal,
  visitors,
} from "./simulation";

const pictures = { wrap, noodles: meals, chai: drinks, sandwich: snacks };
const titles = { buyer: "Buyer", deliverer: "Deliverer" };
const partnerSteps = [
  "Simulate Arjun accepting",
  "Simulate availability check",
  "Simulate Maya approving",
  "Simulate pickup",
  "Simulate departure",
  "Simulate arrival",
  "Simulate handover",
  "Simulate cash received",
];

type Page = "main" | "checkout" | "chat" | "support" | "cancel";
export function DemoSession({
  initialRole,
  exit,
}: {
  initialRole: Role;
  exit: () => void;
}) {
  const { styles, colors } = useStyles();
  const [s, dispatch] = useReducer(simulate, initialRole, (role) =>
    begin(role, Date.now()),
  );
  const [page, setPage] = useState<Page>("main");
  const [filter, setFilter] = useState<"All" | "Veg" | "Non-veg">("All");
  const [code, setCode] = useState("");
  const [draft, setDraft] = useState("");
  const [reported, setReported] = useState(false);
  const [now, setNow] = useState(Date.now);
  const scroll = useRef<ScrollView>(null);
  const buyer = s.role === "buyer",
    shopping = s.stage === -1,
    step = steps[s.stage];
  const done = s.stage === steps.length - 1;
  const other = buyer ? "deliverer" : "buyer";
  const items = lines(s);
  const amount = subtotal(s);
  const total = amount + deliveryFee;
  const remaining = Math.max(0, Math.ceil((s.deadline - now) / 1000));
  const go = useCallback((next: Page) => {
    setPage(next);
    setCode("");
    setDraft("");
    setReported(false);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, []);
  useEffect(() => {
    if (s.stage !== 0) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (time >= s.deadline) {
        dispatch({ type: "expire", now: time });
        go("main");
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [s.deadline, s.stage, go]);
  useEffect(() => {
    const handler = BackHandler.addEventListener("hardwareBackPress", () => {
      if (page === "main") exit();
      else go("main");
      return true;
    });
    return () => handler.remove();
  }, [exit, go, page]);
  useEffect(() => {
    // Unmount before a page is kept in the browser back/forward cache.
    if (Platform.OS === "web") {
      window.addEventListener("pagehide", exit);
      return () => window.removeEventListener("pagehide", exit);
    }
    let away: number | undefined;
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "background") away = Date.now();
      if (next === "active" && away !== undefined) {
        if (Date.now() - away >= 300000) exit();
        away = undefined;
      }
    });
    return () => sub.remove();
  }, [exit]);
  const reset = () => {
    dispatch({ type: "restart", now: Date.now() });
    setFilter("All");
    setNow(Date.now());
    go("main");
  };
  const error = s.error ? (
    <Text accessibilityRole="alert" style={styles.error}>
      {s.error}
    </Text>
  ) : null;
  const cart = (
    <View style={styles.card}>
      <Text style={styles.title}>Skyline Café</Text>
      {items.map((item) => (
        <View key={item.id} style={styles.row}>
          <Text style={[styles.copy, styles.flex]}>
            {item.quantity} × {item.name}
          </Text>
          <Text style={styles.bold}>
            {formatCurrency(item.price * item.quantity)}
          </Text>
        </View>
      ))}
      <View style={styles.row}>
        <Text style={[styles.copy, styles.flex]}>Delivery fee</Text>
        <Text style={styles.bold}>{formatCurrency(deliveryFee)}</Text>
      </View>
      <View style={styles.rule} />
      <View style={styles.row}>
        <Text style={[styles.bold, styles.flex]}>Demo total</Text>
        <Text style={styles.title}>{formatCurrency(total)}</Text>
      </View>
    </View>
  );
  const header = (
    <View style={styles.banner}>
      <View style={styles.row}>
        <BaoThumbnail pose={buyer ? "wave" : "ride"} size={48} />
        <View style={styles.flex}>
          <Text style={styles.badge}>PUBLIC DEMO</Text>
          <Text style={styles.title}>
            {visitors[s.role]} · {titles[s.role]}
          </Text>
        </View>
        <AppButton label="Exit demo" compact tone="secondary" onPress={exit} />
      </View>
      <Text style={styles.copy}>
        Only on this device. No real orders, messages or payments. Exit to erase
        everything.
      </Text>
    </View>
  );
  function send() {
    if (!draft.trim()) return;
    dispatch({ type: "message", text: draft });
    setDraft("");
  }
  function action() {
    if (!step || done) return;
    const common = { now: Date.now(), stage: s.stage };
    if (step.role === s.role)
      dispatch({ type: "advance", role: s.role, code, ...common });
    else dispatch({ type: "partner", ...common });
    if (step.status !== "NEAR_YOU" || buyer || code === sampleCode) go("main");
  }
  function content() {
    if (page === "support")
      return (
        <>
          <Text style={styles.heading}>Student support</Text>
          <InlineNotice
            title="Practice a report"
            copy="Choose a sample issue. It won’t reach an administrator."
          />
          {reported ? (
            <View style={styles.card}>
              <BaoThumbnail pose="done" size={80} />
              <Text style={styles.title}>Report simulated</Text>
              <Text style={styles.copy}>
                A student would see updates under Submitted. No ticket was
                created.
              </Text>
            </View>
          ) : (
            ["Missing item", "Delivery delay", "Payment question"].map(
              (label) => (
                <AppButton
                  key={label}
                  label={label}
                  tone="secondary"
                  onPress={() => setReported(true)}
                />
              ),
            )
          )}
        </>
      );
    if (page === "cancel")
      return (
        <View style={styles.card}>
          <Text style={styles.heading}>Cancel demo order?</Text>
          <Text style={styles.copy}>
            This ends the simulated delivery for both demo accounts.
          </Text>
          <AppButton label="Keep order" onPress={() => go("main")} />
          <AppButton
            tone="danger"
            label="Confirm cancellation"
            onPress={() => {
              dispatch({ type: "cancel" });
              go("main");
            }}
          />
        </View>
      );
    if (page === "chat")
      return (
        <>
          <Text style={styles.heading}>Chat with {visitors[other]}</Text>
          <Text style={styles.copy}>
            Switch demo accounts to reply. Don’t enter personal details.
          </Text>
          <View style={styles.card}>
            {!s.messages.length ? (
              <Text style={styles.copy}>
                No messages yet. Try “Meet me by the entrance”.
              </Text>
            ) : null}
            {s.messages.map((m, i) => (
              <View
                key={i}
                style={[
                  styles.bubble,
                  m.role === s.role ? styles.mine : styles.theirs,
                ]}
              >
                <Text style={styles.badge}>{visitors[m.role]}</Text>
                <Text style={styles.body}>{m.text}</Text>
              </View>
            ))}
            <TextInput
              accessibilityLabel="Demo message"
              placeholder="Write a demo message"
              placeholderTextColor={colors.muted}
              style={styles.input}
              value={draft}
              onChangeText={setDraft}
              autoComplete="off"
              autoCorrect={false}
              maxLength={240}
              onSubmitEditing={send}
            />
            <AppButton
              label="Send demo message"
              icon="send"
              disabled={!draft.trim()}
              onPress={send}
            />
          </View>
        </>
      );
    if (page === "checkout")
      return (
        <>
          <Text style={styles.heading}>Checkout</Text>
          {cart}
          <View style={styles.card}>
            <Text style={styles.title}>Choose a sample drop-off</Text>
            {stops.map((stop, index) => (
              <AppButton
                key={stop}
                icon={s.stop === index ? "check-circle" : "map-pin"}
                label={stop}
                tone={s.stop === index ? "primary" : "secondary"}
                onPress={() => dispatch({ type: "stop", index })}
              />
            ))}
          </View>
          <InlineNotice
            title="Cash on delivery · Simulated"
            copy="No payment will be collected. Your order stays in this demo."
          />
          {error}
          <AppButton
            label={"Place demo order · " + formatCurrency(total)}
            disabled={!items.length}
            onPress={() => {
              const time = Date.now();
              setNow(time);
              dispatch({ type: "place", now: time });
              go("main");
            }}
          />
        </>
      );
    if (shopping && buyer)
      return (
        <>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={styles.heading}>Skyline Café</Text>
              <Text style={styles.copy}>Sample menu · ₹500 food limit</Text>
            </View>
            <BaoThumbnail pose="food" size={72} />
          </View>
          <View style={styles.filters}>
            {(["All", "Veg", "Non-veg"] as const).map((label) => (
              <AppButton
                key={label}
                compact
                label={label}
                tone={filter === label ? "primary" : "secondary"}
                onPress={() => setFilter(label)}
              />
            ))}
          </View>
          <View style={styles.card}>
            {menu
              .filter((d) => filter === "All" || d.veg === (filter === "Veg"))
              .map((d) => {
                const qty = s.quantities[d.id] ?? 0;
                return (
                  <View key={d.id} style={styles.dish}>
                    <Image
                      source={pictures[d.id]}
                      style={styles.food}
                      accessible={false}
                      resizeMode="contain"
                    />
                    <View style={styles.flex}>
                      <Text style={styles.bold}>{d.name}</Text>
                      <Text style={styles.copy}>{formatCurrency(d.price)}</Text>
                      <Text style={styles.small}>
                        {d.veg ? "Veg" : "Non-veg"} · Max {d.maxQuantity}
                      </Text>
                    </View>
                    <View style={styles.stepper}>
                      {qty > 0 ? (
                        <>
                          <MotionPressable
                            accessibilityRole="button"
                            accessibilityLabel={"Remove " + d.name}
                            contentStyle={styles.iconButton}
                            onPress={() =>
                              dispatch({
                                type: "quantity",
                                delta: -1,
                                id: d.id,
                              })
                            }
                          >
                            <Feather
                              name="minus"
                              size={16}
                              color={colors.primary}
                            />
                          </MotionPressable>
                          <Text style={styles.bold}>{qty}</Text>
                        </>
                      ) : null}
                      <MotionPressable
                        accessibilityRole="button"
                        accessibilityLabel={"Add " + d.name}
                        contentStyle={styles.iconButton}
                        onPress={() =>
                          dispatch({ type: "quantity", delta: 1, id: d.id })
                        }
                      >
                        <Feather name="plus" size={17} color={colors.primary} />
                      </MotionPressable>
                    </View>
                  </View>
                );
              })}
            {error}
          </View>
          <AppButton
            label={
              amount
                ? "Review cart · " + formatCurrency(amount)
                : "Add an item to continue"
            }
            disabled={!amount}
            icon="shopping-bag"
            onPress={() => go("checkout")}
          />
        </>
      );
    if (shopping)
      return (
        <InlineNotice
          title="No open quest yet"
          copy="Switch to Maya to place the order, or restart as Arjun for a sample request."
        />
      );
    if (!step)
      return (
        <View style={styles.card}>
          <OrderScene status="CANCELLED" />
          <Text style={styles.heading}>
            {s.stage === -3 ? "Quest expired" : "Order cancelled"}
          </Text>
          <Text style={styles.copy}>
            This demo order has ended. Restart to try again.
          </Text>
        </View>
      );
    const myTurn = s.role === step.role;
    const codeStep = step.status === "NEAR_YOU";
    const quest = !buyer && s.stage === 0;
    return (
      <>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={[styles.badge, styles.flex]}>
              {quest ? "NEARBY QUEST" : "ORDER · DEMO 01"}
            </Text>
            <Text style={styles.bold}>
              {s.stage === 0
                ? Math.floor(remaining / 60) +
                  ":" +
                  String(remaining % 60).padStart(2, "0") +
                  " left"
                : done
                  ? "Delivered"
                  : "Step " + (s.stage + 1) + " of 8"}
            </Text>
          </View>
          <View style={styles.progress}>
            {steps.slice(0, -1).map((item, i) => (
              <View
                key={item.label}
                style={[styles.segment, i <= s.stage && styles.filled]}
              />
            ))}
          </View>
          <Text accessibilityRole="header" style={styles.heading}>
            {quest
              ? "Deliver Maya’s order"
              : !buyer && s.stage === 1
                ? "Quest accepted"
                : step.title}
          </Text>
          <OrderScene status={step.status} />
          <View style={styles.row}>
            <Feather name="map-pin" size={18} color={colors.primary} />
            <Text style={[styles.bold, styles.flex]}>
              Skyline Café → {stops[s.stop]}
            </Text>
          </View>
          <Text style={styles.copy}>
            {quest
              ? "Earn ₹5 in demo credit for this delivery. No location permission required."
              : step.copy}
          </Text>
          {codeStep ? (
            <View style={styles.banner}>
              <Text style={styles.bold}>Maya’s demo code · {sampleCode}</Text>
              {!buyer ? (
                <TextInput
                  style={styles.input}
                  accessibilityLabel="Demo code"
                  placeholder="Enter 4 digits"
                  placeholderTextColor={colors.muted}
                  value={code}
                  onChangeText={(v) =>
                    setCode(v.replace(/\D/g, "").slice(0, 4))
                  }
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete="off"
                  importantForAutofill="no"
                />
              ) : null}
            </View>
          ) : null}
          {done ? (
            <InlineNotice
              title={
                buyer
                  ? "Simulated cash paid · " + formatCurrency(total)
                  : "Demo earnings · " + formatCurrency(deliveryFee)
              }
              copy="No balance or order history was changed."
            />
          ) : null}
        </View>
        {cart}
        {error}
        {!done ? (
          <AppButton
            icon={myTurn ? "check" : "play"}
            disabled={codeStep && !buyer && code.length !== 4}
            label={
              myTurn
                ? step.label
                : (partnerSteps[s.stage] ?? "Simulate next step")
            }
            onPress={action}
          />
        ) : null}
        {!done && !myTurn ? (
          <Text style={styles.copy}>
            Play the next step automatically or switch to {visitors[other]}{" "}
            below to try it yourself.
          </Text>
        ) : null}
        {s.stage >= 1 && !done ? (
          <AppButton
            label={"Chat with " + visitors[other]}
            tone="secondary"
            icon="message-circle"
            onPress={() => go("chat")}
          />
        ) : null}
        {canCancel(s) ? (
          <AppButton
            tone="warning"
            label="Cancel demo order"
            onPress={() => go("cancel")}
          />
        ) : null}
      </>
    );
  }
  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.outer}
        >
          <View style={styles.column}>
            {header}
            {page !== "main" ? (
              <AppButton
                icon="arrow-left"
                label="Back to demo"
                tone="quiet"
                onPress={() => go("main")}
              />
            ) : null}
            <MotionView
              key={page + "-" + s.stage + "-" + s.role}
              style={styles.gap}
            >
              {content()}
            </MotionView>
            {page === "main" ? (
              <View style={styles.card}>
                <Text style={styles.title}>Explore the other side</Text>
                <AppButton
                  label={"Switch to " + visitors[other] + " · " + titles[other]}
                  tone="secondary"
                  icon="repeat"
                  onPress={() => {
                    dispatch({ type: "switch" });
                    go("main");
                  }}
                />
                <AppButton
                  label="Student support"
                  icon="help-circle"
                  tone="quiet"
                  onPress={() => go("support")}
                />
                <AppButton
                  label="Restart demo"
                  icon="rotate-ccw"
                  tone="quiet"
                  onPress={reset}
                />
              </View>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    flex: { flex: 1, minWidth: 0 },
    outer: { padding: 16, paddingBottom: 42 },
    column: {
      width: "100%",
      maxWidth: layout.detail,
      alignSelf: "center",
      gap: 16,
    },
    gap: { gap: 14 },
    row: { flexDirection: "row", gap: 10, alignItems: "center" },
    banner: {
      borderRadius: radius.lg,
      padding: 16,
      gap: 10,
      backgroundColor: colors.panelStrong,
    },
    card: {
      backgroundColor: colors.panel,
      borderRadius: radius.xl,
      borderColor: colors.border,
      borderWidth: 1,
      padding: 16,
      gap: 12,
    },
    heading: {
      fontSize: 23,
      lineHeight: 32,
      fontWeight: "800",
      color: colors.text,
      letterSpacing: -0.6,
    },
    title: {
      fontSize: 17,
      lineHeight: 24,
      fontWeight: "800",
      color: colors.text,
    },
    bold: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: "700",
      color: colors.text,
    },
    copy: { fontSize: 14, lineHeight: 21, color: colors.muted },
    body: { fontSize: 15, lineHeight: 22, color: colors.text },
    small: { fontSize: 12, lineHeight: 18, color: colors.muted },
    badge: {
      fontSize: 12,
      lineHeight: 18,
      color: colors.primary,
      fontWeight: "800",
      letterSpacing: 0.7,
    },
    error: { fontSize: 14, color: colors.danger, lineHeight: 21 },
    filters: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
    rule: { height: 1, backgroundColor: colors.border },
    food: { width: 42, height: 42 },
    dish: { alignItems: "center", gap: 8, flexDirection: "row", minHeight: 66 },
    stepper: {
      flexDirection: "row",
      alignItems: "center",
      borderRadius: radius.md,
      backgroundColor: colors.primarySoft,
    },
    iconButton: {
      minWidth: 44,
      height: 44,
      justifyContent: "center",
      alignItems: "center",
    },
    progress: { flexDirection: "row", gap: 4 },
    segment: {
      height: 5,
      flex: 1,
      borderRadius: 4,
      backgroundColor: colors.panelStrong,
    },
    filled: { backgroundColor: colors.primary },
    input: {
      backgroundColor: colors.bg,
      borderColor: colors.borderStrong,
      borderRadius: radius.sm,
      borderWidth: 1,
      padding: 12,
      color: colors.text,
      fontSize: 15,
      minHeight: 48,
    },
    bubble: { padding: 12, borderRadius: radius.md, maxWidth: "90%", gap: 4 },
    mine: { backgroundColor: colors.primarySoft, alignSelf: "flex-end" },
    theirs: { backgroundColor: colors.bg, alignSelf: "flex-start" },
  }),
);
