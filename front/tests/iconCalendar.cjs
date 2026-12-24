/* global __dirname */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  ts = require("typescript");
const api = {};
new Function(
  "exports",
  ts.transpile(fs.readFileSync(__dirname + "/../iconCalendar.ts", "utf8"), {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  }),
)(api);
const { desiredIcon, holidayIcon } = api;
test("Fêtes 2026–2027 aux minuits locaux", () => {
  for (const [date, expected] of [
    ["2026-12-23T23:59:59", null],
    ["2026-12-24T00:00:00", "Noel"],
    ["2026-12-30T23:59:59", "Noel"],
    ["2026-12-31T00:00:00", "Reveillon"],
    ["2027-01-01T23:59:59", "Reveillon"],
    ["2027-01-02T00:00:00", null],
    ["2027-12-25T12:00:00", null],
  ])
    assert.equal(holidayIcon(new Date(date)), expected);
});
test("Retour au bon palier et respect de la désactivation", () => {
  const xmas = new Date(2026, 11, 25),
    end = new Date(2027, 0, 2);
  for (const [n, icon] of [
    [-999, "Night"],
    [-100, "Ruby"],
    [0, "Mist"],
    [50, null],
    [250, "Nova"],
    [502, "Mint"],
    [900, "Sun"],
  ]) {
    assert.equal(desiredIcon(xmas, n, true, icon), "Noel");
    assert.equal(desiredIcon(end, n, true, "Reveillon"), icon);
    assert.equal(desiredIcon(end, n, true, "Noel"), icon);
    assert.equal(desiredIcon(xmas, n, false, "Mist"), "Mist");
    assert.equal(desiredIcon(xmas, n, false, "Noel"), icon);
  }
});
