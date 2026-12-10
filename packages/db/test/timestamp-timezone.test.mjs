import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

const schemaUrl = new URL("../src/schema.ts", import.meta.url).href;
for (const timezone of ["UTC", "Asia/Kolkata", "America/Los_Angeles"]) {
  test(`legacy UTC timestamps decode and serialize consistently in ${timezone}`, () => {
    const script = `
      import assert from 'node:assert/strict';
      import * as schema from ${JSON.stringify(schemaUrl)};
      for (const name of ['profiles','canteens','landmarks','menuItems','orders','walletTransactions','chatMessages']) {
        for (const key of ['createdAt','updatedAt']) {
          const column = schema[name][key];
          if (!column) continue;
          assert.equal(column.getSQLType(), 'timestamp');
          const instant = column.mapFromDriverValue('2026-12-09 11:55:30.123');
          assert.equal(instant.toISOString(), '2026-12-09T11:55:30.123Z');
          assert.equal(column.mapToDriverValue(instant), '2026-12-09T11:55:30.123Z');
        }
      }
      assert.equal(schema.orders.acceptedAt.getSQLType(), 'timestamp with time zone');
      assert.equal(schema.orders.acceptedAt.mapFromDriverValue('2026-12-09 17:25:30.123+05:30').toISOString(), '2026-12-09T11:55:30.123Z');
    `;
    const result = spawnSync(
      process.execPath,
      ["--experimental-strip-types", "--input-type=module", "-e", script],
      {
        encoding: "utf8",
        env: { ...process.env, TZ: timezone },
      },
    );
    assert.equal(result.status, 0, result.stderr);
  });
}
