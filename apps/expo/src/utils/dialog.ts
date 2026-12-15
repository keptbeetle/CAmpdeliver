interface AlertRequest {
  title: string;
  message?: string;
}

interface ConfirmationRequest extends AlertRequest {
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  illustration?: "cancelled" | "pickup" | "pay";
  onConfirm: () => void;
}

export type AppDialog = AlertRequest | ConfirmationRequest;

const pending: AppDialog[] = [];
const listeners = new Set<() => void>();

export function getAppDialog(): AppDialog | null {
  return pending[0] ?? null;
}

export function subscribeToAppDialogs(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function enqueue(dialog: AppDialog) {
  pending.push(dialog);
  if (pending.length === 1) listeners.forEach((listener) => listener());
}

export function resolveAppDialog(dialog: AppDialog, confirmed = false) {
  if (getAppDialog() !== dialog) return;
  pending.shift();
  listeners.forEach((listener) => listener());

  if (confirmed && "onConfirm" in dialog) dialog.onConfirm();
}

export function showAppAlert(title: string, message?: string) {
  enqueue({ title, message });
}

export function confirmAppAction(request: ConfirmationRequest) {
  enqueue({ ...request });
}
