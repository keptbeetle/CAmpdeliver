import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const { addDialerQuery } = require("../plugins/with-dialer-queries.cjs");

test("declares the tel VIEW query used by React Native canOpenURL", () => {
  const result = addDialerQuery({ manifest: {} });
  const intent = result.manifest.queries[0].intent[0];
  assert.equal(
    intent.action[0].$["android:name"],
    "android.intent.action.VIEW",
  );
  assert.equal(intent.data[0].$["android:scheme"], "tel");
  assert.equal(result.manifest["uses-permission"], undefined);
});

test("preserves other queries and remains idempotent", () => {
  const https = {
    intent: [
      {
        action: [{ $: { "android:name": "android.intent.action.VIEW" } }],
        data: [{ $: { "android:scheme": "https" } }],
      },
    ],
  };
  const result = addDialerQuery({ manifest: { queries: [https] } });
  addDialerQuery(result);
  assert.equal(result.manifest.queries.length, 2);
  assert.deepEqual(result.manifest.queries[0], https);
});

test("a DIAL-only declaration does not incorrectly satisfy a VIEW query", () => {
  const result = addDialerQuery({
    manifest: {
      queries: [
        {
          intent: [
            {
              action: [{ $: { "android:name": "android.intent.action.DIAL" } }],
              data: [{ $: { "android:scheme": "tel" } }],
            },
          ],
        },
      ],
    },
  });
  assert.equal(result.manifest.queries.length, 2);
});
