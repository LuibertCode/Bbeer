import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ImageViewerModal } from '@/components/image-viewer-modal';
import { LogBeerModal, useLogBeerFlow } from '@/components/log-beer-flow';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAuth } from '@/contexts/auth-context';
import { useBeer } from '@/contexts/beer-context';
import { type Evening, type EveningEntry, useEvening } from '@/contexts/evening-context';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatTime, getErrorMessage } from '@/lib/format';

export default function EveningScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { session } = useAuth();
  const userId = session!.user.id;
  const { activeEvening, endEvening, deleteEvening, fetchEveningById, fetchEveningEntries } = useEvening();
  const { refreshFeed } = useBeer();
  const [evening, setEvening] = useState<Evening | null>(null);
  const [evLoading, setEvLoading] = useState(true);
  const [entries, setEntries] = useState<EveningEntry[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const tint = useThemeColor({}, 'tint');
  const tintSoft = useThemeColor({}, 'tintSoft');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');

  useEffect(() => {
    if (!id) {
      setEvLoading(false);
      return;
    }
    let cancelled = false;
    setEvLoading(true);
    fetchEveningById(id)
      .then((data) => {
        if (!cancelled) setEvening(data);
      })
      .finally(() => {
        if (!cancelled) setEvLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // activeEvening changing (e.g. just ended) should refresh this screen's copy too.
  }, [id, fetchEveningById, activeEvening]);

  const refreshEntries = useCallback(async () => {
    if (!evening) return;
    const data = await fetchEveningEntries(evening.id);
    setEntries(data);
  }, [evening, fetchEveningEntries]);

  const logBeer = useLogBeerFlow(refreshEntries);

  useEffect(() => {
    if (!evening) {
      setEntriesLoading(false);
      return;
    }
    let cancelled = false;
    setEntriesLoading(true);
    fetchEveningEntries(evening.id)
      .then((data) => {
        if (!cancelled) setEntries(data);
      })
      .finally(() => {
        if (!cancelled) setEntriesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [evening, fetchEveningEntries]);

  const handleShare = () => {
    if (!evening) return;
    Share.share({
      message: `Liity iltaani "${evening.name}" Bbeer-sovelluksessa koodilla ${evening.joinCode}`,
    });
  };

  const handleEnd = () => {
    if (!evening) return;
    Alert.alert(
      'Lopeta ilta',
      'Haluatko tallentaa illan historiaan vai poistaa sen kokonaan? Historiaan tallennettuna kuvat näkyvät jatkossakin vain illan omassa feedissä; poistettuna ne siirtyvät takaisin jokaisen normaaliin feediin.',
      [
        { text: 'Peruuta', style: 'cancel' },
        {
          text: 'Poista',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await deleteEvening(evening.id);
              await refreshFeed();
              router.back();
            } catch (error) {
              Alert.alert('Illan poisto epäonnistui', getErrorMessage(error));
            } finally {
              setBusy(false);
            }
          },
        },
        {
          text: 'Tallenna historiaan',
          onPress: async () => {
            setBusy(true);
            try {
              await endEvening();
              router.back();
            } catch (error) {
              Alert.alert('Illan lopetus epäonnistui', getErrorMessage(error));
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const handleDeleteEnded = () => {
    if (!evening) return;
    Alert.alert('Poista ilta', `Poistetaanko "${evening.name}" pysyvästi historiasta?`, [
      { text: 'Peruuta', style: 'cancel' },
      {
        text: 'Poista',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await deleteEvening(evening.id);
            await refreshFeed();
            router.back();
          } catch (error) {
            Alert.alert('Poisto epäonnistui', getErrorMessage(error));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  if (evLoading) {
    return (
      <ThemedView style={styles.emptyContainer}>
        <ActivityIndicator />
      </ThemedView>
    );
  }

  if (!evening) {
    return (
      <ThemedView style={styles.emptyContainer}>
        <ThemedText style={styles.emptyText}>Iltaa ei löytynyt.</ThemedText>
      </ThemedView>
    );
  }

  const isHost = evening.hostId === userId;
  const isCurrentActive = evening.status === 'active' && activeEvening?.id === evening.id;

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        <ThemedText type="title">🍻 {evening.name}</ThemedText>
        <View style={[styles.codeRow, { backgroundColor: tintSoft }]}>
          <ThemedText type="defaultSemiBold" style={{ color: tint }}>
            Koodi: {evening.joinCode}
          </ThemedText>
          {evening.status === 'active' && (
            <Pressable onPress={handleShare} hitSlop={8}>
              <ThemedText type="link">Jaa</ThemedText>
            </Pressable>
          )}
        </View>

        {isCurrentActive && (
          <Pressable
            onPress={logBeer.capture}
            style={({ pressed }) => [styles.addButton, { backgroundColor: tint, opacity: pressed ? 0.88 : 1 }]}>
            <ThemedText style={styles.addButtonText}>🍺 Lisää juoma</ThemedText>
          </Pressable>
        )}

        {entriesLoading ? (
          <ActivityIndicator style={styles.loadingIndicator} />
        ) : entries.length === 0 ? (
          <ThemedView style={styles.emptyState}>
            <ThemedText style={styles.emptyEmoji}>🍺</ThemedText>
            <ThemedText style={styles.emptyText}>
              {isCurrentActive
                ? 'Ei vielä juomia illan kansiossa. Paina yllä olevaa nappia lisätäksesi ensimmäisen.'
                : 'Iltaan ei kirjattu yhtään juomaa.'}
            </ThemedText>
          </ThemedView>
        ) : (
          entries.map((entry) => (
            <ThemedView
              key={entry.id}
              style={[styles.entryRow, { backgroundColor: cardColor, borderColor }]}
              elevated>
              <Pressable onPress={() => setViewingImage(entry.imageUri)}>
                <Image source={{ uri: entry.imageUri }} style={styles.entryImage} contentFit="cover" />
              </Pressable>
              <View style={styles.entryBody}>
                <ThemedText type="defaultSemiBold">{entry.caption}</ThemedText>
                <ThemedText style={styles.entryMeta}>
                  {entry.userId === userId ? 'Sinä' : 'Osallistuja'} · {formatTime(entry.timestamp)}
                </ThemedText>
              </View>
            </ThemedView>
          ))
        )}

        {isHost && isCurrentActive && (
          <Pressable
            onPress={handleEnd}
            disabled={busy}
            style={({ pressed }) => [styles.endButton, { borderColor, opacity: pressed || busy ? 0.7 : 1 }]}>
            <ThemedText type="defaultSemiBold">{busy ? 'Käsitellään…' : 'Lopeta ilta'}</ThemedText>
          </Pressable>
        )}

        {isHost && evening.status === 'ended' && (
          <Pressable
            onPress={handleDeleteEnded}
            disabled={busy}
            style={({ pressed }) => [styles.deleteButton, { opacity: pressed || busy ? 0.7 : 1 }]}>
            <ThemedText style={styles.deleteButtonText}>
              {busy ? 'Poistetaan…' : 'Poista historiasta'}
            </ThemedText>
          </Pressable>
        )}
      </ScrollView>

      <LogBeerModal
        visible={logBeer.pendingImage !== null}
        imageUri={logBeer.pendingImage}
        caption={logBeer.caption}
        saving={logBeer.saving}
        onChangeCaption={logBeer.setCaption}
        onCancel={logBeer.cancel}
        onSave={logBeer.save}
      />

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
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    marginTop: 12,
    marginBottom: 20,
  },
  addButton: {
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    marginBottom: 20,
  },
  addButtonText: {
    color: '#fff',
    fontWeight: '700',
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
  },
  entryImage: {
    width: 56,
    height: 56,
    borderRadius: 12,
  },
  entryBody: {
    flex: 1,
    gap: 2,
  },
  entryMeta: {
    fontSize: 13,
    opacity: 0.6,
  },
  loadingIndicator: {
    marginTop: 32,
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
  endButton: {
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 8,
  },
  deleteButton: {
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 8,
  },
  deleteButtonText: {
    color: '#C0392B',
    fontWeight: '700',
  },
});
