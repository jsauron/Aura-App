import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { POST } from "./app/api/route.js";
// libSQL opens a new connection after each transaction, so ":memory:" would lose data: use a throwaway file.
delete process.env.TURSO_DATABASE_URL;
process.env.AURA_DB = join(mkdtempSync(join(tmpdir(), "aura-")), "test.sqlite");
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
  await call("change", b, { name: "jeanne", reason: "Merci", delta: 5 });
  await call("change", a, { ...change, reason: " " }, 400);
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [{ status: "ok" }] }),
  );
  await call("push", b, { push: "ExpoPushToken[abc123]" });
  await call("change", a, change);
  const [push] = JSON.parse(mock.mock.calls[0].arguments[1].body);
  assert.equal(push.title, "💀 Jeanne vient de vous retirer 20 points d’aura");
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
test("Réactions, recours et défis entre amis", async () => {
  const user = async (name) =>
    (await call("register", "", { name, password: "abcdefgh", face: "🐸" }))
      .token;
  const a = await user("alice"),
    b = await user("bob"),
    c = await user("chloe");
  await call("invite", a, { name: "bob" });
  await call("accept", b, { name: "alice" });
  const gift = { name: "bob", delta: -50, reason: "Retard" };
  await call("change", a, gift);
  const ref = (await call("state", b)).events[0].id;
  const req = { name: "alice", ref };
  await call("react", c, { ...req, emoji: "😂" }, 403);
  await call("react", b, { ...req, emoji: "😂" });
  for (const appealReason of [undefined, "  ", 12, "a".repeat(281)]) {
    await call("appeal", b, { ...req, appealReason }, 400);
  }
  const appealReason = "Le train était en retard.";
  await call("appeal", b, { ...req, appealReason: " " + appealReason + " " });
  assert.equal((await call("state", a)).sent[0].appealReason, appealReason);
  assert.equal((await call("state", a)).sent[0].emoji, "😂");
  await call("react", b, { ...req, emoji: "😡" });
  assert.equal((await call("state", b)).events[0].emoji, "😡");
  assert.equal((await call("state", a)).sent[0].emoji, "😡");
  for (const emoji of ["❤️", "❤", "👩🏾‍💻", "🇫🇷", "1️⃣", "👨‍👩‍👧‍👦", "🫶🏻", "🪩"]) {
    await call("react", b, { ...req, emoji });
    assert.equal((await call("state", a)).sent[0].emoji, emoji);
    assert.equal((await call("state", b)).events[0].emoji, emoji);
  }
  for (const emoji of ["", "1", "ok", "😂😂", "🔥!", "😡\n", ["😂"], null]) {
    await call("react", b, { ...req, emoji }, 400);
  }
  assert.equal((await call("state", a)).sent[0].emoji, "🪩");
  await call("decide", b, { ...req, refund: true }, 403);
  const decision = { name: "bob", ref, refund: true };
  await call("decide", a, decision);
  await call("decide", a, decision, 403);
  const original = (await call("state", b)).events.find((e) => e.id === ref);
  assert.equal(original.appealReason, appealReason);
  assert.equal(original.reason, gift.reason);
  assert.equal((await call("state", b)).me.score, 100);
  await call("change", a, gift);
  const second = (await call("state", b)).events[0].id;
  await call("appeal", b, { ...req, ref: second, appealReason });
  await call("decide", a, { ...decision, ref: second, refund: false });
  await call("appeal", b, { ...req, ref: second, appealReason }, 400);
  const state = await call("challenge", a, {
    name: "bob",
    reason: "Chanter",
    delta: 20,
  });
  const q = { ref: state.quests[0].id, name: "alice" };
  await call("quest", b, { ...q, status: "accepted" });
  await call("quest", b, { ...q, status: "review" });
  await call("quest", b, { ...q, status: "won" }, 403);
  const award = { ...q, name: "bob", status: "won" };
  await call("quest", a, award);
  await call("quest", a, award, 403);
  const final = await call("state", b);
  assert.equal(final.me.score, 70);
  assert.equal(final.weekly.find((w) => w.name === "bob").points, -30);
  assert.equal(Object.values(final.months)[0].count, 4);
  for (let i = 0; i < 4; i++) await call("change", a, { ...gift, delta: -100 });
  for (let i = 0; i < 13; i++) await call("change", a, { ...gift, delta: 100 });
  await call("change", a, { ...gift, delta: 30 });
  assert.equal((await call("state", b)).badges.length, 3);
});

