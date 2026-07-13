import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { type BeerEntry, useBeer } from '@/contexts/beer-context';
import { useThemeColor } from '@/hooks/use-theme-color';

function StatBadgeIcon({ name, color, soft }: { name: IconSymbolName; color: string; soft: string }) {
  return (
    <View style={[styles.statIconBadge, { backgroundColor: soft }]}>
      <IconSymbol name={name} size={20} color={color} />
    </View>
  );
}

function groupByDay(entries: BeerEntry[]) {
  const map = new Map<string, { date: Date; count: number }>();
  for (const entry of entries) {
    const date = new Date(entry.timestamp);
    const key = date.toDateString();
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, { date, count: 1 });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.date.getTime() - a.date.getTime());
}

function computeStreak(days: { date: Date }[]) {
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

function formatDayLabel(date: Date) {
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Tänään';
  if (date.toDateString() === yesterday.toDateString()) return 'Eilen';
  return date.toLocaleDateString('fi-FI', { weekday: 'long', day: 'numeric', month: 'numeric' });
}

export default function StatsScreen() {
  const { entries, totalCount, weekCount } = useBeer();
  const tint = useThemeColor({}, 'tint');
  const tintSoft = useThemeColor({}, 'tintSoft');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const days = groupByDay(entries);
  const streak = computeStreak(days);
  const average = days.length > 0 ? (totalCount / days.length).toFixed(1) : '0';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        <ThemedText type="title">Tilastot</ThemedText>
        <ThemedText style={styles.subtitle}>Sinun kaljahistoriasi</ThemedText>

        <View style={styles.statsGrid}>
          <ThemedView style={[styles.statCard, { backgroundColor: cardColor, borderColor }]} elevated>
            <StatBadgeIcon name="mug.fill" color={tint} soft={tintSoft} />
            <ThemedText type="title" style={styles.statCardValue}>
              {totalCount}
            </ThemedText>
            <ThemedText type="eyebrow">Yhteensä</ThemedText>
          </ThemedView>
          <ThemedView style={[styles.statCard, { backgroundColor: cardColor, borderColor }]} elevated>
            <StatBadgeIcon name="chart.bar.fill" color={tint} soft={tintSoft} />
            <ThemedText type="title" style={styles.statCardValue}>
              {weekCount}
            </ThemedText>
            <ThemedText type="eyebrow">Tällä viikolla</ThemedText>
          </ThemedView>
          <ThemedView style={[styles.statCard, { backgroundColor: cardColor, borderColor }]} elevated>
            <StatBadgeIcon name="flame.fill" color={tint} soft={tintSoft} />
            <ThemedText type="title" style={styles.statCardValue}>
              {streak}
            </ThemedText>
            <ThemedText type="eyebrow">Putki (pv)</ThemedText>
          </ThemedView>
          <ThemedView style={[styles.statCard, { backgroundColor: cardColor, borderColor }]} elevated>
            <StatBadgeIcon name="chevron.left.forwardslash.chevron.right" color={tint} soft={tintSoft} />
            <ThemedText type="title" style={styles.statCardValue}>
              {average}
            </ThemedText>
            <ThemedText type="eyebrow">Ka. / päivä</ThemedText>
          </ThemedView>
        </View>

        <ThemedText type="subtitle" style={styles.historyTitle}>
          Historia
        </ThemedText>

        {days.length === 0 ? (
          <ThemedView style={styles.emptyState}>
            <ThemedText style={styles.emptyEmoji}>📊</ThemedText>
            <ThemedText style={styles.emptyText}>
              Merkkaa ensimmäinen kalja Feed-välilehdellä nähdäksesi tilastosi.
            </ThemedText>
          </ThemedView>
        ) : (
          days.map((day) => (
            <ThemedView
              key={day.date.toDateString()}
              style={[styles.dayRow, { backgroundColor: cardColor, borderColor }]}
              elevated>
              <ThemedText type="defaultSemiBold">{formatDayLabel(day.date)}</ThemedText>
              <View style={[styles.dayCountBadge, { backgroundColor: tintSoft }]}>
                <ThemedText style={[styles.dayCountText, { color: tint }]}>
                  {day.count} {day.count === 1 ? 'kalja' : 'kaljaa'}
                </ThemedText>
              </View>
            </ThemedView>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: 20,
    paddingBottom: 32,
    gap: 4,
  },
  subtitle: {
    opacity: 0.7,
    marginBottom: 16,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    flexBasis: '47%',
    flexGrow: 1,
    alignItems: 'flex-start',
    gap: 8,
    padding: 16,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  statCardValue: {
    fontSize: 26,
  },
  historyTitle: {
    marginBottom: 8,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  dayCountBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  dayCountText: {
    fontSize: 13,
    fontWeight: '700',
  },
  emptyState: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 32,
  },
  emptyEmoji: {
    fontSize: 36,
  },
  emptyText: {
    textAlign: 'center',
    opacity: 0.6,
  },
});
