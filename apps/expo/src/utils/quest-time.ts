export function questRemaining(
  expiresAtMs: number,
  serverNowMs: number,
  receivedAt: number,
  now: number,
) {
  if (!Number.isFinite(expiresAtMs) || !Number.isFinite(serverNowMs))
    return null;
  const seconds = Math.max(
    0,
    Math.ceil(
      (expiresAtMs - serverNowMs - Math.max(0, now - receivedAt)) / 1000,
    ),
  );
  return {
    seconds,
    label: seconds
      ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} left`
      : "Expired",
  };
}
