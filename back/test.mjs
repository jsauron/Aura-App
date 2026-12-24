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
  assert.equal(push.title, "💀 −20 d’aura · @jeanne te sanctionne");
  assert.equal(push.body, "« " + change.reason + " »");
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
    { increase: 981 },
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

test("Feed commun, réactions, commentaires, défis et retrait des accès", async () => {
  const register = async (name) =>
    (await call("register", "", { name, password: "abcdefgh", face: "🐸" }))
      .token;
  const a = await register("anna"),
    b = await register("bruno"),
    c = await register("clara");
  const link = async (token, name, other, from) => {
    await call("invite", token, { name });
    await call("accept", other, { name: from });
  };
  await link(a, "bruno", b, "anna");
  await link(c, "anna", a, "clara");
  const event = await call("change", a, {
    name: "bruno",
    reason: "Retard",
    delta: -100,
  });
  const ref = event.feed[0].id;
  assert.deepEqual(event.feed[0].milestones, ["✦ Neutre"]);
  assert.equal((await call("state", c)).feed.length, 0);
  await call("comment", c, { ref, body: "Non" }, 403);
  await call("invite", c, { name: "bruno" });
  await call("feedReact", c, { ref, emoji: "😂" }, 403);
  await call("accept", b, { name: "clara" });
  await call("comment", c, { ref, body: " " }, 400);
  await call("comment", c, { ref, body: "x".repeat(281) }, 400);
  await call("comment", c, { ref, body: " Bravo ! " });
  await call("feedReact", c, { ref, emoji: "😂" });
  await call("feedReact", c, { ref, emoji: "❤️" });
  const eid = (await call("state", b)).events[0].id;
  await call("react", b, { name: "anna", ref: eid, emoji: "❤️" });
  const post = (await call("state", a)).feed[0];
  assert.equal(post.comments[0].body, "Bravo !");
  assert.equal(post.comments[0].name, "clara");
  assert.deepEqual(
    post.reactions.map((r) => r.emoji),
    ["❤️", "❤️"],
  );
  assert.equal(
    (await call("feedReact", b, { ref, emoji: "😡" })).events[0].emoji,
    "😡",
  );
  await call("appeal", b, { name: "anna", ref: eid, appealReason: "Métro" });
  await call("decide", a, { name: "bruno", ref: eid, refund: true });
  for (const delta of [0, 1.5, 101])
    await call("challenge", a, { name: "bruno", delta, reason: "Course" }, 400);
  const q = await call("challenge", a, {
    name: "bruno",
    delta: 37,
    reason: "Course",
  });
  for (const status of ["accepted", "review"])
    await call("quest", b, { name: "anna", ref: q.quests[0].id, status });
  await call("quest", a, { name: "bruno", ref: q.quests[0].id, status: "won" });
  const feed = (await call("state", c)).feed;
  assert.deepEqual(
    feed.map((p) => p.kind),
    ["won", "challenge", "returned", "appeal", "change"],
  );
  assert.equal(feed[0].amount, 37);
  assert.equal(feed[0].canAppeal, 1);
  assert.equal(feed[1].canAppeal, 0);
  await call("remove", a, { name: "clara" });
  assert.deepEqual((await call("state", c)).feed, []);
  await call("comment", c, { ref, body: "Non" }, 403);
  await call("feedReact", c, { ref, emoji: "😂" }, 403);
});

test("Notifications par session, test ciblé, arrêt et échec Expo", async (t) => {
  const user = { name: "testpush", face: "🐼", password: "abcdefgh" };
  const a = (await call("register", "", user)).token;
  const b = (await call("login", "", user)).token;
  const sent = [];
  const mock = t.mock.method(globalThis, "fetch", async (url, req) => {
    sent.push(JSON.parse(req.body));
    return Response.json({ data: [{ status: "ok" }] });
  });
  const first = "ExpoPushToken[device01]",
    second = "ExpoPushToken[device02]";
  assert.equal((await call("state", a)).pushEnabled, false);
  await call("push", b, { push: second });
  const on = await call("push", a, { push: first, test: true });
  assert.equal(on.pushEnabled, true);
  assert.equal(on.testAccepted, true);
  assert.deepEqual(
    sent[0].map((t) => t.to),
    [first],
  );
  await call("push", a, { push: first, test: true });
  assert.equal(sent.length, 1);
  assert.equal((await call("push", a, { push: null })).pushEnabled, false);
  assert.equal((await call("state", b)).pushEnabled, true);
  assert.equal(sent.length, 1);
  mock.mock.mockImplementation(async () =>
    Response.json({ data: [{ status: "error" }] }),
  );
  assert.equal(
    (await call("push", a, { push: first, test: true })).testAccepted,
    false,
  );
  await call("push", b, { push: first });
  assert.equal((await call("state", a)).pushEnabled, false);
  await call("push", a, { push: "invalid" }, 400);
});

