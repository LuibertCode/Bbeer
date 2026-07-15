export function groupByDay(timestamps: number[]) {
  const map = new Map<string, { date: Date; count: number }>();
  for (const timestamp of timestamps) {
    const date = new Date(timestamp);
    const key = date.toDateString();
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, { date, count: 1 });
    }
  }
  return Array.from(map.values());
}

export function computeStreak(days: { date: Date }[]) {
  if (days.length === 0) return 0;
  const daySet = new Set(days.map((d) => d.date.toDateString()));
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  let streak = 0;
  while (daySet.has(cursor.toDateString())) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
