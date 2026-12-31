"use client";

import { useMutation, useQuery } from "@tanstack/react-query";

import { usageRules } from "@acme/api/campus-rules";

import { supabaseClient } from "~/auth/client";
import { useTRPC } from "~/trpc/react";

export default function Settings() {
  const trpc = useTRPC();
  const devices = useQuery({
    ...trpc.auth.sessions.queryOptions(),
    refetchOnMount: "always",
    retry: 1,
  });
  const allowance = useQuery(trpc.payment.config.queryOptions());
  const revoke = useMutation({
    mutationFn: async () => {
      const { error } = await supabaseClient.auth.signOut({ scope: "others" });
      if (error) throw error;
    },
    onSuccess: async () => {
      await devices.refetch();
    },
  });
  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-8 text-zinc-100">
      <h1 className="text-2xl font-bold">Settings &amp; devices</h1>
      {allowance.data && (
        <div className="rounded-3xl border border-purple-400/40 bg-purple-950/40 p-5">
          <p className="text-sm text-purple-200">
            Food limit per order · Delivery extra
          </p>
          <p className="mt-1 text-2xl font-bold">
            ₹{allowance.data.foodLimitPaise / 100}
          </p>
          <p>{allowance.data.paid} completed and paid</p>
        </div>
      )}
      <section className="space-y-3 rounded-3xl border border-zinc-700 bg-zinc-900 p-5">
        <h2 className="text-lg font-bold">
          Signed-in sessions {devices.data?.length}
        </h2>
        <p className="text-sm text-zinc-300">
          Each sign-in has a session. A device can appear more than once. Times
          show the latest refresh.
        </p>
        {devices.isPending ? (
          <p role="status">Checking devices…</p>
        ) : devices.isError ? (
          <p role="alert">Couldn’t check devices. Sign in or retry.</p>
        ) : (
          devices.data.map((s, i) => (
            <div className="border-t border-zinc-700 pt-3" key={s.started + i}>
              <strong>{s.label}</strong>
              {s.current && (
                <span className="ml-2 text-purple-300">This session</span>
              )}
              <p className="text-sm text-zinc-300">
                {new Date(s.recent).toLocaleString()}
              </p>
            </div>
          ))
        )}
        <button
          className="min-h-11 rounded-xl border px-4"
          disabled={devices.isFetching}
          onClick={() => void devices.refetch()}
        >
          Refresh
        </button>
        {devices.data?.some((s) => !s.current) && (
          <button
            className="block min-h-11 rounded-xl bg-purple-700 px-4 font-bold"
            disabled={revoke.isPending}
            onClick={() => {
              if (
                window.confirm(
                  "Sign out other sessions? Their current access may take time to expire.",
                )
              )
                revoke.mutate();
            }}
          >
            Sign out other sessions
          </button>
        )}
        <p role="status">
          {revoke.isError
            ? "Sign-out failed. Try again."
            : revoke.isSuccess
              ? "Other sessions signed out. Existing access may take time to expire."
              : ""}
        </p>
      </section>
      <h2 className="text-lg font-bold">Campus rules</h2>
      {usageRules.map(([title, copy]) => (
        <details
          key={title}
          className="rounded-2xl border border-zinc-700 bg-zinc-900 px-4"
        >
          <summary className="cursor-pointer py-4 font-semibold">
            {title}
          </summary>
          <p className="pb-4 leading-relaxed text-zinc-300">{copy}</p>
        </details>
      ))}
      <section className="space-y-2 rounded-2xl border border-zinc-700 p-5 text-sm text-zinc-300">
        <h2 className="font-bold text-white">Privacy and fair use</h2>
        <p>
          CampDeliver uses your verified college account, profile and contact
          details to coordinate orders. Session labels and refresh times help
          you review account access. Order history determines your food limit.
          Recent submission times and cancellation records help prevent abuse.
        </p>
        <p>
          Location helps match nearby requests and track delivery. Only share
          your delivery instructions with your assigned deliverer. Order chat is
          for the buyer and deliverer. Administrators can review disputes and
          support reports.
        </p>
      </section>
    </div>
  );
}
