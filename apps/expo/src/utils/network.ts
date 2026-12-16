type State = "ok" | "slow" | "unreachable";
let state: State = "ok";
const listeners = new Set<() => void>();
export const networkState = () => state;
export function observeNetwork(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function publish(next: State) {
  if (next === state) return;
  state = next;
  for (const listener of listeners) listener();
}

// Bound stalled transports for mounted screens and headless location checks.
// A timed-out write may already have reached the server. Never replay it here.
export async function apiFetch(
  input: Parameters<typeof fetch>[0],
  init?: RequestInit,
) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (init?.signal?.aborted) abort();
  init?.signal?.addEventListener("abort", abort);
  const slow = setTimeout(() => {
    if (state === "ok") publish("slow");
  }, 4000);
  const timeout = setTimeout(abort, init?.method === "POST" ? 25000 : 12000);
  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    publish(response.status >= 500 ? "unreachable" : "ok");
    return response;
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    publish("unreachable");
    throw new Error(
      "Couldn’t reach CampDeliver. Check your connection, then refresh.",
    );
  } finally {
    clearTimeout(slow);
    clearTimeout(timeout);
    init?.signal?.removeEventListener("abort", abort);
  }
}
