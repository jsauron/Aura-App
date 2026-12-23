import * as Secure from "expo-secure-store";

const key = process.env.EXPO_PUBLIC_GIPHY_API_KEY?.trim();
export const configured = !!key;
type Action = "onload" | "onclick" | "onsent";
type Remote = {
  id: string;
  title: string;
  rating: string;
  images: { fixed_width?: { url: string } };
  analytics?: Partial<Record<Action, { url: string }>>;
};
export type Gif = {
  id: string;
  title: string;
  image: { uri: string; cache: "reload" };
  analytics?: Remote["analytics"];
};
// Only identifiers pass through the existing text comment API. Never persist media URLs.
export function encode(gif: Gif | null, text: string) {
  return (gif ? "[GIF GIPHY " + gif.id + "]\n" : "") + text.trim();
}
export function decode(body: string) {
  const m = /^\[GIF GIPHY ([a-zA-Z0-9_-]{1,80})\](?:\n|$)/.exec(body);
  if (!m) return { text: body };
  return { id: m[1], text: body.slice(m[0].length) };
}
const base = "https://api.giphy.com/v1/";
let visitor: Promise<string> | undefined;
function customer() {
  return (visitor ??= (async () => {
    const stored = await Secure.getItemAsync("aura.giphy.id");
    if (stored) return stored;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const r = await fetch(
      base + "randomid?api_key=" + encodeURIComponent(key!),
      { signal: controller.signal },
    ).finally(() => clearTimeout(timer));
    if (!r.ok) throw Error("GIPHY");
    const id = (await r.json()).data.random_id;
    if (typeof id !== "string" || !id) throw Error("GIPHY");
    await Secure.setItemAsync("aura.giphy.id", id);
    return id;
  })().catch((e) => {
    visitor = undefined;
    throw e;
  }));
}
export async function giphy(
  input: { query: string; offset: number } | { ids: string[] },
  signal: AbortSignal,
): Promise<Gif[]> {
  if (!key) return [];
  const byId = "ids" in input;
  const path = byId ? "gifs" : input.query ? "gifs/search" : "gifs/trending";
  const params = new URLSearchParams({
    api_key: key,
    rating: "pg",
    customer_id: await customer(),
  });
  if (byId) params.set("ids", input.ids.join(","));
  else {
    params.set("limit", "20");
    params.set("offset", String(input.offset));
    if (input.query) {
      params.set("q", input.query);
      params.set("lang", "fr");
    }
  }
  const res = await fetch(base + path + "?" + params, {
    signal,
    headers: { "Cache-Control": "no-cache" },
  });
  if (!res.ok)
    throw Error(
      res.status === 429
        ? "Quota GIPHY atteint. Réessaie plus tard."
        : "GIPHY est indisponible.",
    );
  const data: Remote[] = (await res.json()).data;
  return data.flatMap((g): Gif[] => {
    const url = g.images?.fixed_width?.url;
    if (
      !/^[a-zA-Z0-9_-]{1,80}$/.test(g.id) ||
      !url ||
      !/^https:\/\/[\w.-]+\.giphy\.com\//i.test(url) ||
      (byId && !["g", "pg"].includes(g.rating))
    ) {
      if (byId) return [];
      throw Error("GIF indisponible");
    }
    return [
      {
        id: g.id,
        title: g.title || "GIF GIPHY",
        image: { uri: url, cache: "reload" },
        analytics: g.analytics,
      },
    ];
  });
}
export function ping(g: Gif, event: Action) {
  const url = g.analytics?.[event]?.url;
  if (!url?.startsWith("https://giphy-analytics.giphy.com/")) return;
  void customer()
    .then((id) =>
      fetch(
        url + "&customer_id=" + encodeURIComponent(id) + "&ts=" + Date.now(),
      ),
    )
    .catch(() => {});
}
