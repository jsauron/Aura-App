export function iconFor(score: number) {
  return score <= -750
    ? "Night"
    : score < 0
      ? "Ruby"
      : score === 0
        ? "Mist"
        : score < 250
          ? null
          : score < 500
            ? "Nova"
            : score < 750
              ? "Mint"
              : "Sun";
}
// Bound to a single holiday season, in the phone's local time.
export function holidayIcon(now: Date) {
  const year = now.getFullYear(),
    month = now.getMonth(),
    day = now.getDate();
  if (year === 2026 && month === 11 && day >= 24)
    return day === 31 ? "Reveillon" : "Noel";
  if (year === 2027 && month === 0 && day === 1) return "Reveillon";
  return null;
}

export function desiredIcon(
  now: Date,
  score: number,
  enabled: boolean,
  current: string | null,
) {
  if (enabled) return holidayIcon(now) ?? iconFor(score);
  // Do not strand a festive icon if automatic updates were disabled during the holidays.
  return current === "Noel" || current === "Reveillon"
    ? iconFor(score)
    : current;
}