test("Montants personnalisés, notifications et contestation à 1 000 points", async (t) => {
  const register = async (name) =>
    (await call("register", "", { name, password: "abcdefgh", face: "🐯" }))
      .token;
  const a = await register("nina"),
    b = await register("eli");
  await call("invite", a, { name: "eli" });
  const accepted = await call("accept", b, { name: "nina" });
  assert.equal(accepted.maxChange, 1000);
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [{ status: "ok" }] }),
  );
  await call("push", b, { push: "ExpoPushToken[testing123]" });
  const vote = (delta, status = 200) =>
    call("change", a, { name: "eli", delta, reason: "Un geste" }, status);
  for (const n of [0, 1.5, -1001, 1001, "37", 1000]) await vote(n, 400);
  assert.equal(mock.mock.calls.length, 0);
  await vote(-100);
  await vote(1000);
  await vote(1, 400);
  await vote(-1000);
  await vote(500);
  await vote(-800);
  const titles = mock.mock.calls.map(
    (c) => JSON.parse(c.arguments[1].body)[0].title,
  );
  assert.deepEqual(
    titles.map((v) => v.split(" ")[0]),
    ["💀", "👑", "🌑", "🚀", "☢️"],
  );
  const ref = (await call("state", b)).events[0].id;
  await call("appeal", b, { name: "nina", ref, appealReason: "Pourquoi ?" });
  const decision = { name: "eli", ref, reason: "Deuxième geste" };
  await call("decide", a, { ...decision, increase: 201 }, 400);
  await call("decide", a, { ...decision, increase: 200 });
  assert.equal((await call("state", b)).me.score, -500);
  await vote(-500);
  await vote(-1, 400);
  await vote(37);
  assert.equal((await call("state", b)).me.score, -963);
});

test("Contestation du cercle : ami commun, motif, autorité et verdict unique", async (t) => {
  const register = async (name) =>
    (await call("register", "", { name, password: "abcdefgh", face: "🦊" }))
      .token;
  const a = await register("alice2"),
    b = await register("bob2"),
    c = await register("cleo");
  const link = async (token, name, other, from) => {
    await call("invite", token, { name });
    await call("accept", other, { name: from });
  };
  await link(a, "bob2", b, "alice2");
  await link(c, "alice2", a, "cleo");
  const change = async (delta) =>
    (await call("change", a, { name: "bob2", delta, reason: "Le gâteau" }))
      .feed[0];
  const vote = await change(25);
  const appeal = { ref: vote.id, appealReason: "  Il en reste  " };
  await call("circleAppeal", c, appeal, 403);
  await link(c, "bob2", b, "cleo");
  for (const participant of [a, b])
    await call("circleAppeal", participant, appeal, 403);
  for (const appealReason of ["  ", "x".repeat(281), null])
    await call("circleAppeal", c, { ...appeal, appealReason }, 400);
  assert.equal((await call("state", c)).feed[0].canAppeal, 1);
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [{ status: "ok" }] }),
  );
  await call("push", a, { push: "ExpoPushToken[alice123]" });
  await call("push", b, { push: "ExpoPushToken[bob123]" });
  const opened = await call("circleAppeal", c, appeal);
  assert.equal(mock.mock.calls.length, 2);
  assert.equal(opened.feed[1].decision, "pending");
  assert.equal(opened.feed[1].canAppeal, 0);
  assert.equal(opened.feed[0].kind, "circleAppeal");
  await call("circleAppeal", c, appeal, 403);
  const sent = (await call("state", a)).sent[0];
  assert.equal(sent.challenger, "cleo");
  assert.equal(sent.appealReason, "Il en reste");
  assert.equal((await call("state", b)).me.score, 125);
  const verdict = { name: "bob2", ref: sent.id, refund: true };
  await call("decide", c, verdict, 403);
  await call("decide", a, { ...verdict, increase: 25 }, 400);
  await call("decide", a, verdict);
  await call("decide", a, verdict, 403);
  const result = await call("state", b);
  assert.equal(result.me.score, 100);
  assert.equal(result.events[0].revoked, 1);
  await call(
    "appeal",
    b,
    { name: "alice2", ref: result.events[0].id, appealReason: "encore" },
    400,
  );
  await call("circleAppeal", c, { ...appeal, ref: result.feed[0].id }, 403);
  const debit = await change(-15);
  await call("circleAppeal", c, { ...appeal, ref: debit.id });
  const event = (await call("state", b)).events[0];
  assert.equal(event.challenger, "cleo");
  await call("decide", a, { ...verdict, ref: event.id });
  assert.equal((await call("state", b)).me.score, 100);
  const stale = await change(20);
  await call("remove", b, { name: "alice2" });
  await call("circleAppeal", c, { ...appeal, ref: stale.id }, 403);
});

