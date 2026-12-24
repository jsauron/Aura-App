import { prepareMedia, attach } from "./media.js";
import {
  circleAppeal,
  feedSchema,
  readFeed,
  readPhoto,
  interact,
  publish,
} from "./feed.js";
import { friendHistory } from "./history.js";
import { createClient } from "@libsql/client";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import sharp from "sharp";

export const runtime = "nodejs";
const SCHEMA = [
  ...feedSchema,
  "CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE, salt TEXT, hash BLOB, face TEXT, score INTEGER DEFAULT 100)",
  "CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER, push TEXT UNIQUE)",
  "CREATE TABLE IF NOT EXISTS links(sender INTEGER, recipient INTEGER, accepted INTEGER DEFAULT 0)",
  "CREATE UNIQUE INDEX IF NOT EXISTS pair ON links(min(sender,recipient),max(sender,recipient))",
  "CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, actor INTEGER, target INTEGER, delta INTEGER, reason TEXT, at INTEGER)",
  "CREATE TABLE IF NOT EXISTS feedback(eid INTEGER PRIMARY KEY,emoji TEXT,decision TEXT,appealReason TEXT)",
  "CREATE TABLE IF NOT EXISTS increases(original INTEGER PRIMARY KEY, adjustment INTEGER UNIQUE NOT NULL)",
  "CREATE TABLE IF NOT EXISTS quests(id INTEGER PRIMARY KEY,owner INTEGER,player INTEGER,title TEXT,points INTEGER,status TEXT)",
  "CREATE INDEX IF NOT EXISTS history ON events(target,id)",
];
async function migrate() {
  await db.batch(SCHEMA, "write");
  // Databases created before appeal reasons lack this column.
  if (
    !(await one(
      "SELECT 1 FROM pragma_table_info('feedback') WHERE name='appealReason'",
    ))
  )
    await db
      .execute("ALTER TABLE feedback ADD COLUMN appealReason TEXT")
      .catch((e) => {
        // Another instance may have added it concurrently.
        if (!/duplicate column/i.test(e.message)) throw e;
      });
}
// Turso in production (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN), local SQLite file otherwise.
let db, ready;
function open() {
  if (!ready) {
    db = createClient({
      url:
        process.env.TURSO_DATABASE_URL ||
        "file:" + (process.env.AURA_DB || "aura.sqlite"),
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
    ready = migrate().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}
// Inside withTx() queries use that request's transaction, elsewhere the shared client.
const tx = new AsyncLocalStorage();
const exec = (sql, args) => (tx.getStore() || db).execute({ sql, args });
const run = async (q, ...args) => {
  const r = await exec(q, args);
  return {
    changes: r.rowsAffected,
    lastInsertRowid: Number(r.lastInsertRowid),
  };
};
const all = async (q, ...args) =>
  (await exec(q, args)).rows.map((r) => ({ ...r }));
const one = async (q, ...args) => (await all(q, ...args))[0];
async function withTx(fn) {
  const t = await db.transaction("write");
  try {
    const result = await tx.run(t, fn);
    await t.commit();
    return result;
  } catch (e) {
    await t.rollback().catch(() => {});
    throw e;
  } finally {
    t.close();
  }
}
const random = () => randomBytes(32).toString("hex");
const digest = (t) => createHash("sha256").update(t).digest("hex");
const json = (data, status = 200) => Response.json(data, { status });
function check(ok, error, status = 400) {
  if (!ok) throw json({ error }, status);
}
async function face(value) {
  if (["🦊", "🐼", "🐯", "🐸", "🐱", "🐨"].includes(value)) return value;
  check(
    typeof value === "string" &&
      value.length < 700000 &&
      value.startsWith("data:image/jpeg;base64,"),
    "Photo invalide",
  );
  try {
    const photo = await sharp(Buffer.from(value.split(",")[1], "base64"), {
      limitInputPixels: 4000000,
    })
      .rotate()
      .resize(160, 160)
      .jpeg()
      .toBuffer();
    return "data:image/jpeg;base64," + photo.toString("base64");
  } catch {
    throw json({ error: "Photo illisible" }, 400);
  }
}
const maxChange = 1000;
function changeTitle(delta, actor) {
  const amount = Math.abs(delta);
  const prefix = (delta > 0 ? "+" : "−") + amount + " d’aura · @" + actor;
  if (amount === maxChange)
    return delta > 0
      ? "👑 " + prefix + " signe un don légendaire"
      : "🌑 " + prefix + " déclenche une éclipse";
  if (amount >= 500)
    return delta > 0
      ? "🚀 " + prefix + " vient de changer ta vie"
      : "☢️ " + prefix + " a choisi la violence";
  return delta > 0
    ? "🔥 " + prefix + " te régale"
    : "💀 " + prefix + " te sanctionne";
}
async function state(id, sessionToken) {
  const me = await one("SELECT id,name,face,score FROM users WHERE id=?", id);
  const friends = await all(
    `SELECT u.id,name,face,score,accepted,sender FROM links JOIN users u ON u.id=CASE WHEN sender=? THEN recipient ELSE sender END WHERE sender=? OR recipient=? ORDER BY score DESC`,
    id,
    id,
    id,
  );
  const events = await all(
    `SELECT e.id,(SELECT media FROM mediaRefs WHERE event=e.id) AS media,name,(SELECT u.name FROM circleAppeals c JOIN users u ON u.id=c.challenger WHERE c.event=e.id) AS challenger,e.delta,e.reason,e.at,emoji,decision,appealReason, EXISTS(SELECT 1 FROM posts WHERE eid=e.id AND kind='revoked') AS revoked, i.original AS adjustmentFor, extra.delta AS extraDelta FROM events e JOIN users ON e.actor=users.id LEFT JOIN feedback ON eid=e.id LEFT JOIN increases i ON i.adjustment=e.id LEFT JOIN increases inc ON inc.original=e.id LEFT JOIN events extra ON extra.id=inc.adjustment WHERE e.target=? ORDER BY e.id DESC LIMIT 100`,
    id,
  );
  const sent = await all(
    `SELECT e.id,(SELECT media FROM mediaRefs WHERE event=e.id) AS media,name,(SELECT u.name FROM circleAppeals c JOIN users u ON u.id=c.challenger WHERE c.event=e.id) AS challenger,e.delta,e.reason,emoji,decision,appealReason,extra.delta AS extraDelta,extra.reason AS extraReason FROM feedback JOIN events e ON eid=e.id JOIN users ON e.target=users.id LEFT JOIN increases inc ON inc.original=e.id LEFT JOIN events extra ON extra.id=inc.adjustment WHERE e.actor=? ORDER BY decision='pending' DESC,e.id DESC LIMIT 100`,
    id,
  );
  const quests = await all(
    `SELECT q.*,u.name FROM quests q JOIN users u ON u.id=CASE WHEN owner=? THEN player ELSE owner END WHERE owner=? OR player=? ORDER BY status IN ('open','accepted','review') DESC,q.id DESC LIMIT 100`,
    id,
    id,
    id,
  );
  const now = new Date(),
    monday = new Date(now);
  monday.setUTCHours(0, 0, 0, 0);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const weekly = (
    await Promise.all(
      [me, ...friends.filter((f) => f.accepted)].map(async ({ name, id }) => ({
        name,
        points: (
          await one(
            "SELECT coalesce(sum(delta),0) points FROM events WHERE target=? AND at>=?",
            id,
            +monday,
          )
        ).points,
      })),
    )
  ).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  const months = {},
    badges = new Set();
  let score = 100,
    low = 100;
  for (const { at, delta } of await all(
    "SELECT at,delta FROM events WHERE target=? ORDER BY id",
    id,
  )) {
    score += delta;
    low = Math.min(low, score);
    if (score === 1000) badges.add("🌟 Aura légendaire");
    if (score <= -250) badges.add("🪨 Boulet du groupe");
    if (low < 0 && score >= 100) badges.add("🚀 Comeback de l’année");
    const m = (months[new Date(at).toISOString().slice(0, 7)] ??= {
      gain: 0,
      loss: 0,
      count: 0,
      peak: score - delta,
    });
    m.count++;
    m.peak = Math.max(m.peak, score);
    m[delta > 0 ? "gain" : "loss"] += delta;
  }
  months[now.toISOString().slice(0, 7)] ??= {
    gain: 0,
    loss: 0,
    count: 0,
    peak: score,
  };
  return {
    me,
    maxChange,
    supportsMedia: true,
    pushEnabled: !!(await one(
      "SELECT 1 FROM sessions WHERE uid=? AND token=? AND push IS NOT NULL AND expires>?",
      id,
      sessionToken,
      Date.now(),
    )),
    feed: await readFeed(all, id),
    friends,
    events,
    sent,
    quests,
    weekly,
    months,
    badges: [...badges],
  };
}
// Unicode sequences include flags, skin tones and joined characters.
const singleEmoji = new RegExp("^(?:\\p{RGI_Emoji})$", "v");

function validateEmoji(emoji) {
  check(
    typeof emoji === "string" &&
      emoji.length <= 64 &&
      (singleEmoji.test(emoji) || singleEmoji.test(emoji + "\uFE0F")),
    "Choisis un seul emoji, sans texte.",
  );
}
async function social(b, id, target, actor) {
  const { action, ref, delta, emoji } = b;
  check(
    await one(
      "SELECT 1 FROM links WHERE accepted=1 AND ((sender=? AND recipient=?) OR (recipient=? AND sender=?))",
      id,
      target,
      id,
      target,
    ),
    "Amitié requise",
    403,
  );
  const award = async (points, reason) => {
    check(
      (
        await run(
          "UPDATE users SET score=score+? WHERE id=? AND score+? BETWEEN -1000 AND 1000",
          points,
          target,
          points,
        )
      ).changes,
      "Limite de la jauge atteinte.",
    );
    return (
      await run(
        "INSERT INTO events(actor,target,delta,reason,at) VALUES(?,?,?,?,?)",
        id,
        target,
        points,
        reason,
        Date.now(),
      )
    ).lastInsertRowid;
  };
  if (action === "challenge") {
    const title = typeof b.reason === "string" && b.reason.trim();
    check(
      title &&
        title.length <= 140 &&
        Number.isInteger(delta) &&
        delta >= 1 &&
        delta <= 100,
      "Indique un défi et sa récompense",
    );
    await run(
      "INSERT INTO quests(owner,player,title,points,status) VALUES(?,?,?,?,'open')",
      id,
      target,
      title,
      delta,
    );
    await publish({ one, run }, id, target, "challenge", title, delta);
    return ["🎯 @" + actor + " te défie · +" + delta + " à gagner", title];
  }
  check(Number.isSafeInteger(ref), "Référence invalide");
  if (action === "quest") {
    const q = await one("SELECT * FROM quests WHERE id=?", ref);
    const player = q?.player === id && q.owner === target,
      owner = q?.owner === id && q.player === target;
    const allowed = player
      ? q.status === "open"
        ? ["accepted", "declined"]
        : q.status === "accepted"
          ? ["review", "declined"]
          : []
      : owner && q.status === "review"
        ? ["won", "failed"]
        : [];
    check(allowed.includes(b.status), "Étape indisponible", 403);
    if (b.status === "won")
      await publish(
        { one, run },
        id,
        target,
        "won",
        q.title,
        q.points,
        await award(q.points, "🏆 " + q.title),
      );
    await run("UPDATE quests SET status=? WHERE id=?", b.status, ref);
    return [
      {
        won: "🏆 +" + q.points + " d’aura · @" + actor + " valide ton défi",
        failed: "😮‍💨 @" + actor + " n’a pas validé ton défi",
        review: "👀 @" + actor + " annonce avoir réussi. Tu valides ?",
        accepted: "🤝 @" + actor + " relève ton défi",
        declined: "🫣 @" + actor + " passe son tour",
      }[b.status],
      q.title,
    ];
  }
  const e = await one(
    "SELECT * FROM events LEFT JOIN feedback ON id=eid WHERE id=?",
    ref,
  );
  if (action === "decide") {
    check(
      e?.actor === id && e.target === target && e.decision === "pending",
      "Décision indisponible",
      403,
    );
    if (e.delta > 0) {
      check(
        b.increase === undefined && typeof b.refund === "boolean",
        "Choisis de maintenir ou d’annuler ce gain.",
      );
      const decision = b.refund ? "revoked" : "confirmed";
      const adjustment = b.refund
        ? await award(-e.delta, "Gain annulé · " + e.reason)
        : null;
      await publish(
        { one, run },
        id,
        target,
        decision,
        "Gain initial de " + e.delta + " points",
        b.refund ? -e.delta : null,
        adjustment,
      );
      await run("UPDATE feedback SET decision=? WHERE eid=?", decision, ref);
      return [
        "⚖️ @" +
          actor +
          (b.refund ? " annule" : " maintient") +
          " ton gain de " +
          e.delta +
          " points",
        e.reason,
      ];
    }
    if (b.increase !== undefined) {
      const reason = typeof b.reason === "string" ? b.reason.trim() : "";
      const total = -e.delta + b.increase;
      check(
        b.refund === undefined &&
          Number.isInteger(b.increase) &&
          b.increase > 0 &&
          total <= maxChange,
        "Le retrait total doit augmenter sans dépasser 1 000 points.",
      );
      check(
        reason && reason.length <= 140,
        "Justifie la hausse en 140 caractères maximum.",
      );
      const adjustment = await award(-b.increase, reason);
      await publish(
        { one, run },
        id,
        target,
        "increased",
        "Retrait porté à −" + total + " · " + reason,
        -b.increase,
        adjustment,
      );
      await run(
        "INSERT INTO increases(original,adjustment) VALUES(?,?)",
        ref,
        adjustment,
      );
      await run("UPDATE feedback SET decision='increased' WHERE eid=?", ref);
      return [
        "💀 @" + actor + " alourdit la sanction · −" + total + " au total",
        "−" + b.increase + " en plus · " + reason,
      ];
    }
    check(typeof b.refund === "boolean", "Décision invalide");
    const refundId = b.refund ? await award(-e.delta, "↩ " + e.reason) : null;
    await publish(
      { one, run },
      id,
      target,
      b.refund ? "returned" : "kept",
      "Retrait initial de " + -e.delta + " points",
      b.refund ? -e.delta : null,
      refundId,
    );
    await run(
      "UPDATE feedback SET decision=? WHERE eid=?",
      b.refund ? "returned" : "kept",
      ref,
    );
    return [
      b.refund
        ? "😮‍💨 @" + actor + " te rend " + -e.delta + " d’aura"
        : "⚖️ @" + actor + " maintient le retrait · −" + -e.delta,
      e.reason,
    ];
  }
  check(e?.target === id && e.actor === target, "Action interdite", 403);
  if (action === "react") {
    validateEmoji(emoji);
    await run(
      "INSERT OR REPLACE INTO reactions(post,uid,emoji) SELECT id,?,? FROM posts WHERE eid=?",
      id,
      emoji,
      ref,
    );
    await run(
      "INSERT INTO feedback(eid,emoji) VALUES(?,?) ON CONFLICT(eid) DO UPDATE SET emoji=excluded.emoji",
      ref,
      emoji,
    );
    return [emoji + " @" + actor + " a réagi à ton vote", e.reason];
  }
  check(
    action === "appeal" &&
      e.delta < 0 &&
      !e.decision &&
      !(await one("SELECT 1 FROM posts WHERE eid=? AND kind='revoked'", ref)) &&
      !(await one("SELECT 1 FROM increases WHERE adjustment=?", ref)),
    "Contestation indisponible",
  );
  const appealReason =
    typeof b.appealReason === "string" ? b.appealReason.trim() : "";
  check(
    appealReason.length > 0 && appealReason.length <= 280,
    "Précise la raison de ta contestation en 280 caractères maximum.",
  );
  await run(
    "INSERT INTO feedback(eid,decision,appealReason) VALUES(?,'pending',?) ON CONFLICT(eid) DO UPDATE SET decision='pending',appealReason=excluded.appealReason",
    ref,
    appealReason,
  );
  await publish({ one, run }, id, target, "appeal", appealReason, e.delta);
  return [
    "⚖️ @" + actor + " conteste ton retrait de " + -e.delta + " points",
    appealReason,
  ];
}
async function notify(id, title, body) {
  const tokens = await all(
    "SELECT push FROM sessions WHERE uid=? AND expires>? AND push IS NOT NULL",
    id,
    Date.now(),
  );
  if (!tokens.length) return;
  return sendPush(tokens, title, body);
}
async function sendPush(tokens, title, body) {
  try {
    const res = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        tokens.map(({ push }) => ({ to: push, title, body, sound: "default" })),
      ),
      signal: AbortSignal.timeout(4500),
    });
    const tickets = await res.json();
    if (
      res.ok &&
      Array.isArray(tickets.data) &&
      tickets.data.length === tokens.length &&
      tickets.data.every((t) => t.status === "ok")
    )
      return true;
    console.warn("Envoi push incomplet");
  } catch {
    console.warn("Service push indisponible");
  }
  return false;
}
export async function POST(req) {
  try {
    await open();
    check(
      Number(req.headers.get("content-length")) < 750000,
      "Photo trop grande",
    );
    const b = await req.json().catch(() => null);
    check(b && typeof b.action === "string", "Requête invalide");
    const { action, password, delta, push } = b;
    const name = String(b.name || "")
      .trim()
      .toLowerCase();
    if (action === "register" || action === "login") {
      check(
        /^[a-z0-9_]{3,20}$/.test(name),
        "Pseudo de 3 à 20 caractères (a-z, chiffres, _)",
      );
      check(
        typeof password === "string" &&
          password.length >= 8 &&
          password.length <= 128,
        "Mot de passe de 8 à 128 caractères",
      );
      const user = await one("SELECT * FROM users WHERE name=?", name);
      const salt = user?.salt || random();
      const hash = await promisify(scrypt)(password, salt, 64);
      let id = user?.id;
      if (action === "register") {
        const avatar = await face(b.face);
        const row = await run(
          "INSERT OR IGNORE INTO users(name,salt,hash,face) VALUES(?,?,?,?)",
          name,
          salt,
          hash,
          avatar,
        );
        check(row.changes, "Pseudo déjà pris");
        id = row.lastInsertRowid;
      } else
        check(
          user && timingSafeEqual(hash, Buffer.from(user.hash)),
          "Identifiants incorrects",
        );
      const token = random();
      await run(
        "INSERT INTO sessions(token,uid,expires) VALUES(?,?,?)",
        digest(token),
        id,
        Date.now() + 30 * 86400000,
      );
      return json({ ...(await state(id, digest(token))), token });
    }
    const token = digest(req.headers.get("authorization") || "");
    const id = (
      await one(
        "SELECT uid FROM sessions WHERE token=? AND expires>?",
        token,
        Date.now(),
      )
    )?.uid;
    check(id, "Reconnecte-toi", 401);
    if (action === "photo") {
      check(Number.isSafeInteger(b.ref), "Photo invalide");
      const row = await readPhoto(one, id, b.ref);
      check(row, "Photo indisponible", 403);
      return json({ photo: Buffer.from(row.photo).toString("base64") });
    }
    if (action === "circleAppeal") {
      const p = await withTx(() => circleAppeal({ one, run, check }, id, b));
      const title =
        "⚖️ @" +
        p.challenger +
        " conteste " +
        (p.amount > 0 ? "+" : "") +
        p.amount +
        " d’aura";
      await Promise.all(
        [p.actor, p.target].map((uid) =>
          notify(uid, title, b.appealReason.trim()),
        ),
      );
      return json(await state(id, token));
    }
    if (["comment", "feedReact", "commentReact"].includes(action)) {
      const media =
        action === "comment" ? await prepareMedia(b.media, check) : null;
      check(!media?.gif, "Utilise le sélecteur GIF des commentaires");
      await withTx(() =>
        interact({ one, run, check }, id, b, validateEmoji, media),
      );
      return json(await state(id, token));
    }
    if (action === "friendHistory") {
      const history = await friendHistory(all, id, name);
      check(history, "Historique réservé aux amis", 403);
      return json({ history });
    }
    if (action === "logout") {
      await run("DELETE FROM sessions WHERE token=?", token);
      return json({});
    }
    if (action === "avatar")
      await run("UPDATE users SET face=? WHERE id=?", await face(b.face), id);
    else if (action === "push") {
      if (push === null) {
        await run("UPDATE sessions SET push=NULL WHERE token=?", token);
      } else {
        check(
          typeof push === "string" &&
            /^Expo(nent)?PushToken\[[\w-]{5,200}\]$/.test(push),
          "Token invalide",
        );
        const changed = await withTx(async () => {
          const current = await one(
            "SELECT push FROM sessions WHERE token=? AND expires>?",
            token,
            Date.now(),
          );
          check(current, "Reconnecte-toi", 401);
          if (current.push === push) return false;
          await run("UPDATE sessions SET push=NULL WHERE push=?", push);
          await run("UPDATE sessions SET push=? WHERE token=?", push, token);
          return true;
        });
        if (b.test === true && changed) {
          const testAccepted = await sendPush(
            [{ push }],
            "✨ Test réussi · Aura te capte",
            "Tu recevras ici les votes, les défis et les verdicts de ton cercle.",
          );
          return json({ ...(await state(id, token)), testAccepted });
        }
      }
    } else if (action !== "state") {
      const target = (await one("SELECT id FROM users WHERE name=?", name))?.id;
      check(target && target !== id, "Ami introuvable");
      const actor = (await one("SELECT name FROM users WHERE id=?", id)).name;
      if (
        ["appeal", "react", "decide", "challenge", "quest"].includes(action)
      ) {
        const message = await withTx(() => social(b, id, target, actor));
        await notify(target, ...message);
      } else if (action === "invite") {
        check(
          (
            await run(
              "INSERT OR IGNORE INTO links(sender,recipient) VALUES(?,?)",
              id,
              target,
            )
          ).changes,
          "Demande déjà enregistrée",
        );
        await notify(
          target,
          "👋 Une place dans ton cercle ?",
          "@" + actor + " veut rejoindre ton cercle.",
        );
      } else if (action === "accept") {
        check(
          (
            await run(
              "UPDATE links SET accepted=1 WHERE sender=? AND recipient=? AND accepted=0",
              target,
              id,
            )
          ).changes,
          "Invitation introuvable",
        );
        await notify(
          target,
          "🤝 Ça y est, vous êtes amis !",
          "@" + actor + " a accepté ton invitation.",
        );
      } else if (action === "remove") {
        await run(
          "DELETE FROM links WHERE (sender=? AND recipient=?) OR (recipient=? AND sender=?)",
          id,
          target,
          id,
          target,
        );
      } else if (action === "change") {
        const reason = typeof b.reason === "string" ? b.reason.trim() : "";
        check(
          reason && reason.length <= 140,
          "Justification obligatoire (140 caractères max.)",
        );
        check(
          Number.isInteger(delta) &&
            delta !== 0 &&
            Math.abs(delta) <= maxChange,
          "Choisis entre 1 et 1 000 points",
        );
        const media = await prepareMedia(b.media, check);
        await withTx(async () => {
          check(
            await one(
              "SELECT 1 FROM links WHERE accepted=1 AND ((sender=? AND recipient=?) OR (recipient=? AND sender=?))",
              id,
              target,
              id,
              target,
            ),
            "Amitié requise",
            403,
          );
          check(
            (
              await run(
                "UPDATE users SET score=score+? WHERE id=? AND score+? BETWEEN -1000 AND 1000",
                delta,
                target,
                delta,
              )
            ).changes,
            "Limite de la jauge atteinte. Choisis un autre montant.",
          );
          const event = await run(
            "INSERT INTO events(actor,target,delta,reason,at) VALUES(?,?,?,?,?)",
            id,
            target,
            delta,
            reason,
            Date.now(),
          );
          await attach(run, media, event.lastInsertRowid, null);
          await publish(
            { one, run },
            id,
            target,
            "change",
            reason,
            delta,
            event.lastInsertRowid,
          );
        });
        await notify(target, changeTitle(delta, actor), "« " + reason + " »");
      } else throw json({ error: "Action inconnue" }, 400);
    }
    return json(await state(id, token));
  } catch (e) {
    if (e instanceof Response) return e;
    console.error(e.message);
    return json({ error: "Service indisponible" }, 500);
  }
}
