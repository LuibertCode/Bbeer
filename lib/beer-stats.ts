export function groupByDay(timestamps: number[]): Date[] {
  const map = new Map<string, Date>();
  for (const timestamp of timestamps) {
    const date = new Date(timestamp);
    map.set(date.toDateString(), date);
  }
  return Array.from(map.values());
}

export function computeStreak(days: Date[]) {
  if (days.length === 0) return 0;
  const daySet = new Set(days.map((d) => d.toDateString()));
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  let streak = 0;
  while (daySet.has(cursor.toDateString())) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