test("Historique privé, accessible uniquement pendant une amitié active", async () => {
  const user = async (name) =>
    (await call("register", "", { name, password: "abcdefgh", face: "🐸" }))
      .token;
  const a = await user("alice_hist"),
    b = await user("bob_hist"),
    c = await user("zoe_hist");
  const target = { name: "bob_hist" };
  const view = (token, status = 200) =>
    call("friendHistory", token, target, status);
  await view("", 401);
  await view(a, 403);
  await view(b, 403);
  await call("invite", a, target);
  await view(a, 403);
  await call("accept", b, { name: "alice_hist" });
  assert.deepEqual((await view(a)).history, {
    ...target,
    score: 100,
    events: [],
  });
  await call("invite", b, { name: "zoe_hist" });
  await call("accept", c, target);
  await call("change", a, { ...target, reason: "Merci", delta: 20 });
  await call("change", c, { ...target, reason: "Secret", delta: -50 });
  const { history } = await view(a);
  assert.equal(history.score, 70);
  assert.deepEqual(
    history.events.map((e) => [e.score, e.delta, e.reason]),
    [
      [70, -50, null],
      [120, 20, "Merci"],
    ],
  );
  assert.ok(!JSON.stringify(history).includes("zoe_hist"));
  assert.ok(!JSON.stringify(history).includes("Secret"));
  assert.equal((await view(c)).history.events[0].reason, "Secret");
  await call("friendHistory", a, { name: "zoe_hist", viewer: b }, 403);
  await call("remove", b, { name: "alice_hist" });
  await view(a, 403);
});

test("Hausse du retrait une seule fois, dans les limites du score", async () => {
  const register = async (name) =>
    (await call("register", "", { name, password: "abcdefgh", face: "🐸" }))
      .token;
  const a = await register("marie"),
    b = await register("paul");
  await call("invite", a, { name: "paul" });
  await call("accept", b, { name: "marie" });
  const debit = (delta) =>
    call("change", a, { name: "paul", reason: "Retard", delta });
  await debit(-20);
  const ref = (await call("state", b)).events[0].id;
  const appeal = { name: "marie", ref, appealReason: "Grève" };
  await call("appeal", b, appeal);
  const decision = {
    name: "paul",
    ref,
    increase: 30,
    reason: "Deuxième retard",
  };
  for (const invalid of [
    { increase: 0 },
    { increase: -1 },
    { increase: 81 },
    { increase: 1.5 },
    { reason: " " },
    { refund: true },
  ])
    await call("decide", a, { ...decision, ...invalid }, 400);
  await call("decide", b, { ...decision, name: "marie" }, 403);
  const sent = (await call("decide", a, decision)).sent[0];
  assert.equal(sent.extraDelta, -30);
  assert.equal(sent.extraReason, decision.reason);
  await call("decide", a, decision, 403);
  const state = await call("state", b);
  assert.equal(state.me.score, 50);
  assert.equal(state.events[0].adjustmentFor, ref);
  assert.equal(state.events[1].decision, "increased");
  await call("appeal", b, { ...appeal, ref: state.events[0].id }, 400);
  for (let i = 0; i < 10; i++) await debit(-100);
  await debit(-20);
  const last = (await call("state", b)).events[0].id;
  await call("appeal", b, { ...appeal, ref: last });
  await call("decide", a, { ...decision, ref: last, increase: 31 }, 400);
  await call("decide", a, { ...decision, ref: last });
  assert.equal((await call("state", b)).me.score, -1000);
});