test("Réactions sur les commentaires texte et GIF, indépendantes du post", async () => {
  const register = async (name) =>
    (await call("register", "", { name, password: "abcdefgh", face: "🦊" }))
      .token;
  const a = await register("olivia"),
    b = await register("louise"),
    c = await register("iris");
  const link = async (token, name, other, from) => {
    await call("invite", token, { name });
    await call("accept", other, { name: from });
  };
  await link(a, "louise", b, "olivia");
  const post = async () =>
    (await call("change", a, { name: "louise", delta: 5, reason: "Bravo" }))
      .feed[0].id;
  const other = await post(),
    ref = await post();
  await call("comment", a, { ref, body: "Pas mal" });
  const comments = (
    await call("comment", b, { ref, body: "[GIF GIPHY abc123]" })
  ).feed[0].comments;
  assert.deepEqual(comments[0].reactions, []);
  const commentId = comments[1].commentId;
  const request = { ref, commentId, emoji: "😂" };
  await call("commentReact", c, request, 403);
  await link(c, "louise", b, "iris");
  await link(c, "olivia", a, "iris");
  await call("commentReact", c, { ...request, ref: other }, 403);
  await call("commentReact", c, { ...request, commentId: 99999 }, 403);
  for (const emoji of ["ok", "", "😂😂", undefined, 42])
    await call("commentReact", c, { ...request, emoji }, 400);
  await call("commentReact", c, request);
  await call("commentReact", c, request);
  await call("commentReact", a, request);
  const two = (await call("state", b)).feed[0];
  assert.equal(two.comments[1].reactions.length, 2);
  assert.deepEqual(two.comments[0].reactions, []);
  assert.deepEqual(two.reactions, []);
  await call("commentReact", c, { ...request, emoji: "👩🏽‍💻" });
  await call("commentReact", a, { ...request, emoji: null });
  const changed = (
    await call("commentReact", b, {
      ...request,
      commentId: comments[0].commentId,
      emoji: "😡",
    })
  ).feed[0];
  assert.deepEqual(changed.comments[1].reactions, [
    { name: "iris", emoji: "👩🏽‍💻" },
  ]);
  assert.deepEqual(changed.comments[0].reactions, [
    { name: "louise", emoji: "😡" },
  ]);
  await call("remove", a, { name: "iris" });
  await call("commentReact", c, request, 403);
});

test("Médias privés sur les points et les commentaires", async () => {
  const sharp = (await import("sharp")).default;
  const photo = (
    await sharp({
      create: { width: 20, height: 15, channels: 3, background: "red" },
    })
      .jpeg()
      .toBuffer()
  ).toString("base64");
  const register = async (name) =>
    (await call("register", "", { name, password: "abcdefgh", face: "🦊" }))
      .token;
  const a = await register("media_a"),
    b = await register("media_b"),
    c = await register("media_c");
  await call("invite", a, { name: "media_b" });
  await call("accept", b, { name: "media_a" });
  const change = { name: "media_b", reason: "Bravo", delta: 25 };
  for (const media of [
    { gif: "https://test" },
    { photo: "/9j/bad" },
    { gif: "abc", photo },
  ])
    await call("change", a, { ...change, media }, 400);
  await call("change", a, { ...change, reason: "", media: { photo } }, 400);
  const post = (await call("change", a, { ...change, media: { photo } }))
    .feed[0];
  assert.match(post.media, /^photo:\d+$/);
  const state = await call("state", b);
  assert.equal(state.me.score, 125);
  assert.equal(state.events[0].media, post.media);
  assert.equal(
    (await call("friendHistory", a, { name: "media_b" })).history.events[0]
      .media,
    post.media,
  );
  const result = await call("comment", b, {
    ref: post.id,
    body: "",
    media: { photo },
  });
  const comment = result.feed[0].comments[0];
  assert.notEqual(comment.media, post.media);
  for (const media of [post.media, comment.media]) {
    const ref = Number(media.split(":")[1]);
    assert.match((await call("photo", a, { ref })).photo, /^\/9j/);
    await call("photo", c, { ref }, 403);
    await call("photo", "", { ref }, 401);
  }
  // Un ami commun perd aussi l’accès aux fichiers déjà référencés.
  for (const [token, name] of [
    [a, "media_a"],
    [b, "media_b"],
  ]) {
    await call("invite", c, { name });
    await call("accept", token, { name: "media_c" });
  }
  const refs = [post.media, comment.media].map((m) => Number(m.split(":")[1]));
  for (const ref of refs) await call("photo", c, { ref });
  await call("remove", c, { name: "media_b" });
  for (const ref of refs) await call("photo", c, { ref }, 403);
  const gif = await call("change", a, {
    ...change,
    delta: -10,
    media: { gif: "Ab_123" },
  });
  assert.equal(gif.feed[0].media, "Ab_123");
  assert.equal(gif.feed[0].body, "Bravo");
});

test("Compatibilité publique sans session ni données utilisateur", async () => {
  const { GET } = await import("./app/api/compatibility/route.js");
  const res = await GET();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(await res.json(), { contract: 1, features: ["media"] });
});
