import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const buyer = "buyer@campdeliver.test";
const deliverer = "deliverer@campdeliver.test";

function click(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true }).click();
}

async function login(page: Page, identifier: string, password: string) {
  await page.getByPlaceholder("Email or phone number").fill(identifier);
  await page.getByPlaceholder("Your password").fill(password);
  await click(page, "Sign In");
}

async function start(page: Page, baseURL: string | undefined) {
  if (!baseURL) throw new Error("Expo URL required");
  const origin = new URL(baseURL).origin;
  const calls: string[] = [];
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      url.origin !== origin ||
      url.pathname.startsWith("/api/") ||
      request.method() !== "GET"
    ) {
      calls.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto("/auth");
  await expect(page.getByText("Welcome back")).toBeVisible();
  await expect(page.getByText(/demo/i)).toHaveCount(0);
  return calls;
}

test("the ordinary form keeps demo credentials local and still routes normal sign-in", async ({
  page,
  baseURL,
}) => {
  const calls = await start(page, baseURL);
  await login(page, buyer, "DelivererDemo2!");
  await expect(page.getByText(/password is incorrect/)).toBeVisible();
  await login(page, deliverer, "DelivererDemo2!");
  await expect(page.getByText("Arjun · Deliverer")).toBeVisible();
  await click(page, "Accept quest");
  await click(page, "Cancel demo order");
  await click(page, "Confirm cancellation");
  await click(page, "Restart demo");
  await click(page, "Student support");
  await click(page, "Missing item");
  await expect(page.getByText("Report simulated")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Welcome back")).toBeVisible();
  await expect(page.getByPlaceholder("Your password")).toHaveValue("");
  expect(calls).toEqual([]);

  // The interception above blocks this control request before it leaves the browser.
  await login(page, "ordinary@example.invalid", "BuyerDemo1!");
  await expect
    .poll(() =>
      calls.some((path) => path.includes("auth.signInWithIdentifier")),
    )
    .toBe(true);
});

test("checkout, chat, handover and payment stay in a single disposable session", async ({
  page,
  baseURL,
}) => {
  const calls = await start(page, baseURL);
  await login(page, buyer, "BuyerDemo1!");
  await expect(page.getByText("Maya · Buyer")).toBeVisible();
  for (const action of [
    "Add Paneer wrap",
    "Review cart · ₹65.00",
    "East residence",
    "Place demo order · ₹70.00",
    "Simulate Arjun accepting",
    "Chat with Arjun",
  ]) {
    await click(page, action);
  }
  const message = "Meet at the east gate";
  await page.getByLabel("Demo message", { exact: true }).fill(message);
  await click(page, "Send demo message");
  await click(page, "Back to demo");
  await click(page, "Switch to Arjun · Deliverer");
  await click(page, "Chat with Maya");
  await expect(page.getByText(message)).toBeVisible();
  for (const action of [
    "Back to demo",
    "Confirm availability",
    "Simulate Maya approving",
    "Mark as purchased",
    "Start delivery",
    "Mark as nearby",
  ]) {
    await click(page, action);
  }
  const code = page.getByLabel("Demo code", { exact: true });
  await code.fill("0000");
  await click(page, "Verify demo code");
  await expect(page.getByText(/code didn’t match/)).toBeVisible();
  await code.fill("4821");
  await click(page, "Verify demo code");
  await click(page, "Confirm simulated cash");
  await expect(
    page.getByText("Delivery complete", { exact: true }),
  ).toBeVisible();
  await click(page, "Exit demo");
  await expect(page.getByPlaceholder("Email or phone number")).toHaveValue("");
  await login(page, buyer, "BuyerDemo1!");
  await expect(page.getByText("Add an item to continue")).toBeVisible();
  const storage = JSON.stringify(
    await page.context().storageState({ indexedDB: true }),
  );
  for (const value of [message, buyer, "BuyerDemo1!", "access_token"])
    expect(storage).not.toContain(value);
  await page.goto("/orders/00000000-0000-4000-8000-000000000001/status");
  await expect(page.getByText("Welcome back")).toBeVisible();
  expect(calls).toEqual([]);
});
