import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import { BaoLauncher } from "~/components/app/BaoLauncher";
import { MotionValue } from "~/components/app/cart-motion";
import { DeliveryArt } from "~/components/app/DeliveryArt";
import { ShellHeader } from "~/components/app/ShellHeader";
import { Skeleton, SkeletonBlock } from "~/components/app/skeleton";
import {
  formatCurrency,
  layout,
  radius,
  shortId,
} from "~/components/app/theme";
import { Text } from "~/components/app/Typography";
import {
  EmptyState,
  InlineNotice,
  MotionView,
  SectionCard,
} from "~/components/app/ui";
import { createThemedStyles } from "~/providers/AppearanceProvider";
import { trpc } from "~/utils/api";

export default function EarningsTab() {
  const { styles, colors } = useStyles();

  const insets = useSafeAreaInsets();
  const earnings = useQuery(trpc.payment.earnings.queryOptions());

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      <ShellHeader
        title="Earnings"
        subtitle="Completed deliveries and what you earned"
      />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(100, insets.bottom + 86) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={earnings.isRefetching}
            onRefresh={() => void earnings.refetch()}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {earnings.isLoading ? (
          <EarningsSkeleton />
        ) : earnings.isError || !earnings.data ? (
          <EmptyState
            icon="alert-circle"
            title="Earnings could not be loaded"
            copy="Your order history is safe. Pull down or retry when your connection is available."
            actionLabel="Retry"
            onAction={() => void earnings.refetch()}
          />
        ) : !earnings.data.databaseReady ? (
          <EmptyState
            icon="database"
            title="Server upgrade pending"
            copy="Earnings will appear after the direct Pay on Delivery database migration is applied."
            actionLabel="Check again"
            onAction={() => void earnings.refetch()}
          />
        ) : (
          <>
            <MotionView style={styles.heroCard}>
              <View style={styles.heroTop}>
                <View style={{ flex: 1 }}>
                  <Text accessibilityRole="header" style={styles.eyebrow}>
                    Lifetime delivery earnings
                  </Text>
                  <MotionValue
                    style={styles.heroAmount}
                    value={formatCurrency(earnings.data.lifetimeEarnings)}
                  />
                </View>
                <DeliveryArt pose="pay" width={86} />
              </View>
              <Text style={styles.heroHelper}>
                Only delivery fees from completed orders count as earnings. Food
                money is recovered directly from the buyer at handover.
              </Text>
            </MotionView>

            <View style={styles.metricsGrid}>
              <MetricCard
                icon="package"
                label="Completed deliveries"
                value={String(earnings.data.completedDeliveries)}
              />
              <MetricCard
                icon="dollar-sign"
                label="Delivery fees earned"
                value={formatCurrency(earnings.data.lifetimeEarnings)}
              />
            </View>

            <InlineNotice
              icon="shield"
              tone="success"
              title="Paid directly at handover"
              copy="You pay the canteen yourself, then collect the food cost plus your delivery fee directly from the buyer after OTP verification. CAmpDeliver never holds your money."
            />

            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Completed deliveries</Text>
              <Text style={styles.sectionSubtitle}>
                Recent direct Pay on Delivery orders
              </Text>
            </View>

            {earnings.data.completedDirectDeliveries.length === 0 ? (
              <EmptyState
                icon="navigation"
                title="No delivery earnings yet"
                copy="Completed deliveries will appear here after the buyer's payment is confirmed."
              />
            ) : (
              <View style={styles.list}>
                {earnings.data.completedDirectDeliveries
                  .slice(0, 20)
                  .map((entry, index) => (
                    <MotionView
                      key={entry.id}
                      delay={Math.min(index * 35, 180)}
                    >
                      <SectionCard style={styles.orderCard}>
                        <View style={styles.orderHeader}>
                          <View style={styles.referenceRow}>
                            <View style={styles.smallIcon}>
                              <Feather
                                name="check-circle"
                                size={15}
                                color={colors.success}
                              />
                            </View>
                            <View style={styles.orderTitleWrap}>
                              <Text style={styles.reference}>
                                Order {shortId(entry.id)}
                              </Text>
                              <Text numberOfLines={1} style={styles.dateText}>
                                {entry.canteenName}
                                {entry.paymentReceivedAt
                                  ? " · " +
                                    new Date(
                                      entry.paymentReceivedAt,
                                    ).toLocaleDateString()
                                  : ""}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.earnedBadge}>
                            +{formatCurrency(entry.deliveryFee)}
                          </Text>
                        </View>
                        <View style={styles.moneyRows}>
                          <MoneyRow
                            label="Paid at canteen"
                            value={entry.foodPrice}
                          />
                          <MoneyRow
                            label="Collected from buyer"
                            value={entry.totalAmount}
                          />
                          <View style={styles.divider} />
                          <MoneyRow
                            label="Your earning"
                            value={entry.deliveryFee}
                            strong
                          />
                        </View>
                      </SectionCard>
                    </MotionView>
                  ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
      <BaoLauncher />
    </SafeAreaView>
  );
}

function MetricCard({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  value: string;
}) {
  const { styles, colors } = useStyles();

  return (
    <View style={styles.metricCard}>
      <Feather name={icon} size={17} color={colors.primary} />
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function EarningsSkeleton() {
  const { styles } = useStyles();

  return (
    <Skeleton label="Loading your earnings">
      <View style={styles.loadingStack}>
        <View
          style={[styles.heroCard, styles.heroPlaceholder, styles.loadingStack]}
        >
          <SkeletonBlock height={14} width="70%" />
          <SkeletonBlock height={36} width="42%" />
          <SkeletonBlock height={12} width="90%" />
        </View>
        <View style={styles.metricsGrid}>
          {[0, 1].map((index) => (
            <View key={index} style={[styles.metricCard, styles.loadingStack]}>
              <SkeletonBlock height={20} width={20} />
              <SkeletonBlock height={12} width="90%" />
              <SkeletonBlock height={21} width="48%" />
            </View>
          ))}
        </View>
        <SectionCard style={styles.loadingStack}>
          <SkeletonBlock height={16} width="56%" />
          <SkeletonBlock height={12} width="82%" />
        </SectionCard>
      </View>
    </Skeleton>
  );
}

function MoneyRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  const { styles } = useStyles();

  return (
    <View style={styles.moneyRow}>
      <Text style={[styles.moneyLabel, strong && styles.moneyLabelStrong]}>
        {label}
      </Text>
      <Text style={[styles.moneyValue, strong && styles.moneyValueStrong]}>
        {formatCurrency(value)}
      </Text>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) =>
  StyleSheet.create({
    content: {
      alignSelf: "center",
      gap: 14,
      maxWidth: layout.detail,
      padding: layout.gutter,
      width: "100%",
    },
    dateText: { color: colors.faint, fontSize: 11, marginTop: 2 },
    divider: { backgroundColor: colors.border, height: 1, marginVertical: 2 },
    earnedBadge: { color: colors.success, fontSize: 13, fontWeight: "900" },
    eyebrow: {
      color: colors.onActionMuted,
      fontSize: 12,
      fontWeight: "800",
      letterSpacing: 0.8,
      textTransform: "uppercase",
    },
    heroAmount: {
      color: colors.highlight,
      fontSize: 36,
      fontWeight: "900",
      letterSpacing: -1,
      marginTop: 4,
    },
    heroCard: {
      backgroundColor: colors.action,
      borderRadius: radius.xl,
      padding: 22,
      paddingBottom: 22,
    },
    heroHelper: {
      color: colors.onActionMuted,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 12,
    },
    heroPlaceholder: { backgroundColor: colors.panel },
    heroTop: {
      alignItems: "flex-start",
      flexDirection: "row",
      justifyContent: "space-between",
    },
    list: { gap: 10 },
    loadingStack: { gap: 12 },
    metricCard: {
      backgroundColor: colors.panel,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: radius.lg,
      flexBasis: "47%",
      flexGrow: 1,
      minHeight: 108,
      padding: 14,
    },
    metricLabel: {
      color: colors.muted,
      fontSize: 11,
      lineHeight: 16,
      marginTop: 4,
    },
    metricValue: {
      color: colors.text,
      fontSize: 18,
      fontWeight: "900",
      marginTop: 11,
    },
    metricsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
    moneyLabel: { color: colors.muted, fontSize: 12 },
    moneyLabelStrong: { color: colors.text, fontWeight: "700" },
    moneyRow: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
    },
    moneyRows: { gap: 9 },
    moneyValue: { color: colors.text, fontSize: 12, fontWeight: "700" },
    moneyValueStrong: {
      color: colors.success,
      fontSize: 13,
      fontWeight: "900",
    },
    orderCard: {
      backgroundColor: colors.panel,
      borderRadius: radius.lg,
      padding: 14,
      gap: 14,
    },
    orderHeader: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
    },
    orderTitleWrap: { flexShrink: 1 },
    reference: { color: colors.text, fontSize: 13, fontWeight: "800" },
    referenceRow: {
      alignItems: "center",
      flex: 1,
      flexDirection: "row",
      gap: 9,
    },
    root: { flex: 1 },
    sectionHeading: { marginTop: 4 },
    sectionSubtitle: { color: colors.muted, fontSize: 11, marginTop: 2 },
    sectionTitle: { color: colors.text, fontSize: 17, fontWeight: "900" },
    smallIcon: {
      alignItems: "center",
      backgroundColor: colors.successSoft,
      borderRadius: radius.sm,
      height: 34,
      justifyContent: "center",
      width: 34,
    },
  }),
);
