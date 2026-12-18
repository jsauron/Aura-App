// A separate ledger keeps previously private reasons out of the shared feed.
export const feedSchema = [
  "CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY, actor INTEGER, target INTEGER, kind TEXT, body TEXT, amount INTEGER, at INTEGER, eid INTEGER UNIQUE, milestones TEXT)",
  "CREATE TABLE IF NOT EXISTS reactions(post INTEGER, uid INTEGER, emoji TEXT, PRIMARY KEY(post,uid))",
  "CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, post INTEGER, uid INTEGER, body TEXT, at INTEGER)",
  "CREATE INDEX IF NOT EXISTS thread ON comments(post,id)",
];

// Participants keep their own history. Third parties must still know both people.
const visible = `WITH circle AS (
 SELECT CASE WHEN sender=?1 THEN recipient ELSE sender END AS friend
 FROM links WHERE accepted=1 AND (sender=?1 OR recipient=?1)
), visible AS (
 SELECT * FROM posts WHERE actor=?1 OR target=?1 OR
 (actor IN (SELECT friend FROM circle) AND target IN (SELECT friend FROM circle))
)`;
export async function readFeed(all, id) {
  return all(
    visible +
      `
 SELECT p.id,p.actor,p.target,a.name AS author,b.name AS recipient,p.kind,p.body,p.amount,p.at,p.milestones,
 (SELECT json_group_array(json_object('name',u.name,'emoji',r.emoji))
  FROM reactions r JOIN users u ON u.id=r.uid WHERE r.post=p.id) AS reactions,
 (SELECT json_group_array(json_object('name',name,'body',body,'at',at))
 FROM (SELECT u.name,c.body,c.at FROM comments c JOIN users u ON u.id=c.uid
 WHERE c.post=p.id ORDER BY c.id DESC LIMIT 50)) AS comments
 FROM visible p JOIN users a ON a.id=p.actor JOIN users b ON b.id=p.target
 ORDER BY p.at DESC,p.id DESC LIMIT 50`,
    id,
  ).then((rows) =>
    rows.map((p) => ({
      ...p,
      reactions: JSON.parse(p.reactions),
      comments: JSON.parse(p.comments).reverse(),
      milestones: JSON.parse(p.milestones),
    })),
  );
}

export async function interact({ one, run, check }, id, b, validateEmoji) {
  check(Number.isSafeInteger(b.ref), "Référence invalide");
  const post = await one(
    visible + " SELECT * FROM visible WHERE id=?2",
    id,
    b.ref,
  );
  check(post, "Cette publication est indisponible.", 403);
  if (b.action === "comment") {
    const body = typeof b.body === "string" && b.body.trim();
    check(
      body && body.length <= 280,
      "Écris un commentaire de 1 à 280 caractères.",
    );
    await run(
      "INSERT INTO comments(post,uid,body,at) VALUES(?,?,?,?)",
      post.id,
      id,
      body,
      Date.now(),
    );
  } else {
    validateEmoji(b.emoji);
    await run(
      "INSERT OR REPLACE INTO reactions(post,uid,emoji) VALUES(?,?,?)",
      post.id,
      id,
      b.emoji,
    );
    if (post.eid && post.target === id)
      await run(
        "INSERT INTO feedback(eid,emoji) VALUES(?,?) ON CONFLICT(eid) DO UPDATE SET emoji=excluded.emoji",
        post.eid,
        b.emoji,
      );
  }
}

function title(score) {
  return score >= 1000
    ? "Légende"
    : score >= 750
      ? "Supernova"
      : score >= 500
        ? "Solaire"
        : score >= 250
          ? "Rayonnant"
          : score > 0
            ? "Étincelle"
            : score === 0
              ? "Neutre"
              : score > -500
                ? "Éclipse"
                : "Trou noir";
}
export async function publish(
  { one, run },
  actor,
  target,
  kind,
  body,
  amount = null,
  eid = null,
) {
  const marks = [];
  if (eid) {
    const { score } = await one("SELECT score FROM users WHERE id=?", target);
    if (title(score) !== title(score - amount)) marks.push("✦ " + title(score));
    if (
      score === 1000 ||
      score <= -250 ||
      (score >= 100 && score - amount < 100)
    ) {
      const stats = await one(
        `WITH scores AS (SELECT id,100+sum(delta) OVER (ORDER BY id) AS s FROM events WHERE target=? AND id<?),
 lows AS (SELECT s,min(s) OVER (ORDER BY id) AS low FROM scores)
 SELECT min(s) AS minimum,max(s) AS maximum,max(CASE WHEN low<0 AND s>=100 THEN 1 ELSE 0 END) AS comeback FROM lows`,
        target,
        eid,
      );
      if (score === 1000 && stats.maximum !== 1000)
        marks.push("🌟 Aura légendaire");
      if (score <= -250 && (stats.minimum ?? 100) > -250)
        marks.push("🪨 Boulet du groupe");
      if (score >= 100 && stats.minimum < 0 && !stats.comeback)
        marks.push("🚀 Comeback de l’année");
    }
  }
  await run(
    "INSERT INTO posts(actor,target,kind,body,amount,at,eid,milestones) VALUES(?,?,?,?,?,?,?,?)",
    actor,
    target,
    kind,
    body,
    amount,
    Date.now(),
    eid,
    JSON.stringify(marks),
  );
}
