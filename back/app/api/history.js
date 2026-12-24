// One snapshot for the friendship check, current score and latest changes.
// Pass the authenticated viewer ID, never an ID supplied by the client.
export async function friendHistory(allRows, viewer, name) {
  const rows = await allRows(
    `SELECT u.score, e.id, e.delta, e.at,
            CASE WHEN e.actor = ? THEN e.reason END AS reason, CASE WHEN e.actor = ? THEN (SELECT media FROM mediaRefs WHERE event=e.id) END AS media
       FROM users u
       LEFT JOIN events e ON e.target = u.id
      WHERE u.name = ? AND u.id <> ? AND EXISTS (
        SELECT 1 FROM links WHERE accepted = 1 AND
          ((sender = ? AND recipient = u.id) OR (sender = u.id AND recipient = ?))
      )
      ORDER BY e.id DESC LIMIT 100`,
    viewer,
    viewer,
    name,
    viewer,
    viewer,
    viewer,
  );
  if (!rows.length) return null;
  let score = rows[0].score;
  const events = [];
  for (const row of rows) {
    if (row.id === null) break;
    events.push({
      id: row.id,
      at: row.at,
      delta: row.delta,
      reason: row.reason,
      ...(row.media ? { media: row.media } : {}),
      score,
    });
    score -= row.delta;
  }
  return { name, score: rows[0].score, events };
}
