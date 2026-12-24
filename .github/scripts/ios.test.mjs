import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GET } from "../../back/app/api/compatibility/route.js";
import { checkBackend, checkTarget, checkConfig } from "./ios.mjs";

const app = JSON.parse(
  readFileSync(new URL("../../front/app.json", import.meta.url)),
).expo;
const env = {
  EXPO_PUBLIC_API_URL: "https://aura-api-eight-murex.vercel.app/api",
  EXPO_PUBLIC_GIPHY_API_KEY: "test",
};
const channel = {
  id: "production-id",
  name: "production",
  isPaused: false,
  updateBranches: [{ name: "production", id: "branch-id" }],
  branchMapping: JSON.stringify({
    version: 0,
    data: [{ branchId: "branch-id", branchMappingLogic: "true" }],
  }),
};
const build = {
  app: { id: app.extra.eas.projectId },
  appIdentifier: app.ios.bundleIdentifier,
  platform: "IOS",
  status: "FINISHED",
  distribution: "STORE",
  buildProfile: "production",
  updateChannel: { id: channel.id, name: channel.name },
  runtime: { version: "runtime-6" },
  appBuildVersion: "6",
};

test("Le contrat servi par le backend satisfait le mobile sans authentification", async () => {
  await checkBackend(async (url, options) => {
    assert.equal(url, env.EXPO_PUBLIC_API_URL + "/compatibility");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers, undefined);
    return GET();
  });
});
test("API absente, erreur réseau, faux succès ou contrat incomplet", async () => {
  for (const response of [
    new Response(null, { status: 404 }),
    new Response("<html>"),
    Response.json({}),
    Response.json({ contract: 2, features: ["media"] }),
    Response.json({ contract: 1, features: [] }),
    Response.json({ contract: 1, features: "media" }),
    Response.json({ contract: 1, features: ["media"] }, { status: 503 }),
  ])
    await assert.rejects(checkBackend(async () => response));
  await assert.rejects(
    checkBackend(async () => {
      throw Error("offline");
    }),
  );
});
test("Le bundle utilise le projet Aura, GIPHY et la bonne API", () => {
  checkConfig(app, env);
  assert.throws(() =>
    checkConfig({ ...app, runtimeVersion: { policy: "appVersion" } }, env),
  );
  assert.throws(() =>
    checkConfig(app, { ...env, EXPO_PUBLIC_GIPHY_API_KEY: " " }),
  );
  assert.throws(() =>
    checkConfig(app, { ...env, EXPO_PUBLIC_API_URL: "http://localhost" }),
  );
});
test("Seul le runtime du build de production est accepté", () => {
  checkTarget(build, channel, "runtime-6");
  assert.throws(() => checkTarget(build, channel, "runtime-5"), /TestFlight/);
  for (const invalid of [
    undefined,
    { ...build, runtime: null },
    { ...build, status: "ERRORED" },
    { ...build, app: { id: "other" } },
    { ...build, platform: "ANDROID" },
    { ...build, distribution: "INTERNAL" },
    { ...build, updateChannel: { id: "other", name: "production" } },
  ])
    assert.throws(() => checkTarget(invalid, channel, "runtime-6"));
});
test("Un canal suspendu, réorienté ou en rollout bloque la publication", () => {
  for (const invalid of [
    { ...channel, isPaused: true },
    { ...channel, name: "preview" },
    { ...channel, updateBranches: [] },
    { ...channel, branchMapping: "{}" },
    {
      ...channel,
      branchMapping: channel.branchMapping.replace("true", "false"),
    },
    { ...channel, updateBranches: [{ name: "production", id: "wrong" }] },
  ])
    assert.throws(() => checkTarget(build, invalid, "runtime-6"));
});
