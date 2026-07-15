import { Image } from 'expo-image';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EveningHistoryRow } from '@/components/evening-history-row';
import { ImageViewerModal } from '@/components/image-viewer-modal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { type BeerEntry, useBeer } from '@/contexts/beer-context';
import { useEvening } from '@/contexts/evening-context';
import { useThemeColor } from '@/hooks/use-theme-color';
import { computeStreak, groupByDay } from '@/lib/beer-stats';
import { formatDateTime, getErrorMessage } from '@/lib/format';

const DANGER_COLOR = '#C0392B';

function StatBadgeIcon({ name, color, soft }: { name: IconSymbolName; color: string; soft: string }) {
  return (
    <View style={[styles.statIconBadge, { backgroundColor: soft }]}>
      <IconSymbol name={name} size={20} color={color} />
    </View>
  );
}

function EntryRow({
  entry,
  onEdit,
  onDelete,
}: {
  entry: BeerEntry;
  onEdit: (entry: BeerEntry) => void;
  onDelete: (entry: BeerEntry) => void;
}) {
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const iconColor = useThemeColor({}, 'icon');
  const [viewingImage, setViewingImage] = useState<string | null>(null);

  return (
    <ThemedView style={[styles.entryRow, { backgroundColor: cardColor, borderColor }]} elevated>
      <Pressable onPress={() => setViewingImage(entry.imageUri)}>
        <Image source={{ uri: entry.imageUri }} style={styles.entryImage} contentFit="cover" />
      </Pressable>
      <View style={styles.entryBody}>
        <ThemedText type="defaultSemiBold" numberOfLines={1}>
          {entry.caption}
        </ThemedText>
        <ThemedText style={styles.entryTime}>{formatDateTime(entry.timestamp)}</ThemedText>
      </View>
      <Pressable
        onPress={() => onEdit(entry)}
        hitSlop={8}
        style={({ pressed }) => [styles.entryActionButton, { opacity: pressed ? 0.6 : 1 }]}>
        <IconSymbol name="pencil" size={18} color={iconColor} />
      </Pressable>
      <Pressable
        onPress={() => onDelete(entry)}
        hitSlop={8}
        style={({ pressed }) => [styles.entryActionButton, { opacity: pressed ? 0.6 : 1 }]}>
        <IconSymbol name="trash.fill" size={18} color={DANGER_COLOR} />
      </Pressable>
      <ImageViewerModal imageUri={viewingImage} onClose={() => setViewingImage(null)} />
    </ThemedView>
  );
}

export default function ActivityScreen() {
  const { entries, totalCount, weekCount, updateBeer, deleteBeer } = useBeer();
  const { pastEvenings } = useEvening();
  const tint = useThemeColor({}, 'tint');
  const tintSoft = useThemeColor({}, 'tintSoft');
  const textColor = useThemeColor({}, 'text');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');

  const [editingEntry, setEditingEntry] = useState<BeerEntry | null>(null);
  const [captionDraft, setCaptionDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const days = groupByDay(entries.map((e) => e.timestamp));
  const streak = computeStreak(days);
  const average = days.length > 0 ? (totalCount / days.length).toFixed(1) : '0';

  const handleEdit = (entry: BeerEntry) => {
    setEditingEntry(entry);
    setCaptionDraft(entry.caption);
  };

  const handleCancelEdit = () => {
    if (saving) return;
    setEditingEntry(null);
    setCaptionDraft('');
  };

  const handleSaveEdit = async () => {
    if (!editingEntry) return;
    setSaving(true);
    try {
      await updateBeer(editingEntry.id, captionDraft.trim() || editingEntry.caption);
      setEditingEntry(null);
      setCaptionDraft('');
    } catch (error) {
      Alert.alert('Tallennus epäonnistui', getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (entry: BeerEntry) => {
    Alert.alert('Poista päivitys', 'Haluatko varmasti poistaa tämän kaljamerkinnän?', [
      { text: 'Peruuta', style: 'cancel' },
      {
        text: 'Poista',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteBeer(entry.id);
          } catch (error) {
            Alert.alert('Poisto epäonnistui', getErrorMessage(error));
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        <ThemedText type="title">My Activity</ThemedText>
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

        {pastEvenings.length > 0 && (
          <View style={styles.eveningHistorySection}>
            <ThemedText type="subtitle" style={styles.historyTitle}>
              Illat
            </ThemedText>
            {pastEvenings.map((evening) => (
              <EveningHistoryRow key={evening.id} evening={evening} />
            ))}
          </View>
        )}

        <ThemedText type="subtitle" style={styles.historyTitle}>
          Omat päivitykset
        </ThemedText>

        {entries.length === 0 ? (
          <ThemedView style={styles.emptyState}>
            <ThemedText style={styles.emptyEmoji}>📊</ThemedText>
            <ThemedText style={styles.emptyText}>
              Merkkaa ensimmäinen kalja Feed-välilehdellä nähdäksesi tilastosi.
            </ThemedText>
          </ThemedView>
        ) : (
          entries.map((entry) => (
            <EntryRow key={entry.id} entry={entry} onEdit={handleEdit} onDelete={handleDelete} />
          ))
        )}
      </ScrollView>

      <Modal visible={editingEntry !== null} animationType="slide" transparent onRequestClose={handleCancelEdit}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ThemedView style={styles.modalCard} lightColor={cardColor} darkColor={cardColor}>
            {editingEntry && (
              <Image source={{ uri: editingEntry.imageUri }} style={styles.modalImage} contentFit="cover" />
            )}
            <TextInput
              style={[styles.captionInput, { color: textColor }]}
              placeholder="Kirjoita kuvateksti"
              placeholderTextColor="#8888"
              value={captionDraft}
              onChangeText={setCaptionDraft}
            />
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalCancelButton, saving && styles.buttonDisabled]}
                onPress={handleCancelEdit}
                disabled={saving}>
                <ThemedText>Peruuta</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalSaveButton, saving && styles.buttonDisabled]}
                onPress={handleSaveEdit}
                disabled={saving}>
                <ThemedText style={styles.modalSaveButtonText}>{saving ? 'Tallennetaan…' : 'Tallenna'}</ThemedText>
              </Pressable>
            </View>
          </ThemedView>
        </KeyboardAvoidingView>
      </Modal>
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
  eveningHistorySection: {
    marginBottom: 20,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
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
  entryActionButton: {
    padding: 6,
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
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: '#00000088',
  },
  modalCard: {
    padding: 20,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    gap: 14,
  },
  modalImage: {
    width: '100%',
    height: 260,
    borderRadius: 16,
  },
  captionInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#8888',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancelButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#8882',
  },
  modalSaveButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#B3722C',
  },
  modalSaveButtonText: {
    color: '#fff',
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
