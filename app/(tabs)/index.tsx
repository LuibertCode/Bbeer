import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AccentGradient, Shadow, SoftShadow } from '@/constants/theme';
import { type BeerEntry, useBeer } from '@/contexts/beer-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemeColor } from '@/hooks/use-theme-color';

const CAPTION_PLACEHOLDER = "Let's drink ohrapirtelö";

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'Tuntematon virhe. Yritä hetken kuluttua uudelleen.';
}

function formatRelativeTime(timestamp: number) {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'juuri nyt';
  if (diffMin < 60) return `${diffMin} min sitten`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} h sitten`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} pv sitten`;
}

function FeedItem({ entry }: { entry: BeerEntry }) {
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');

  return (
    <ThemedView
      style={[styles.card, { backgroundColor: cardColor, borderColor }]}
      elevated>
      <Image source={{ uri: entry.imageUri }} style={styles.cardImage} contentFit="cover" />
      <View style={styles.cardBody}>
        <ThemedText type="defaultSemiBold">{entry.caption}</ThemedText>
        <ThemedText style={styles.cardTime}>{formatRelativeTime(entry.timestamp)}</ThemedText>
      </View>
    </ThemedView>
  );
}

export default function FeedScreen() {
  const { entries, loading, addBeer, todayCount } = useBeer();
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [saving, setSaving] = useState(false);
  const textColor = useThemeColor({}, 'text');
  const cardColor = useThemeColor({}, 'card');
  const tintSoft = useThemeColor({}, 'tintSoft');
  const scheme = useColorScheme() ?? 'light';

  const handlePress = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Kameraa ei voitu avata', 'Salli kameran käyttö merkataksesi kaljan kuvalla.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      mediaTypes: ['images'],
      quality: 0.7,
    });

    if (!result.canceled && result.assets[0]) {
      setPendingImage(result.assets[0].uri);
      setCaption('');
    }
  };

  const handleSave = async () => {
    if (!pendingImage) return;

    setSaving(true);
    try {
      await addBeer(pendingImage, caption.trim() || CAPTION_PLACEHOLDER);
      setPendingImage(null);
      setCaption('');
    } catch (error) {
      console.error('addBeer failed:', error);
      Alert.alert('Tallennus epäonnistui', getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (saving) return;
    setPendingImage(null);
    setCaption('');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <FlatList
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        data={entries}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <FeedItem entry={item} />}
        ListHeaderComponent={
          <View style={styles.headerSection}>
            <ThemedText type="title">🍻 Bbeer</ThemedText>
            <ThemedText style={styles.subtitle}>{CAPTION_PLACEHOLDER}</ThemedText>

            <Pressable
              onPress={handlePress}
              style={({ pressed }) => [styles.logButtonWrap, { opacity: pressed ? 0.88 : 1 }]}>
              <LinearGradient
                colors={AccentGradient[scheme]}
                start={{ x: 0.15, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={[styles.logButton, Shadow]}>
                <ThemedText style={styles.logButtonEmoji}>🍺</ThemedText>
                <ThemedText style={styles.logButtonPlus}>+</ThemedText>
              </LinearGradient>
            </Pressable>

            <View style={[styles.todayStat, { backgroundColor: tintSoft }]}>
              <ThemedText type="title" style={styles.todayStatValue}>
                {todayCount}
              </ThemedText>
              <ThemedText type="eyebrow" style={styles.todayStatLabel}>
                kaljaa tänään
              </ThemedText>
            </View>

            <ThemedText type="eyebrow" style={styles.feedTitle}>
              Feed
            </ThemedText>
          </View>
        }
        ListEmptyComponent={
          <ThemedView style={styles.emptyState}>
            {loading ? (
              <ActivityIndicator />
            ) : (
              <>
                <ThemedText style={styles.emptyEmoji}>🍺</ThemedText>
                <ThemedText style={styles.emptyText}>
                  Ei vielä kaljoja merkattuna. Paina yllä olevaa nappia ja ota kuva aloittaaksesi!
                </ThemedText>
              </>
            )}
          </ThemedView>
        }
      />

      <Modal visible={pendingImage !== null} animationType="slide" transparent onRequestClose={handleCancel}>
        <View style={styles.modalOverlay}>
          <ThemedView style={[styles.modalCard, Shadow]} lightColor={cardColor} darkColor={cardColor}>
            {pendingImage && (
              <Image source={{ uri: pendingImage }} style={styles.modalImage} contentFit="cover" />
            )}
            <TextInput
              style={[styles.captionInput, { color: textColor }]}
              placeholder={CAPTION_PLACEHOLDER}
              placeholderTextColor="#8888"
              value={caption}
              onChangeText={setCaption}
            />
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalCancelButton, saving && styles.buttonDisabled]}
                onPress={handleCancel}
                disabled={saving}>
                <ThemedText>Peruuta</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalSaveButton, saving && styles.buttonDisabled]}
                onPress={handleSave}
                disabled={saving}>
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText style={styles.modalSaveButtonText}>Jaa feediin</ThemedText>
                )}
              </Pressable>
            </View>
          </ThemedView>
        </View>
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
  },
  headerSection: {
    gap: 8,
    paddingBottom: 8,
  },
  subtitle: {
    opacity: 0.6,
    marginBottom: 12,
  },
  logButtonWrap: {
    alignSelf: 'center',
    marginBottom: 20,
  },
  logButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  logButtonEmoji: {
    fontSize: 32,
  },
  logButtonPlus: {
    fontSize: 32,
    fontWeight: '700',
    color: '#fff',
  },
  todayStat: {
    alignItems: 'center',
    alignSelf: 'center',
    gap: 2,
    marginBottom: 28,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 20,
  },
  todayStatValue: {
    fontSize: 32,
  },
  todayStatLabel: {
    marginTop: 2,
  },
  feedTitle: {
    marginBottom: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
  },
  cardImage: {
    width: 56,
    height: 56,
    borderRadius: 12,
  },
  cardBody: {
    flex: 1,
    gap: 2,
  },
  cardTime: {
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
