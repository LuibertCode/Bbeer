import { useFocusEffect } from '@react-navigation/native';
import { Image } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { type Person, useFriends } from '@/contexts/friends-context';
import { useThemeColor } from '@/hooks/use-theme-color';
import { getErrorMessage } from '@/lib/format';

function Avatar({ username, avatarUrl }: { username: string; avatarUrl: string | null }) {
  const tint = useThemeColor({}, 'tint');
  const tintSoft = useThemeColor({}, 'tintSoft');
  const initials = username.slice(0, 2).toUpperCase();

  if (avatarUrl) {
    return <Image source={{ uri: avatarUrl }} style={styles.avatar} contentFit="cover" />;
  }

  return (
    <View style={[styles.avatar, { backgroundColor: tintSoft }]}>
      <ThemedText type="defaultSemiBold" style={{ color: tint }}>
        {initials}
      </ThemedText>
    </View>
  );
}

export default function FriendsScreen() {
  const {
    friends,
    incomingRequests,
    outgoingRequestIds,
    loading,
    refreshAll,
    searchProfiles,
    sendRequest,
    cancelRequest,
    acceptRequest,
    declineRequest,
    removeFriend,
    blockUser,
  } = useFriends();
  const tint = useThemeColor({}, 'tint');
  const textColor = useThemeColor({}, 'text');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Person[]>([]);
  const [searching, setSearching] = useState(false);
  const [pendingIds, setPendingIds] = useState<string[]>([]);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timeout = setTimeout(() => {
      searchProfiles(q)
        .then((people) => {
          if (!cancelled) setResults(people);
        })
        .catch((error) => {
          if (!cancelled) Alert.alert('Search failed', getErrorMessage(error));
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [query, searchProfiles]);

  useFocusEffect(
    useCallback(() => {
      refreshAll().catch(() => {});
    }, [refreshAll])
  );

  const withPending = async (id: string, action: () => Promise<void>) => {
    setPendingIds((prev) => [...prev, id]);
    try {
      await action();
    } catch (error) {
      Alert.alert('Action failed', getErrorMessage(error));
    } finally {
      setPendingIds((prev) => prev.filter((p) => p !== id));
    }
  };

  const handleRemoveFriend = (person: Person) => {
    Alert.alert('Remove friend', `Are you sure you want to remove @${person.username} from your friends?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => withPending(person.id, () => removeFriend(person.id)),
      },
    ]);
  };

  const handleBlockUser = (person: Person) => {
    Alert.alert(
      'Block user',
      `Are you sure you want to block @${person.username}? The friendship will be removed, and they won't be able to find you in search or send requests. You can unblock them later under Settings -> Privacy.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: () => withPending(person.id, () => blockUser(person.id)),
        },
      ]
    );
  };

  const friendIds = new Set(friends.map((f) => f.id));
  const incomingIds = new Set(incomingRequests.map((r) => r.id));

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        <ThemedText type="title">Friends</ThemedText>

        <ThemedView style={[styles.searchBar, { backgroundColor: cardColor, borderColor }]} elevated>
          <IconSymbol name="magnifyingglass" size={18} color={textColor} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search by username"
            placeholderTextColor="#8888"
            autoCapitalize="none"
            style={[styles.searchInput, { color: textColor }]}
          />
        </ThemedView>

        {query.trim().length > 0 && (
          <View style={styles.section}>
            <ThemedText type="eyebrow">Search results</ThemedText>
            {searching ? (
              <ActivityIndicator />
            ) : results.length === 0 ? (
              <ThemedText style={styles.emptyText}>No results.</ThemedText>
            ) : (
              <View style={styles.list}>
                {results.map((person) => {
                  const isFriend = friendIds.has(person.id);
                  const isIncoming = incomingIds.has(person.id);
                  const isOutgoing = outgoingRequestIds.includes(person.id);
                  const isBusy = pendingIds.includes(person.id);

                  return (
                    <ThemedView
                      key={person.id}
                      style={[styles.row, { backgroundColor: cardColor, borderColor }]}
                      elevated>
                      <Avatar username={person.username} avatarUrl={person.avatarUrl} />
                      <View style={styles.rowText}>
                        <ThemedText type="defaultSemiBold">{person.username}</ThemedText>
                      </View>
                      {isFriend ? (
                        <ThemedText style={styles.friendLabel}>Friend</ThemedText>
                      ) : isIncoming ? (
                        <Pressable
                          onPress={() => withPending(person.id, () => acceptRequest(person.id))}
                          disabled={isBusy}
                          style={({ pressed }) => [
                            styles.addButton,
                            { backgroundColor: tint, opacity: pressed || isBusy ? 0.85 : 1 },
                          ]}>
                          <ThemedText style={styles.addButtonText}>Accept</ThemedText>
                        </Pressable>
                      ) : (
                        <Pressable
                          onPress={() =>
                            withPending(person.id, () =>
                              isOutgoing ? cancelRequest(person.id) : sendRequest(person.id)
                            )
                          }
                          disabled={isBusy}
                          style={({ pressed }) => [
                            styles.addButton,
                            { backgroundColor: isOutgoing ? '#8882' : tint, opacity: pressed ? 0.85 : 1 },
                          ]}>
                          <ThemedText style={[styles.addButtonText, isOutgoing && { color: textColor }]}>
                            {isOutgoing ? 'Cancel' : 'Add'}
                          </ThemedText>
                        </Pressable>
                      )}
                    </ThemedView>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {incomingRequests.length > 0 && (
          <View style={styles.section}>
            <ThemedText type="eyebrow">Friend requests</ThemedText>
            <View style={styles.list}>
              {incomingRequests.map((person) => (
                <ThemedView
                  key={person.id}
                  style={[styles.row, { backgroundColor: cardColor, borderColor }]}
                  elevated>
                  <Avatar username={person.username} avatarUrl={person.avatarUrl} />
                  <View style={styles.rowText}>
                    <ThemedText type="defaultSemiBold">{person.username}</ThemedText>
                  </View>
                  <View style={styles.requestActions}>
                    <Pressable
                      onPress={() => withPending(person.id, () => acceptRequest(person.id))}
                      disabled={pendingIds.includes(person.id)}
                      style={({ pressed }) => [
                        styles.iconButton,
                        { backgroundColor: '#3AA65C22', opacity: pressed ? 0.7 : 1 },
                      ]}>
                      <IconSymbol name="checkmark" size={16} color="#3AA65C" />
                    </Pressable>
                    <Pressable
                      onPress={() => withPending(person.id, () => declineRequest(person.id))}
                      disabled={pendingIds.includes(person.id)}
                      style={({ pressed }) => [
                        styles.iconButton,
                        { backgroundColor: '#D6454522', opacity: pressed ? 0.7 : 1 },
                      ]}>
                      <IconSymbol name="xmark" size={16} color="#D64545" />
                    </Pressable>
                    <Pressable
                      onPress={() => handleBlockUser(person)}
                      disabled={pendingIds.includes(person.id)}
                      hitSlop={8}
                      style={({ pressed }) => [
                        styles.iconButton,
                        { backgroundColor: '#D6454522', opacity: pressed ? 0.7 : 1 },
                      ]}>
                      <IconSymbol name="hand.raised.fill" size={16} color="#D64545" />
                    </Pressable>
                  </View>
                </ThemedView>
              ))}
            </View>
          </View>
        )}

        <View style={styles.section}>
          <ThemedText type="eyebrow">Friends · {friends.length}</ThemedText>
          {loading ? (
            <ActivityIndicator />
          ) : friends.length === 0 ? (
            <ThemedText style={styles.emptyText}>
              No friends yet. Search by username above and send a request.
            </ThemedText>
          ) : (
            <View style={styles.list}>
              {friends.map((person) => (
                <ThemedView
                  key={person.id}
                  style={[styles.row, { backgroundColor: cardColor, borderColor }]}
                  elevated>
                  <Avatar username={person.username} avatarUrl={person.avatarUrl} />
                  <View style={styles.rowText}>
                    <ThemedText type="defaultSemiBold">{person.username}</ThemedText>
                  </View>
                  <View style={styles.requestActions}>
                    <Pressable
                      onPress={() => handleRemoveFriend(person)}
                      disabled={pendingIds.includes(person.id)}
                      hitSlop={8}
                      style={({ pressed }) => [
                        styles.iconButton,
                        { backgroundColor: '#D6454522', opacity: pressed ? 0.7 : 1 },
                      ]}>
                      <IconSymbol name="trash.fill" size={16} color="#D64545" />
                    </Pressable>
                    <Pressable
                      onPress={() => handleBlockUser(person)}
                      disabled={pendingIds.includes(person.id)}
                      hitSlop={8}
                      style={({ pressed }) => [
                        styles.iconButton,
                        { backgroundColor: '#D6454522', opacity: pressed ? 0.7 : 1 },
                      ]}>
                      <IconSymbol name="hand.raised.fill" size={16} color="#D64545" />
                    </Pressable>
                  </View>
                </ThemedView>
              ))}
            </View>
          )}
        </View>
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
    gap: 20,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
  },
  section: {
    gap: 10,
  },
  list: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButton: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  friendLabel: {
    fontSize: 13,
    opacity: 0.6,
  },
  requestActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    opacity: 0.6,
    fontSize: 14,
  },
});
