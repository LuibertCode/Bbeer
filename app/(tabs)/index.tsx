import { useFocusEffect } from '@react-navigation/native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BeerEngagement } from '@/components/beer-engagement';
import { EveningHistoryRow } from '@/components/evening-history-row';
import { ImageViewerModal } from '@/components/image-viewer-modal';
import { CAPTION_PLACEHOLDER, LogBeerModal, useLogBeerFlow } from '@/components/log-beer-flow';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { AccentGradient, Shadow } from '@/constants/theme';
import { type FeedEntry, useBeer } from '@/contexts/beer-context';
import { useEvening } from '@/contexts/evening-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemeColor } from '@/hooks/use-theme-color';
import { formatDate, formatDateTime, getErrorMessage } from '@/lib/format';

function FeedItemAvatar({ username, avatarUrl }: { username: string; avatarUrl: string | null }) {
  if (avatarUrl) {
    return <Image source={{ uri: avatarUrl }} style={styles.cardAvatar} contentFit="cover" />;
  }

  return (
    <View style={[styles.cardAvatar, styles.cardAvatarFallback]}>
      <ThemedText style={styles.cardAvatarFallbackText}>{username.slice(0, 2).toUpperCase()}</ThemedText>
    </View>
  );
}

function FeedItem({ entry }: { entry: FeedEntry }) {
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const [viewingImage, setViewingImage] = useState<string | null>(null);

  return (
    <ThemedView
      style={[styles.card, { backgroundColor: cardColor, borderColor }]}
      elevated>
      <View style={styles.cardImageWrap}>
        <Pressable onPress={() => setViewingImage(entry.imageUri)}>
          <Image source={{ uri: entry.imageUri }} style={styles.cardImage} contentFit="cover" />
        </Pressable>
        <LinearGradient colors={['#000000AA', 'transparent']} style={styles.cardImageScrim} pointerEvents="none" />
        <Pressable
          onPress={() => router.push({ pathname: '/friend', params: { id: entry.userId } })}
          hitSlop={8}
          style={styles.cardUsernameWrap}>
          <FeedItemAvatar username={entry.username} avatarUrl={entry.avatarUrl} />
          <ThemedText style={styles.cardUsername}>@{entry.username}</ThemedText>
        </Pressable>
      </View>
      <View style={styles.cardBody}>
        <ThemedText type="defaultSemiBold">{entry.caption}</ThemedText>
        <ThemedText style={styles.cardTime}>{formatDateTime(entry.timestamp)}</ThemedText>
        <BeerEngagement beerId={entry.id} />
      </View>
      <ImageViewerModal imageUri={viewingImage} onClose={() => setViewingImage(null)} />
    </ThemedView>
  );
}

