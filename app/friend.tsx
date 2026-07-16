import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BeerEngagement } from '@/components/beer-engagement';
import { ImageViewerModal } from '@/components/image-viewer-modal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { type BeerEntry, useBeer } from '@/contexts/beer-context';
import { profilesById } from '@/contexts/friends-context';
import { useThemeColor } from '@/hooks/use-theme-color';
import { computeStreak, groupByDay } from '@/lib/beer-stats';
import { formatDateTime } from '@/lib/format';

function StatBadgeIcon({ name, color, soft }: { name: IconSymbolName; color: string; soft: string }) {
  return (
    <View style={[styles.statIconBadge, { backgroundColor: soft }]}>
      <IconSymbol name={name} size={20} color={color} />
    </View>
  );
}

function EntryRow({ entry, onPress }: { entry: BeerEntry; onPress: () => void }) {
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');

  return (
    <ThemedView style={[styles.entryRowWrap, { backgroundColor: cardColor, borderColor }]} elevated>
      <View style={styles.entryRow}>
        <Pressable onPress={onPress}>
          <Image source={{ uri: entry.imageUri }} style={styles.entryImage} contentFit="cover" />
        </Pressable>
        <View style={styles.entryBody}>
          <ThemedText type="defaultSemiBold" numberOfLines={1}>
            {entry.caption}
          </ThemedText>
          <ThemedText style={styles.entryTime}>{formatDateTime(entry.timestamp)}</ThemedText>
        </View>
      </View>
      <BeerEngagement beerId={entry.id} />
    </ThemedView>
  );
}

export default function FriendProfileScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { fetchUserEntries } = useBeer();
  const tint = useThemeColor({}, 'tint');
  const tintSoft = useThemeColor({}, 'tintSoft');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');

  const [username, setUsername] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [entries, setEntries] = useState<BeerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewingImage, setViewingImage] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);

    Promise.all([profilesById([id]), fetchUserEntries(id)])
      .then(([profiles, data]) => {
        if (cancelled) return;
        setUsername(profiles.get(id)?.username ?? null);
        setAvatarUrl(profiles.get(id)?.avatarUrl ?? null);
        setEntries(data);
      })
      .catch(() => {
        if (!cancelled) setEntries([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, fetchUserEntries]);

  if (loading) {
    return (
      <ThemedView style={styles.emptyContainer}>
        <ActivityIndicator />
      </ThemedView>
    );
  }

  if (!id || !username) {
    return (
      <ThemedView style={styles.emptyContainer}>
        <ThemedText style={styles.emptyText}>Profile not found.</ThemedText>
      </ThemedView>
    );
  }

  const totalCount = entries.length;
  const now = Date.now();
  const oneDay = 24 * 60 * 60 * 1000;
  const weekCount = entries.filter((e) => now - e.timestamp < 7 * oneDay).length;
  const days = groupByDay(entries.map((e) => e.timestamp));
  const streak = computeStreak(days);
  const average = days.length > 0 ? (totalCount / days.length).toFixed(1) : '0';

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        <View style={styles.header}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.headerAvatar} contentFit="cover" />
          ) : (
            <View style={[styles.headerAvatar, styles.headerAvatarFallback, { backgroundColor: tintSoft }]}>
              <ThemedText type="defaultSemiBold" style={{ color: tint }}>
                {username.slice(0, 2).toUpperCase()}
              </ThemedText>
            </View>
          )}
          <ThemedText type="title">@{username}</ThemedText>
        </View>

        <View style={styles.statsGrid}>
          <ThemedView style={[styles.statCard, { backgroundColor: cardColor, borderColor }]} elevated>
            <StatBadgeIcon name="mug.fill" color={tint} soft={tintSoft} />
            <ThemedText type="title" style={styles.statCardValue}>
              {totalCount}
            </ThemedText>
            <ThemedText type="eyebrow">Total</ThemedText>
          </ThemedView>
          <ThemedView style={[styles.statCard, { backgroundColor: cardColor, borderColor }]} elevated>
            <StatBadgeIcon name="chart.bar.fill" color={tint} soft={tintSoft} />
            <ThemedText type="title" style={styles.statCardValue}>
              {weekCount}
            </ThemedText>
            <ThemedText type="eyebrow">This week</ThemedText>
          </ThemedView>
          <ThemedView style={[styles.statCard, { backgroundColor: cardColor, borderColor }]} elevated>
            <StatBadgeIcon name="flame.fill" color={tint} soft={tintSoft} />
            <ThemedText type="title" style={styles.statCardValue}>
              {streak}
            </ThemedText>
            <ThemedText type="eyebrow">Streak (days)</ThemedText>
          </ThemedView>
          <ThemedView style={[styles.statCard, { backgroundColor: cardColor, borderColor }]} elevated>
            <StatBadgeIcon name="chevron.left.forwardslash.chevron.right" color={tint} soft={tintSoft} />
            <ThemedText type="title" style={styles.statCardValue}>
              {average}
            </ThemedText>
            <ThemedText type="eyebrow">Avg. / day</ThemedText>
          </ThemedView>
        </View>

        <ThemedText type="subtitle" style={styles.historyTitle}>
          Entries
        </ThemedText>

        {entries.length === 0 ? (
          <ThemedView style={styles.emptyState}>
            <ThemedText style={styles.emptyEmoji}>🍺</ThemedText>
            <ThemedText style={styles.emptyText}>No beers logged yet.</ThemedText>
          </ThemedView>
        ) : (
          entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} onPress={() => setViewingImage(entry.imageUri)} />
          ))
        )}
      </ScrollView>

      <ImageViewerModal imageUri={viewingImage} onClose={() => setViewingImage(null)} />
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
    paddingTop: 16,
    paddingBottom: 32,
    gap: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  headerAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 16,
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
  entryRowWrap: {
    gap: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  entryImage: {
    width: 48,
    height: 48,
    borderRadius: 10,
  },
  entryBody: {
    flex: 1,
    gap: 2,
  },
  entryTime: {
    fontSize: 13,
    opacity: 0.6,
  },
  emptyState: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 32,
  },
  emptyEmoji: {
    fontSize: 36,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  emptyText: {
    textAlign: 'center',
    opacity: 0.6,
  },
});
