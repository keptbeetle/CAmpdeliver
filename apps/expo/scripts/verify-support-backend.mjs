import { setTimeout as delay } from "node:timers/promises";

// The production alias can still serve the previous deployment after a merge.
// Verify the actual support route without creating an account or sending a message.
const origin = new URL(process.env.EXPO_PUBLIC_API_URL);
const url = new URL("/api/trpc/support.unread", origin);
url.searchParams.set("batch", "1");
url.searchParams.set("input", JSON.stringify({ 0: { json: null } }));
const attempts = process.env.GITHUB_REF === "refs/heads/main" ? 36 : 3;
for (let attempt = 1; attempt <= attempts; attempt++) {
  try {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: { "x-trpc-source": "expo-react" },
    });
    const expected = process.env.EXPECTED_BACKEND_SHA;
    if (expected && response.headers.get("x-campdeliver-revision") !== expected)
      throw new Error("Backend revision does not match " + expected);
    const error = (await response.json())[0]?.error?.json?.data;
    if (
      response.status === 401 &&
      error?.code === "UNAUTHORIZED" &&
      error.path === "support.unread"
    ) {
      console.log("Verified the protected support route on " + origin.origin);
      break;
    }
    throw new Error(
      "Unexpected support response (HTTP " + response.status + ")",
    );
  } catch (error) {
    if (attempt === attempts) throw error;
    console.warn("Waiting for Bao support on " + origin.origin);
    await delay(10000);
  }
}
