import { setTimeout as delay } from "node:timers/promises";

// The production alias can still serve the previous deployment after a merge.
// Verify private data stays protected without creating accounts or records.
const origin = new URL(process.env.EXPO_PUBLIC_API_URL);
const paths = [
  ["support.unread", null],
  ["canteen.listActive", null],
  ["landmark.list", null],
  ["menu.listByCanteen", { canteenId: "00000000-0000-4000-8000-000000000001" }],
  ["order.myOrders", null],
  ["order.availableQuests", null],
];
const url = new URL(
  "/api/trpc/" + paths.map(([path]) => path).join(","),
  origin,
);
url.searchParams.set("batch", "1");
url.searchParams.set(
  "input",
  JSON.stringify(Object.fromEntries(paths.map(([, json], i) => [i, { json }]))),
);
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
    const results = await response.json();
    if (
      response.status === 401 &&
      Array.isArray(results) &&
      results.length === paths.length &&
      results.every((result, i) => {
        const error = result?.error?.json?.data;
        return error?.code === "UNAUTHORIZED" && error.path === paths[i][0];
      })
    ) {
      console.log(
        "Verified private catalogue, orders, quests and support on " +
          origin.origin,
      );
      break;
    }
    throw new Error(
      "Unexpected protected backend response (HTTP " + response.status + ")",
    );
  } catch (error) {
    if (attempt === attempts) throw error;
    console.warn("Waiting for Bao support on " + origin.origin);
    await delay(10000);
  }
}
