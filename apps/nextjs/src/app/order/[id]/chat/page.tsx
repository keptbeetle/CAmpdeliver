"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useOrderRealtime } from "~/hooks/use-order-realtime";
import { useTRPC } from "~/trpc/react";

interface Draft {
  id: string;
  orderId: string;
  senderId: string;
  message: string;
  state: "sending" | "failed" | "sent";
}

export default function ChatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const orderId = id;
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const { data: profile } = useQuery(trpc.auth.getMyProfile.queryOptions());
  const { data: paymentConfig } = useQuery(trpc.payment.config.queryOptions());
  const { data: messages, isLoading } = useQuery({
    ...trpc.chat.getMessages.queryOptions({ orderId }),
    refetchInterval: paymentConfig?.databaseReady === false ? 3000 : false,
  });
  const { data: orders } = useQuery(trpc.order.myOrders.queryOptions());

  const order = orders?.find((o) => o.id === orderId);
  const isAccepted = order?.status === "ACCEPTED";

  useOrderRealtime(paymentConfig?.databaseReady === true ? orderId : "", {
    onChatUpdate: () => {
      void queryClient.invalidateQueries({
        queryKey: trpc.chat.getMessages.queryKey({ orderId }),
      });
    },
  });

  const active =
    !!order?.delivererId &&
    [
      "ACCEPTED",
      "ITEM_AVAILABLE",
      "PURCHASED",
      "ON_THE_WAY",
      "NEAR_YOU",
    ].includes(order.status);
  const sendMessageMutation = useMutation({
    ...trpc.chat.sendMessage.mutationOptions(),
    scope: { id: "chat:" + orderId },
    networkMode: "always",
    retry: false,
    onSuccess: (saved, input) => {
      setDrafts((current) =>
        current.map((row) =>
          row.id === input.clientMessageId
            ? { ...row, id: saved.id, state: "sent" }
            : row,
        ),
      );
      void queryClient.invalidateQueries({
        queryKey: trpc.chat.getMessages.queryKey({ orderId: input.orderId }),
      });
    },
    onError: (_err, input) => {
      setDrafts((current) =>
        current.map((row) =>
          row.id === input.clientMessageId ? { ...row, state: "failed" } : row,
        ),
      );
    },
  });
  const visibleDrafts = drafts.filter(
    (row) =>
      row.orderId === orderId &&
      row.senderId === profile?.id &&
      !messages?.some((item) => item.id === row.id),
  );

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, drafts]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || !active || !profile) return;
    const id = crypto.randomUUID();
    const text = message.trim();
    setDrafts((current) => [
      { id, orderId, senderId: profile.id, message: text, state: "sending" },
      ...current.filter(
        (row) => !messages?.some((saved) => saved.id === row.id),
      ),
    ]);
    setMessage("");
    sendMessageMutation.mutate({ orderId, message: text, clientMessageId: id });
  };

  if (isLoading || !profile) {
    return (
      <div className="flex h-screen items-center justify-center bg-zinc-950">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-purple-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-zinc-950">
      <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 p-4 shadow-md">
        <div>
          <h1 className="text-lg font-bold text-white">Order Chat</h1>
          <p className="text-xs text-zinc-400">
            Order ID: {orderId.slice(0, 8)}...
          </p>
        </div>
        <button
          onClick={() =>
            router.push(isAccepted ? `/` : `/order/${orderId}/tracker`)
          }
          className="rounded-lg bg-zinc-800 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-700"
        >
          {isAccepted ? "Back to Dashboard" : "Back to Tracker"}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4" ref={scrollRef}>
        <div className="flex min-h-full flex-col-reverse justify-end gap-4">
          {visibleDrafts.map((row) => (
            <div
              key={row.id}
              className="flex max-w-[80%] flex-col self-end rounded-2xl bg-purple-600 p-4 text-sm text-white"
            >
              <span className="break-words">{row.message}</span>
              <span className="text-xs" aria-live="polite">
                {row.state === "sending"
                  ? "Sending…"
                  : row.state === "failed"
                    ? "Not sent"
                    : "Sent"}
              </span>
              {row.state === "failed" && active && (
                <button
                  className="min-h-11 underline"
                  onClick={() => {
                    setDrafts((current) =>
                      current.map((item) =>
                        item.id === row.id
                          ? { ...item, state: "sending" }
                          : item,
                      ),
                    );
                    sendMessageMutation.mutate({
                      orderId,
                      message: row.message,
                      clientMessageId: row.id,
                    });
                  }}
                >
                  Retry send
                </button>
              )}
            </div>
          ))}
          {messages?.map((msg) => {
            const isMe = msg.senderId === profile.id;
            return (
              <div
                key={msg.id}
                className={`flex max-w-[80%] flex-col rounded-2xl p-4 ${
                  isMe
                    ? "self-end rounded-br-none bg-purple-600"
                    : "self-start rounded-bl-none bg-zinc-800"
                }`}
              >
                {!isMe && (
                  <span className="mb-1 text-[10px] font-bold text-zinc-400">
                    {msg.sender.name || "User"}
                  </span>
                )}
                <span className="text-sm text-white">{msg.message}</span>
              </div>
            );
          })}
          {!visibleDrafts.length && (!messages || messages.length === 0) && (
            <div className="flex items-center justify-center py-10">
              <span className="text-sm text-zinc-500">
                No messages yet. Say hello!
              </span>
            </div>
          )}
        </div>
      </div>

      <form
        onSubmit={handleSend}
        className="flex items-center gap-3 border-t border-zinc-800 bg-zinc-900 p-4"
      >
        <input
          type="text"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={1000}
          disabled={!active}
          placeholder={
            active ? "Type a message..." : "This conversation is read-only"
          }
          className="flex-1 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-3 text-white placeholder-zinc-400 focus:border-purple-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!active || !message.trim()}
          className="rounded-xl bg-purple-600 px-6 py-3 font-bold text-white hover:bg-purple-500 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}
