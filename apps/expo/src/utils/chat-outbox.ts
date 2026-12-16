export interface Row {
  id: string;
  senderId: string;
  orderId?: string | null;
  message: string;
  createdAt: Date;
  kind?: "message" | "report" | "feedback" | "reply";
  sender?: { name: string | null };
  delivery?: "sending" | "failed" | "sent";
}

export function mergeChat(
  server: readonly Row[],
  local: readonly Row[],
): Row[] {
  const ids = new Set(server.map((row) => row.id));
  return [...local.filter((row) => !ids.has(row.id)), ...server];
}

export function reconcileChat(
  local: Row[],
  draft: Row,
  confirmed?: Row,
): Row[] {
  return local.map((row) =>
    row.id !== draft.id
      ? row
      : confirmed
        ? { ...confirmed, delivery: "sent" }
        : { ...draft, delivery: "failed" },
  );
}
