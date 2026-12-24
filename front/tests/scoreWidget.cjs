/* global __dirname */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const dir = fs.mkdtempSync(
  path.join(require("node:os").tmpdir(), "aura-widget-"),
);
const registry = path.join(dir, "registry.json");
const config = path.join(dir, "config.json");
const bundle = process.env.AURA_WIDGET_RUNTIME || path.join(dir, "widget.js");
function build(script, ...args) {
  execFileSync(
    process.execPath,
    [
      path.join(root, "node_modules/expo-widgets/scripts", script),
      root,
      "ios",
      ...args,
    ],
    { cwd: root, env: { ...process.env, CI: "1", EXPO_OFFLINE: "1" } },
  );
}
const widgets = require("../app.json").expo.plugins.find(
  (p) => p[0] === "expo-widgets",
)[1].widgets;
fs.writeFileSync(
  config,
  JSON.stringify({
    widgets: widgets.map((w) => ({
      name: w.name,
      initialLayout: w.ios.initialLayout,
    })),
  }),
);
build("build-layout-registry.mjs", registry, config);
if (!process.env.AURA_WIDGET_RUNTIME) build("build-bundle.mjs", bundle);
const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(bundle, "utf8"), ctx);
const widget = JSON.parse(fs.readFileSync(registry, "utf8")).widgets.AuraScore;
vm.runInContext("globalThis.__expoWidgetLayout=" + widget.layout, ctx);
const families = ["systemSmall", "systemMedium", "systemLarge"];
for (const family of families)
  test("Étoile polaire " + family, () => {
    for (const mode of ["fullColor", "accented", "vibrant"]) {
      for (const score of [-1000, -750, -1, 0, 1, 250, 500, 728, 750, 1000]) {
        const viewer = "jeanne";
        const snapshot = {
          score: String(score),
          title: "Niveau",
          recent: [{ name: "hassene", delta: -31 }],
          pulse: true,
          viewer,
          rank: "2e sur 8",
          podium: [
            { name: "un_pseudo_tres_long", points: score },
            { name: viewer, points: 0 },
            { name: "ami", points: -Math.abs(score) },
          ],
        };
        const tree = ctx.__expoWidgetRender(snapshot, {
          widgetFamily: family,
          widgetRenderingMode: mode,
        });
        const json = JSON.stringify(tree);
        assert.equal(tree.type, "VStackView");
        assert.ok(json.includes('"systemName":"sparkle"'));
        assert.ok(json.includes('"text":"Aura"'));
        assert.ok(
          json.includes('"text":"' + (score > 0 ? "+" : "") + score + '"'),
        );
        assert.ok(json.includes('"-31"'));
        assert.equal(json.includes("par @hassene"), family !== "systemSmall");
        for (const text of ["Cette semaine", "2e sur 8", "Moi"])
          assert.equal(json.includes(text), family === "systemLarge");
        assert.doesNotMatch(json, /NaN|Infinity|undefined|"width":null/);
      }
    }
    const empty = JSON.stringify(
      ctx.__expoWidgetRender(
        { score: "—", title: "Ouvre Aura", podium: [], recent: [] },
        { widgetFamily: family },
      ),
    );
    assert.ok(empty.includes("Ouvre Aura"));
    assert.ok(!empty.includes("hassene"));
  });
