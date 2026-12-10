interface Coordinates {
  latitude: number;
  longitude: number;
}

/** Coalesce GPS samples without losing the last fix inside a rate-limit window. */
export function createLocationPublisher(options: {
  intervalMs: number;
  send: (coordinates: Coordinates) => Promise<void>;
  onError: (error: unknown) => void;
  now?: () => number;
  setTimer?: (
    callback: () => void,
    ms: number,
  ) => ReturnType<typeof setTimeout>;
  clearTimer?: (timer: ReturnType<typeof setTimeout>) => void;
}) {
  const now = options.now ?? Date.now;
  const setTimer = options.setTimer ?? setTimeout;
  const clearTimer = options.clearTimer ?? clearTimeout;
  let latest: Coordinates | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight = false;
  let stopped = false;
  let lastStartedAt = -Infinity;

  function schedule() {
    if (stopped || inFlight || timer !== undefined || !latest) return;
    const delay = Math.max(0, options.intervalMs - (now() - lastStartedAt));
    if (delay > 0) {
      timer = setTimer(() => {
        timer = undefined;
        void flush();
      }, delay);
    } else {
      void flush();
    }
  }

  async function flush() {
    if (stopped || inFlight || !latest) return;
    const coordinates = latest;
    latest = null;
    inFlight = true;
    lastStartedAt = now();
    try {
      await options.send(coordinates);
    } catch (error) {
      options.onError(error);
    } finally {
      inFlight = false;
      schedule();
    }
  }

  return {
    publish(coordinates: Coordinates) {
      if (stopped) return;
      latest = coordinates;
      schedule();
    },
    stop() {
      stopped = true;
      latest = null;
      if (timer !== undefined) clearTimer(timer);
      timer = undefined;
    },
  };
}