function EveningBanner({
  onStartPress,
  onJoinPress,
}: {
  onStartPress: () => void;
  onJoinPress: () => void;
}) {
  const { activeEvening, isHost, endEvening, deleteEvening, leaveEvening } = useEvening();
  const { refreshFeed } = useBeer();
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const tint = useThemeColor({}, 'tint');
  const tintSoft = useThemeColor({}, 'tintSoft');
  const [ending, setEnding] = useState(false);

  const handleLeave = () => {
    if (!activeEvening) return;
    Alert.alert('Leave evening', `Leave "${activeEvening.name}"? You'll need the join code to rejoin.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          setEnding(true);
          try {
            await leaveEvening();
          } catch (error) {
            Alert.alert('Failed to leave evening', getErrorMessage(error));
          } finally {
            setEnding(false);
          }
        },
      },
    ]);
  };

  const handleEnd = () => {
    if (!activeEvening) return;
    Alert.alert(
      'End evening',
      "Save the evening to your history, or delete it entirely? Saved, the photos stay visible in the evening's own feed; deleted, they move back into everyone's normal feed.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setEnding(true);
            try {
              await deleteEvening(activeEvening.id);
              await refreshFeed();
            } catch (error) {
              Alert.alert('Failed to delete evening', getErrorMessage(error));
            } finally {
              setEnding(false);
            }
          },
        },
        {
          text: 'Save to history',
          onPress: async () => {
            setEnding(true);
            try {
              await endEvening();
            } catch (error) {
              Alert.alert('Failed to end evening', getErrorMessage(error));
            } finally {
              setEnding(false);
            }
          },
        },
      ]
    );
  };

  if (!activeEvening) {
    return (
      <View style={styles.eveningButtonRow}>
        <Pressable
          onPress={onStartPress}
          style={({ pressed }) => [
            styles.eveningActionButton,
            { backgroundColor: tint, opacity: pressed ? 0.88 : 1 },
          ]}>
          <IconSymbol name="flame.fill" size={16} color="#fff" />
          <ThemedText style={styles.eveningActionButtonText}>Start evening</ThemedText>
        </Pressable>
        <Pressable
          onPress={onJoinPress}
          style={({ pressed }) => [
            styles.eveningActionButtonOutline,
            { borderColor, opacity: pressed ? 0.7 : 1 },
          ]}>
          <ThemedText type="defaultSemiBold">Join with code</ThemedText>
        </Pressable>
      </View>
    );
  }

  return (
    <ThemedView style={[styles.eveningCard, { backgroundColor: cardColor, borderColor }]} elevated>
      <View style={styles.eveningCardHeader}>
        <ThemedText type="defaultSemiBold">🍻 {activeEvening.name}</ThemedText>
        {isHost && (
          <View style={[styles.eveningHostBadge, { backgroundColor: tintSoft }]}>
            <ThemedText style={[styles.eveningHostBadgeText, { color: tint }]}>Host</ThemedText>
          </View>
        )}
      </View>
      <ThemedText style={styles.eveningCode}>
        {formatDate(activeEvening.createdAt)} · Code: {activeEvening.joinCode}
      </ThemedText>
      <View style={styles.eveningButtonRow}>
        <Pressable
          onPress={() => router.push({ pathname: '/evening', params: { id: activeEvening.id } })}
          style={({ pressed }) => [
            styles.eveningActionButton,
            { backgroundColor: tint, opacity: pressed ? 0.88 : 1 },
          ]}>
          <ThemedText style={styles.eveningActionButtonText}>Open evening feed</ThemedText>
        </Pressable>
        {isHost ? (
          <Pressable
            onPress={handleEnd}
            disabled={ending}
            style={({ pressed }) => [
              styles.eveningActionButtonOutline,
              { borderColor, opacity: pressed || ending ? 0.7 : 1 },
            ]}>
            <ThemedText type="defaultSemiBold">{ending ? 'Ending…' : 'End evening'}</ThemedText>
          </Pressable>
        ) : (
          <Pressable
            onPress={handleLeave}
            disabled={ending}
            style={({ pressed }) => [
              styles.eveningActionButtonOutline,
              { borderColor, opacity: pressed || ending ? 0.7 : 1 },
            ]}>
            <ThemedText type="defaultSemiBold">{ending ? 'Leaving…' : 'Leave evening'}</ThemedText>
          </Pressable>
        )}
      </View>
    </ThemedView>
  );
}

export default function FeedScreen() {
  const { feedEntries, feedLoading, todayCount, refreshFeed } = useBeer();
  const { startEvening, joinEvening, pastEvenings } = useEvening();
  const logBeer = useLogBeerFlow();
  const [startModalVisible, setStartModalVisible] = useState(false);
  const [joinModalVisible, setJoinModalVisible] = useState(false);
  const [eveningName, setEveningName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [eveningSaving, setEveningSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const textColor = useThemeColor({}, 'text');
  const cardColor = useThemeColor({}, 'card');
  const tintSoft = useThemeColor({}, 'tintSoft');
  const scheme = useColorScheme() ?? 'light';

  useFocusEffect(
    useCallback(() => {
      refreshFeed().catch(() => {});
    }, [refreshFeed])
  );

  const handleCloseStartModal = () => {
    if (eveningSaving) return;
    setStartModalVisible(false);
    setEveningName('');
  };

  const handleStartEvening = async () => {
    if (!eveningName.trim()) return;
    setEveningSaving(true);
    try {
      await startEvening(eveningName.trim());
      setStartModalVisible(false);
      setEveningName('');
    } catch (error) {
      Alert.alert('Failed to start evening', getErrorMessage(error));
    } finally {
      setEveningSaving(false);
    }
  };

  const handleCloseJoinModal = () => {
    if (eveningSaving) return;
    setJoinModalVisible(false);
    setJoinCode('');
  };

  const handleJoinEvening = async () => {
    if (!joinCode.trim()) return;
    setEveningSaving(true);
    try {
      await joinEvening(joinCode.trim());
      setJoinModalVisible(false);
      setJoinCode('');
    } catch (error) {
      Alert.alert('Failed to join evening', getErrorMessage(error));
    } finally {
      setEveningSaving(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshFeed();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <FlatList
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        data={feedEntries}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <FeedItem entry={item} />}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        ListHeaderComponent={
          <View style={styles.headerSection}>
            <ThemedText type="title">🍻 Bbeer</ThemedText>
            <ThemedText style={styles.subtitle}>{CAPTION_PLACEHOLDER}</ThemedText>

            <Pressable
              onPress={logBeer.capture}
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
                beers today
              </ThemedText>
            </View>

            <EveningBanner
              onStartPress={() => setStartModalVisible(true)}
              onJoinPress={() => setJoinModalVisible(true)}
            />

            {pastEvenings.length > 0 && (
              <View style={styles.eveningHistorySection}>
                <ThemedText type="eyebrow" style={styles.feedTitle}>
                  Evenings
                </ThemedText>
                {pastEvenings.map((evening) => (
                  <EveningHistoryRow key={evening.id} evening={evening} />
                ))}
              </View>
            )}

            <ThemedText type="eyebrow" style={styles.feedTitle}>
              Feed
            </ThemedText>
          </View>
        }
        ListEmptyComponent={
          <ThemedView style={styles.emptyState}>
            {feedLoading ? (
              <ActivityIndicator />
            ) : (
              <>
                <ThemedText style={styles.emptyEmoji}>🍺</ThemedText>
                <ThemedText style={styles.emptyText}>
                  No beers logged yet. Tap the button above and take a photo to get started!
                </ThemedText>
              </>
            )}
          </ThemedView>
        }
      />

      <LogBeerModal
        visible={logBeer.pendingImage !== null}
        imageUri={logBeer.pendingImage}
        caption={logBeer.caption}
        saving={logBeer.saving}
        onChangeCaption={logBeer.setCaption}
        onCancel={logBeer.cancel}
        onSave={logBeer.save}
      />

      <Modal
        visible={startModalVisible}
        animationType="slide"
        transparent
        onRequestClose={handleCloseStartModal}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ThemedView style={[styles.modalCard, Shadow]} lightColor={cardColor} darkColor={cardColor}>
            <ThemedText type="subtitle">Start evening</ThemedText>
            <TextInput
              style={[styles.captionInput, { color: textColor }]}
              placeholder="e.g. Friday pub crawl"
              placeholderTextColor="#8888"
              value={eveningName}
              onChangeText={setEveningName}
            />
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalCancelButton, eveningSaving && styles.buttonDisabled]}
                onPress={handleCloseStartModal}
                disabled={eveningSaving}>
                <ThemedText>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalSaveButton, eveningSaving && styles.buttonDisabled]}
                onPress={handleStartEvening}
                disabled={eveningSaving}>
                {eveningSaving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText style={styles.modalSaveButtonText}>Start</ThemedText>
                )}
              </Pressable>
            </View>
          </ThemedView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={joinModalVisible}
        animationType="slide"
        transparent
        onRequestClose={handleCloseJoinModal}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ThemedView style={[styles.modalCard, Shadow]} lightColor={cardColor} darkColor={cardColor}>
            <ThemedText type="subtitle">Join evening</ThemedText>
            <TextInput
              style={[styles.captionInput, { color: textColor }]}
              placeholder="Enter code"
              placeholderTextColor="#8888"
              autoCapitalize="characters"
              value={joinCode}
              onChangeText={setJoinCode}
            />
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalCancelButton, eveningSaving && styles.buttonDisabled]}
                onPress={handleCloseJoinModal}
                disabled={eveningSaving}>
                <ThemedText>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalSaveButton, eveningSaving && styles.buttonDisabled]}
                onPress={handleJoinEvening}
                disabled={eveningSaving}>
                {eveningSaving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText style={styles.modalSaveButtonText}>Join</ThemedText>
                )}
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
  eveningButtonRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  eveningActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
  },
  eveningActionButtonText: {
    color: '#fff',
    fontWeight: '700',
  },
  eveningActionButtonOutline: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  eveningCard: {
    padding: 16,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 20,
    gap: 10,
  },
  eveningCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eveningHostBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  eveningHostBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  eveningCode: {
    opacity: 0.7,
    letterSpacing: 1,
  },
  eveningHistorySection: {
    marginBottom: 20,
  },
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 16,
    overflow: 'hidden',
  },
  cardImageWrap: {
    position: 'relative',
  },
  cardImage: {
    width: '100%',
    aspectRatio: 1,
  },
  cardImageScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 72,
  },
  cardUsernameWrap: {
    position: 'absolute',
    top: 10,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  cardAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ffffffaa',
  },
  cardAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#00000066',
  },
  cardAvatarFallbackText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  cardUsername: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
    textShadowColor: '#00000099',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  cardBody: {
    gap: 4,
    padding: 14,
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
