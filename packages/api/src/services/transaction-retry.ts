function isRetryableTransactionError(error: unknown) {
  const seen = new Set<unknown>();
  let current = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    if (
      "code" in current &&
      (current.code === "40P01" || current.code === "40001")
    )
      return true;
    current = "cause" in current ? current.cause : null;
  }
  return false;
}

/** Retry the entire rolled-back transaction, never an individual SQL statement. */
export async function retryTransaction<T>(
  operation: () => Promise<T>,
  wait = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= 2 || !isRetryableTransactionError(error)) throw error;
      await wait(50 * 2 ** attempt);
    }
  }
}
