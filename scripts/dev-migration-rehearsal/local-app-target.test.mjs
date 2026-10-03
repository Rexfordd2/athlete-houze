import assert from "node:assert/strict";
import test from "node:test";
import { assertLocalAppAdminUrl } from "./local-app-target.mjs";

test("accepts only the dedicated loopback application database", () => {
  const url = assertLocalAppAdminUrl(
    "postgres://postgres:local-only@127.0.0.1:55440/athlete_houze_transfer_dev",
  );
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/athlete_houze_transfer_dev");
});

test("refuses hosted, renamed, and query-string targets", () => {
  assert.throws(() =>
    assertLocalAppAdminUrl(
      "postgres://postgres:local-only@db.example.invalid:55440/athlete_houze_transfer_dev",
    ),
  );
  assert.throws(() =>
    assertLocalAppAdminUrl(
      "postgres://postgres:local-only@127.0.0.1:55440/postgres",
    ),
  );
  assert.throws(() =>
    assertLocalAppAdminUrl(
      "postgres://postgres:local-only@127.0.0.1:55440/athlete_houze_transfer_dev?sslmode=require",
    ),
  );
});
