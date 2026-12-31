type State = "ok" | "slow" | "unreachable";
let state: State = "ok";
const slowRequests = new Set<AbortController>();
let unreachable = false;

function report() {
  publish(unreachable ? "unreachable" : slowRequests.size > 0 ? "slow" : "ok");
}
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
    slowRequests.add(controller);
    report();
  }, 4000);
  const timeout = setTimeout(abort, init?.method === "POST" ? 25000 : 12000);
  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    if (!init?.signal?.aborted) unreachable = response.status >= 500;
    return response;
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    unreachable = true;
    throw new Error(
      "Couldn’t reach CampDeliver. Check your connection, then refresh.",
    );
  } finally {
    clearTimeout(slow);
    slowRequests.delete(controller);
    report();
    clearTimeout(timeout);
    init?.signal?.removeEventListener("abort", abort);
  }
}
