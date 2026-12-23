/* global __dirname */
const test = require("node:test"),
  assert = require("node:assert/strict"),
  ts = require("typescript"),
  fs = require("fs");
const code = ts.transpile(
  fs.readFileSync(__dirname + "/../commentGifs.ts", "utf8"),
  { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
);
function client(key, fetch) {
  const api = {};
  new Function("exports", "require", "process", "fetch", code)(
    api,
    () => ({ getItemAsync: async () => "test-device" }),
    { env: { EXPO_PUBLIC_GIPHY_API_KEY: key } },
    fetch,
  );
  return api;
}
test("Les commentaires restent lisibles, y compris après trim côté serveur", async () => {
  const api = client(undefined, () => assert.fail());
  assert.equal(api.configured, false);
  assert.equal(api.encode(null, " test "), "test");
  for (const text of ["", "hello\n😊"]) {
    const body = api.encode({ id: "Ab_123" }, text).trim();
    assert.deepEqual(api.decode(body), { id: "Ab_123", text });
  }
  const body = "[GIF GIPHY https://example.org/spam]";
  assert.deepEqual(api.decode(body), { text: body });
  assert.deepEqual(await api.giphy({ query: "chat", offset: 0 }), []);
});
test("Tendances, recherche et lecture par identifiants, sans transmission du texte du commentaire", async () => {
  const calls = [];
  const api = client("demo", async (url) => {
    calls.push(new URL(url));
    return Response.json({
      data: [
        {
          id: "ab",
          rating: "g",
          images: {
            fixed_width: { url: "https://media1.giphy.com/media/ab/x.gif?x=2" },
          },
        },
      ],
    });
  });
  for (const input of [
    { query: "", offset: 0 },
    { query: "été & soleil", offset: 20 },
    { ids: ["ab", "cd"] },
  ]) {
    const [gif] = await api.giphy(input);
    assert.equal(gif.image.uri, "https://media1.giphy.com/media/ab/x.gif?x=2");
  }
  assert.deepEqual(
    calls.map((u) => u.pathname),
    ["/v1/gifs/trending", "/v1/gifs/search", "/v1/gifs"],
  );
  assert.equal(calls[1].searchParams.get("q"), "été & soleil");
  assert.equal(calls[1].searchParams.get("rating"), "pg");
  assert.equal(calls[2].searchParams.get("ids"), "ab,cd");
});
test("Gestion du quota et des médias indisponibles", async () => {
  const api = client("demo", async () => new Response("", { status: 429 }));
  await assert.rejects(api.giphy({ ids: ["x"] }), /Quota/);
  const blocked = client("demo", async () =>
    Response.json({
      data: [
        {
          id: "abc",
          rating: "r",
          images: { fixed_width: { url: "https://media.giphy.com/abc.gif" } },
        },
      ],
    }),
  );
  assert.deepEqual(await blocked.giphy({ ids: ["abc"] }), []);
});
