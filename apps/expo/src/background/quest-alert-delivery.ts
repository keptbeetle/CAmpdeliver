export interface QuestAlert {
  orderId: string;
  canteenId: string;
  canteenName: string;
  deliveryFeePaise: number;
  expiresAtMs: number;
}

const RETENTION_MS = 2 * 60 * 60 * 1000;

interface AlertDeliveryDependencies {
  read(userId: string): Promise<string | null>;
  write(userId: string, ledger: string): Promise<void>;
  schedule(userId: string, alert: QuestAlert): Promise<void>;
  now(): number;
}

export const questLedgerKey = (userId: string) =>
  `campdeliver.quest-alerts.v2.${userId}`;

export function parseLedger(
  raw: string | null,
  now: number,
): Record<string, number> {
  if (!raw) return {};
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === "number" &&
        Number.isFinite(entry[1]) &&
        entry[1] > now - RETENTION_MS,
    ),
  );
}

export function createQuestAlertDelivery(deps: AlertDeliveryDependencies) {
  // Serialize read/schedule/write across push, entry and foreground callbacks.
  let queue: Promise<unknown> = Promise.resolve();
  return (userId: string, alert: QuestAlert): Promise<boolean> => {
    const delivery = queue.then(async () => {
      if (deps.now() >= alert.expiresAtMs) return false;
      const ledger = parseLedger(await deps.read(userId), deps.now());
      if (
        ledger[alert.orderId] !== undefined ||
        deps.now() >= alert.expiresAtMs
      ) {
        return false;
      }
      await deps.schedule(userId, alert);
      ledger[alert.orderId] = deps.now();
      await deps.write(userId, JSON.stringify(ledger));
      return true;
    });
    queue = delivery.catch(() => undefined);
    return delivery;
  };
}
