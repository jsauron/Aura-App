import { DatabaseSync } from "node:sqlite";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import sharp from "sharp";

export const runtime = "nodejs";
let db;
function open() {
  if (db) return;
  db = new DatabaseSync(process.env.AURA_DB || "aura.sqlite");
  db.exec(`
 PRAGMA busy_timeout=5000;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE, salt TEXT, hash BLOB, face TEXT, score INTEGER DEFAULT 100);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER, push TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS links(sender INTEGER, recipient INTEGER, accepted INTEGER DEFAULT 0);
 CREATE UNIQUE INDEX IF NOT EXISTS pair ON links(min(sender,recipient),max(sender,recipient));
 CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, actor INTEGER, target INTEGER, delta INTEGER, reason TEXT, at INTEGER);
 CREATE INDEX IF NOT EXISTS history ON events(target,id);
 `);
}
const run = (q, ...args) => db.prepare(q).run(...args);
const one = (q, ...args) => db.prepare(q).get(...args);
const all = (q, ...args) => db.prepare(q).all(...args);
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
function state(id) {
  const me = one("SELECT id,name,face,score FROM users WHERE id=?", id);
  const friends = all(
    `SELECT u.id,name,face,score,accepted,sender FROM links JOIN users u ON u.id=CASE WHEN sender=? THEN recipient ELSE sender END WHERE sender=? OR recipient=? ORDER BY score DESC`,
    id,
    id,
    id,
  );
  const events = all(
    "SELECT e.id,name,delta,reason,at FROM events e JOIN users ON actor=users.id WHERE target=? ORDER BY e.id DESC LIMIT 100",
    id,
  );
  return { me, friends, events };
}
async function notify(id, title, body) {
  const tokens = all(
    "SELECT push FROM sessions WHERE uid=? AND expires>? AND push IS NOT NULL",
    id,
    Date.now(),
  );
  if (!tokens.length) return;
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
    if (!res.ok || !tickets.data?.every((t) => t.status === "ok"))
      console.warn("Envoi push incomplet");
  } catch {
    console.warn("Service push indisponible");
  }
}
export async function POST(req) {
  try {
    open();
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
      const user = one("SELECT * FROM users WHERE name=?", name);
      const salt = user?.salt || random();
      const hash = await promisify(scrypt)(password, salt, 64);
      let id = user?.id;
      if (action === "register") {
        const avatar = await face(b.face);
        const row = run(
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
          user && timingSafeEqual(hash, user.hash),
          "Identifiants incorrects",
        );
      const token = random();
      run(
        "INSERT INTO sessions(token,uid,expires) VALUES(?,?,?)",
        digest(token),
        id,
        Date.now() + 30 * 86400000,
      );
      return json({ ...state(id), token });
    }
    const token = digest(req.headers.get("authorization") || "");
    const id = one(
      "SELECT uid FROM sessions WHERE token=? AND expires>?",
      token,
      Date.now(),
    )?.uid;
    check(id, "Reconnecte-toi", 401);
    if (action === "logout") {
      run("DELETE FROM sessions WHERE token=?", token);
      return json({});
    }
    if (action === "avatar")
      run("UPDATE users SET face=? WHERE id=?", await face(b.face), id);
    else if (action === "push") {
      check(
        typeof push === "string" &&
          /^Expo(nent)?PushToken\[[\w-]{5,200}\]$/.test(push),
        "Token invalide",
      );
      run("UPDATE sessions SET push=NULL WHERE push=?", push);
      run("UPDATE sessions SET push=? WHERE token=?", push, token);
    } else if (action !== "state") {
      const target = one("SELECT id FROM users WHERE name=?", name)?.id;
      check(target && target !== id, "Ami introuvable");
      const actor = one("SELECT name FROM users WHERE id=?", id).name;
      if (action === "invite") {
        check(
          run(
            "INSERT OR IGNORE INTO links(sender,recipient) VALUES(?,?)",
            id,
            target,
          ).changes,
          "Demande déjà enregistrée",
        );
        await notify(
          target,
          "Nouvelle invitation",
          "@" + actor + " veut rejoindre ton cercle.",
        );
      } else if (action === "accept") {
        check(
          run(
            "UPDATE links SET accepted=1 WHERE sender=? AND recipient=? AND accepted=0",
            target,
            id,
          ).changes,
          "Invitation introuvable",
        );
        await notify(
          target,
          "Cercle agrandi",
          "@" + actor + " a accepté ton invitation.",
        );
      } else if (action === "remove") {
        run(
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
          Number.isInteger(delta) && delta !== 0 && Math.abs(delta) <= 100,
          "Choisis entre 1 et 100 points",
        );
        db.exec("BEGIN IMMEDIATE");
        try {
          check(
            one(
              "SELECT 1 FROM links WHERE accepted=1 AND ((sender=? AND recipient=?) OR (sender=? AND recipient=?))",
              id,
              target,
              id,
              target,
            ),
            "Amitié requise",
            403,
          );
          check(
            run(
              "UPDATE users SET score=score+? WHERE id=? AND score+? BETWEEN -1000 AND 1000",
              delta,
              target,
              delta,
            ).changes,
            "Limite de la jauge atteinte. Choisis un autre montant.",
          );
          run(
            "INSERT INTO events(actor,target,delta,reason,at) VALUES(?,?,?,?,?)",
            id,
            target,
            delta,
            reason,
            Date.now(),
          );
          db.exec("COMMIT");
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
        await notify(
          target,
          (delta > 0 ? "✨ " : "Oh non, ") +
            actor[0].toUpperCase() +
            actor.slice(1) +
            (delta > 0 ? " vous a offert " : " vous a retiré ") +
            Math.abs(delta) +
            (Math.abs(delta) === 1 ? " point" : " points") +
            " d’aura",
          reason,
        );
      } else throw json({ error: "Action inconnue" }, 400);
    }
    return json(state(id));
  } catch (e) {
    if (e instanceof Response) return e;
    console.error(e.message);
    return json({ error: "Service indisponible" }, 500);
  }
}
