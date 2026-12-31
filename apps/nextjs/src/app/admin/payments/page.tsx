"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Package,
  ShieldCheck,
} from "lucide-react";

import { useTRPC } from "~/trpc/react";

const formatCurrency = (paise: number) => "₹" + (paise / 100).toFixed(2);

const ACTIVE = new Set([
  "BROADCASTED",
  "ACCEPTED",
  "ITEM_AVAILABLE",
  "PURCHASED",
  "ON_THE_WAY",
  "NEAR_YOU",
  "PAYMENT_DUE",
]);

type Filter = "ALL" | "ACTIVE" | "COMPLETED" | "PROBLEMS" | "CANCELLED";

export default function AdminOrderOperationsPage() {
  const trpc = useTRPC();
  const dashboard = useQuery(trpc.payment.adminDashboard.queryOptions());
  const [filter, setFilter] = useState<Filter>("ALL");
  const [resolutions, setResolutions] = useState<Record<string, string>>({});

  const resolveIssue = useMutation(
    trpc.payment.adminResolvePaymentIssue.mutationOptions({
      onSuccess: () => void dashboard.refetch(),
    }),
  );

  const visibleOrders = useMemo(() => {
    const source = dashboard.data?.orderOperations ?? [];
    if (filter === "ACTIVE") {
      return source.filter((order) => ACTIVE.has(order.status));
    }
    if (filter === "COMPLETED") {
      return source.filter((order) => order.status === "DELIVERED");
    }
    if (filter === "PROBLEMS") {
      return source.filter(
        (order) => order.paymentIssueAt && !order.paymentIssueResolvedAt,
      );
    }
    if (filter === "CANCELLED") {
      return source.filter((order) => order.status === "CANCELLED");
    }
    return source;
  }, [dashboard.data?.orderOperations, filter]);

  if (dashboard.isLoading) {
    return (
      <div
        role="progressbar"
        aria-label="Loading order operations"
        aria-busy="true"
        className="grid gap-6 px-4 py-5 sm:px-6"
      >
        <div className="campus-placeholder h-24 rounded-3xl" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="border-border bg-card grid gap-3 rounded-2xl border p-4"
            >
              <div className="campus-placeholder size-5 rounded-md" />
              <div className="campus-placeholder h-6 w-2/5 rounded-md" />
            </div>
          ))}
        </div>
        <div className="campus-placeholder h-32 rounded-2xl" />
      </div>
    );
  }

  if (dashboard.isError || !dashboard.data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 text-center">
        <h1 className="text-foreground text-xl font-black">
          Order operations unavailable
        </h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Check the connection and retry. No order data was changed.
        </p>
        <button
          onClick={() => void dashboard.refetch()}
          className="bg-primary text-primary-foreground mt-4 rounded-xl px-5 py-2.5 text-sm font-bold"
        >
          Retry
        </button>
      </div>
    );
  }

  const data = dashboard.data;

  if (!data.databaseReady) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 text-center">
        <h1 className="text-foreground text-xl font-black">
          Server upgrade pending
        </h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Order operations will become available after the direct Pay on
          Delivery migration is applied.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-5 sm:px-6">
      <div className="bg-accent flex items-center gap-3 rounded-3xl p-5 sm:p-6">
        <Link
          href="/"
          className="border-border bg-card text-foreground hover:bg-muted flex h-9 w-9 items-center justify-center rounded-xl border"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="text-foreground text-2xl font-black">
            Order operations
          </h1>
          <p className="text-muted-foreground text-xs">
            Delivery lifecycle, handover state and payment issues.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric
          icon={Package}
          label="Active"
          value={data.summary.activeOrders}
        />
        <Metric
          icon={CheckCircle2}
          label="Completed"
          value={data.summary.deliveredOrders}
        />
        <Metric
          icon={AlertTriangle}
          label="Problems"
          value={data.summary.unresolvedIssues}
        />
        <Metric icon={Package} label="Total" value={data.summary.totalOrders} />
      </div>

      <div className="border-border bg-accent text-accent-foreground flex gap-3 rounded-2xl border p-4 text-sm">
        <ShieldCheck className="text-primary mt-0.5 h-5 w-5 shrink-0" />
        <p>
          New orders use direct Pay on Delivery. CAmpDeliver does not hold,
          verify, refund or settle money; this dashboard is operational only.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          ["ALL", "ACTIVE", "COMPLETED", "PROBLEMS", "CANCELLED"] as Filter[]
        ).map((item) => (
          <button
            key={item}
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
            className={
              "min-h-11 rounded-xl px-4 py-2 text-xs font-bold motion-safe:transition-colors " +
              (filter === item
                ? "bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:bg-muted border")
            }
          >
            {item.charAt(0) + item.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {visibleOrders.length === 0 ? (
        <div className="border-border bg-card text-muted-foreground rounded-2xl border p-8 text-center text-sm">
          No orders in this view.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {visibleOrders.map((order) => {
            const issueOpen = Boolean(
              order.paymentIssueAt && !order.paymentIssueResolvedAt,
            );
            const resolution = resolutions[order.id] ?? "";
            const canCompletePaid =
              order.status === "PAYMENT_DUE" &&
              Boolean(order.otpVerifiedAt) &&
              !order.paymentReceivedAt;
            const canCloseFailed =
              (order.status === "ITEM_AVAILABLE" &&
                !!order.purchaseAuthorizedAt) ||
              (Boolean(order.purchasedAt) &&
                ["PURCHASED", "ON_THE_WAY", "NEAR_YOU", "PAYMENT_DUE"].includes(
                  order.status,
                ) &&
                !order.paymentReceivedAt);
            return (
              <article
                key={order.id}
                className="border-border bg-card rounded-2xl border p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-foreground font-black">
                      Order {order.id.slice(0, 8).toUpperCase()}
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {order.canteenName} · {order.paymentModel}
                    </p>
                  </div>
                  <span
                    className={
                      "rounded-full px-2.5 py-1 text-[10px] font-black uppercase " +
                      (issueOpen
                        ? "bg-amber-100 text-amber-900"
                        : "bg-accent text-accent-foreground")
                    }
                  >
                    {issueOpen ? "Problem" : order.status.replaceAll("_", " ")}
                  </span>
                </div>

                <div className="border-border mt-4 space-y-2 border-t pt-3 text-xs">
                  <Info label="Buyer" value={order.buyer.name} />
                  <Info
                    label="Buyer contact"
                    value={order.buyer.phoneNumber ?? order.buyer.email}
                  />
                  <Info
                    label="Deliverer"
                    value={
                      order.deliverer?.name ??
                      order.deliverer?.email ??
                      (order.deliverer
                        ? order.deliverer.id.slice(0, 8)
                        : "Not assigned")
                    }
                  />
                  <Info
                    label="Deliverer contact"
                    value={
                      order.deliverer?.phoneNumber ??
                      order.deliverer?.email ??
                      "—"
                    }
                  />
                  <Info label="Drop-off" value={order.deliveryLocationName} />
                  <Info
                    label="Drop-off coordinates"
                    value={
                      order.deliveryLatitude.toFixed(5) +
                      ", " +
                      order.deliveryLongitude.toFixed(5)
                    }
                  />
                  <Info
                    label="Canteen coordinates"
                    value={
                      order.canteenLatitude.toFixed(5) +
                      ", " +
                      order.canteenLongitude.toFixed(5)
                    }
                  />
                </div>

                <div className="border-border bg-background mt-4 rounded-xl border p-3 text-xs">
                  <p className="text-foreground mb-2 font-black">Items</p>
                  <div className="space-y-1.5">
                    {order.items.map((item) => (
                      <Info
                        key={item.menuItemId}
                        label={item.quantity + "× " + item.name}
                        value={formatCurrency(item.price * item.quantity)}
                      />
                    ))}
                  </div>
                </div>

                <div className="bg-background mt-4 rounded-xl p-3 text-xs">
                  <Money label="Food" value={order.foodPrice} />
                  <Money label="Delivery fee" value={order.deliveryFee} />
                  <Money label="Buyer total" value={order.totalAmount} strong />
                </div>

                <div className="border-border mt-4 space-y-1.5 border-l-2 pl-3 text-[11px]">
                  <Info label="Created" value={formatDate(order.createdAt)} />
                  <Info label="Accepted" value={formatDate(order.acceptedAt)} />
                  <Info
                    label="Items available"
                    value={formatDate(order.itemsAvailableAt)}
                  />
                  <Info
                    label="Purchased"
                    value={formatDate(order.purchasedAt)}
                  />
                  <Info
                    label="OTP verified"
                    value={formatDate(order.otpVerifiedAt)}
                  />
                  <Info
                    label="Payment received"
                    value={formatDate(order.paymentReceivedAt)}
                  />
                  <Info
                    label="Completed"
                    value={formatDate(order.deliveredAt)}
                  />
                </div>

                {issueOpen && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs font-bold text-amber-900">
                      {order.paymentIssueReason ??
                        "Payment has not been confirmed."}
                    </p>
                    <textarea
                      value={resolution}
                      onChange={(event) =>
                        setResolutions((current) => ({
                          ...current,
                          [order.id]: event.target.value,
                        }))
                      }
                      placeholder="Admin resolution note"
                      className="border-input bg-background text-foreground focus:border-primary mt-3 min-h-20 w-full rounded-lg border p-3 text-xs outline-none"
                    />
                    <div className="mt-3 flex flex-col gap-2">
                      <button
                        disabled={
                          resolveIssue.isPending || resolution.trim().length < 3
                        }
                        onClick={() =>
                          resolveIssue.mutate({
                            orderId: order.id,
                            resolution: resolution.trim(),
                            outcome: "NOTE_ONLY",
                          })
                        }
                        className="border-input bg-card text-foreground w-full rounded-lg border px-4 py-2.5 text-xs font-black disabled:opacity-50"
                      >
                        Save resolution note
                      </button>
                      {canCompletePaid && (
                        <button
                          disabled={
                            resolveIssue.isPending ||
                            resolution.trim().length < 3
                          }
                          onClick={() => {
                            if (
                              window.confirm(
                                "Complete this order as paid? The OTP was verified; this records payment received and delivery earnings.",
                              )
                            ) {
                              resolveIssue.mutate({
                                orderId: order.id,
                                resolution: resolution.trim(),
                                outcome: "COMPLETE_PAID",
                              });
                            }
                          }}
                          className="bg-primary text-primary-foreground w-full rounded-lg px-4 py-2.5 text-xs font-black disabled:opacity-50"
                        >
                          Resolve as paid & complete
                        </button>
                      )}
                      {canCloseFailed && (
                        <button
                          disabled={
                            resolveIssue.isPending ||
                            resolution.trim().length < 3
                          }
                          onClick={() => {
                            if (
                              window.confirm(
                                "Close this order as failed? This releases both users but does not record payment or delivery earnings.",
                              )
                            ) {
                              resolveIssue.mutate({
                                orderId: order.id,
                                resolution: resolution.trim(),
                                outcome: "CLOSE_FAILED",
                              });
                            }
                          }}
                          className="bg-destructive text-primary-foreground w-full rounded-lg px-4 py-2.5 text-xs font-black disabled:opacity-50"
                        >
                          Close order as failed
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {order.paymentIssueResolvedAt && (
                  <p className="border-border bg-accent text-primary mt-4 rounded-xl border p-3 text-xs">
                    Resolved:{" "}
                    {order.paymentIssueResolution ?? "Admin resolution saved."}
                  </p>
                )}

                {order.cancellationReason && (
                  <p className="border-input bg-background text-foreground mt-4 rounded-xl border p-3 text-xs">
                    Cancelled: {order.cancellationReason}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function formatDate(value: Date | string | null) {
  return value ? new Date(value).toLocaleString() : "—";
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Package;
  label: string;
  value: number;
}) {
  return (
    <div className="border-border bg-card rounded-2xl border p-4">
      <Icon className="text-primary h-4 w-4" />
      <p className="text-foreground mt-3 text-xl font-black">{value}</p>
      <p className="text-muted-foreground mt-1 text-[10px] font-bold uppercase">
        {label}
      </p>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground text-right font-semibold">{value}</span>
    </div>
  );
}

function Money({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between gap-4 py-0.5">
      <span
        className={
          strong ? "text-foreground font-bold" : "text-muted-foreground"
        }
      >
        {label}
      </span>
      <span
        className={
          strong ? "text-primary font-black" : "text-foreground font-semibold"
        }
      >
        {formatCurrency(value)}
      </span>
    </div>
  );
}
