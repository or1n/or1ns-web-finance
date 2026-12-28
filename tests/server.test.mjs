// The mounted handler: the write header is required, the demo takes no imports, private folders are not served.

import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const dir = mkdtempSync(join(tmpdir(), "finance-srv-"));
process.env.MSC_DATA_ROOT = dir;
let handler, store;
const server = createServer((req, res) => handler(req, res));
await new Promise((r) => server.listen(0, "127.0.0.1", () => r(undefined)));
const port = /** @type {any} */ (server.address()).port;
process.env.SUITE_PORT = String(port);
({ handler, store } = await import("../server.mjs"));
after(() => { server.close(); store.close(); rmSync(dir, { recursive: true, force: true }); });

const url = (p) => `http://127.0.0.1:${port}${p}`;
const post = (p, body, headers = { "x-finance-app": "1" }) => fetch(url(p), { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

test("a write without the app's header is refused", async () => {
  assert.equal((await post("/api/meta", { profile: "jane-doe" }, {})).status, 403);
});
test("the demo profile is there and takes no imports", async () => {
  const meta = await (await post("/api/meta", { profile: "jane-doe" })).json();
  assert.equal(meta.accounts.length, 2);
  const r = await post("/api/import/commit", { profile: "jane-doe", file: Buffer.from("x").toString("base64") });
  assert.equal(r.status, 409);
  assert.equal((await r.json()).code, "demo");
});
test("a bad profile name and a foreign file answer with a plain reason", async () => {
  assert.equal((await post("/api/meta", { profile: "../x" })).status, 400);
  assert.equal((await post("/api/meta", { profile: "nobody" })).status, 404);
  const r = await post("/api/import/preview", { profile: "main", file: Buffer.from("a,b\n1,2\n").toString("base64") });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).code, "notRabo");
});
test("server code, tests and data are not served", async () => {
  for (const p of ["/server.mjs", "/lib/db.mjs", "/LIB/db.mjs", "/tests/server.test.mjs", "/package.json", "/.gitignore"]) assert.notEqual((await fetch(url(p))).status, 200, p);
  assert.equal((await fetch(url("/"))).status, 200);
});
test("no server code asks the outside world anything", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  for (const f of ["server.mjs", ...readdirSync(join(root, "lib")).map((n) => "lib/" + n)]) assert.doesNotMatch(readFileSync(join(root, f), "utf8"), /\bfetch\(|node:https|https?:\/\/(?!localhost|x")/, f);
});
test("payslips: the demo profile reads no inbox, an own profile previews it", async () => {
  assert.equal((await post("/api/payslips/preview", { profile: "jane-doe" })).status, 409);
  const r = await post("/api/payslips/preview", { profile: "main" });
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).items, []);
  assert.equal((await post("/api/payslips/preview", { profile: "main", files: [] })).status, 400);
});
