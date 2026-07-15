import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { type Evening, useEvening } from '@/contexts/evening-context';
import { useThemeColor } from '@/hooks/use-theme-color';
import { getErrorMessage } from '@/lib/format';

const DANGER_COLOR = '#C0392B';

function formatDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString('fi-FI', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  });
}

export function EveningHistoryRow({ evening }: { evening: Evening }) {
  // deleteEvening() updates the shared pastEvenings list in context, so this
  // row disappearing is just a re-render away, no local state to reconcile.
  const { deleteEvening } = useEvening();
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const tintSoft = useThemeColor({}, 'tintSoft');

  const handleDelete = () => {
    Alert.alert('Poista ilta', `Poistetaanko "${evening.name}" pysyvästi historiasta?`, [
      { text: 'Peruuta', style: 'cancel' },
      {
        text: 'Poista',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteEvening(evening.id);
          } catch (error) {
            Alert.alert('Poisto epäonnistui', getErrorMessage(error));
          }
        },
      },
    ]);
  };

  return (
    <ThemedView style={[styles.row, { backgroundColor: cardColor, borderColor }]} elevated>
      <Pressable
        onPress={() => router.push({ pathname: '/evening', params: { id: evening.id } })}
        style={styles.pressableBody}>
        <View style={[styles.iconBadge, { backgroundColor: tintSoft }]}>
          <ThemedText style={styles.iconEmoji}>🍻</ThemedText>
        </View>
        <View style={styles.body}>
          <ThemedText type="defaultSemiBold" numberOfLines={1}>
            {evening.name}
          </ThemedText>
          <ThemedText style={styles.meta}>{formatDate(evening.endedAt ?? evening.createdAt)}</ThemedText>
        </View>
      </Pressable>
      <Pressable onPress={handleDelete} hitSlop={8} style={styles.deleteButton}>
        <IconSymbol name="trash.fill" size={18} color={DANGER_COLOR} />
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  pressableBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconEmoji: {
    fontSize: 22,
  },
  body: {
    flex: 1,
    gap: 2,
  },
  meta: {
    fontSize: 13,
    opacity: 0.6,
  },
  deleteButton: {
    padding: 6,
  },
});
