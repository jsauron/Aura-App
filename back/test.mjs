import test from "node:test";
import assert from "node:assert/strict";
import { POST } from "./app/api/route.js";
process.env.AURA_DB = ":memory:";
async function call(action, authorization = "", params = {}, status = 200) {
  const req = new Request("http://localhost/api", {
    method: "POST",
    headers: { authorization },
    body: JSON.stringify({ action, ...params }),
  });
  const res = await POST(req);
  const value = await res.json();
  assert.equal(res.status, status, action + " " + value.error);
  return value;
}
test("Cercle, limites, historique et notification", async (t) => {
  const profile = { name: "jeanne", password: "abcdefgh", face: "🦊" };
  const a = (await call("register", "", profile)).token;
  const b = (await call("register", "", { ...profile, name: "lou" })).token;
  await call("login", "", { ...profile, password: "incorrect" }, 400);
  const change = { name: "lou", reason: "Dernière frite volée", delta: -20 };
  await call("invite", a, change);
  await call("change", a, change, 403);
  await call("accept", b, { name: "jeanne" });
  await call("change", a, { ...change, reason: " " }, 400);
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [{ status: "ok" }] }),
  );
  await call("push", b, { push: "ExpoPushToken[abc123]" });
  await call("change", a, change);
  const [push] = JSON.parse(mock.mock.calls[0].arguments[1].body);
  assert.equal(push.title, "Oh non, Jeanne vous a retiré 20 points d’aura");
  assert.equal(push.body, change.reason);
  const state = await call("state", b);
  assert.equal(state.me.score, 80);
  assert.equal(state.events[0].reason, change.reason);
  for (let i = 0; i < 10; i++)
    await call("change", a, { ...change, delta: -100 });
  await call("change", a, { ...change, delta: -80 });
  await call("change", a, change, 400);
  assert.equal((await call("state", b)).me.score, -1000);
  await call("change", a, { ...change, delta: 50 });
  assert.equal((await call("state", b)).me.score, -950);
  await call("remove", b, { name: "jeanne" });
  await call("change", a, change, 403);
  await call("logout", a);
  await call("state", a, {}, 401);
});
