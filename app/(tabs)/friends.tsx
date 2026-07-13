import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useThemeColor } from '@/hooks/use-theme-color';

type Person = {
  id: string;
  name: string;
  initials: string;
  meta: string;
};

const INITIAL_FRIENDS: Person[] = [
  { id: 'f1', name: 'Anna Nieminen', initials: 'AN', meta: '42 kaljaa merkattu' },
  { id: 'f2', name: 'Teemu Korhonen', initials: 'TE', meta: '18 kaljaa merkattu' },
  { id: 'f3', name: 'Essi Laine', initials: 'ES', meta: '97 kaljaa merkattu' },
];

const INITIAL_REQUESTS: Person[] = [
  { id: 'r1', name: 'Jussi Mäkinen', initials: 'JM', meta: '3 yhteistä kaveria' },
  { id: 'r2', name: 'Laura Virtanen', initials: 'LV', meta: '1 yhteinen kaveri' },
];

const SUGGESTIONS: Person[] = [
  { id: 's1', name: 'Petri Salo', initials: 'PS', meta: '5 yhteistä kaveria' },
  { id: 's2', name: 'Nina Hakala', initials: 'NH', meta: '2 yhteistä kaveria' },
  { id: 's3', name: 'Ville Toivonen', initials: 'VT', meta: '7 yhteistä kaveria' },
  { id: 's4', name: 'Reetta Aho', initials: 'RA', meta: '4 yhteistä kaveria' },
];

function Avatar({ initials }: { initials: string }) {
  const tint = useThemeColor({}, 'tint');
  const tintSoft = useThemeColor({}, 'tintSoft');

  return (
    <View style={[styles.avatar, { backgroundColor: tintSoft }]}>
      <ThemedText type="defaultSemiBold" style={{ color: tint }}>
        {initials}
      </ThemedText>
    </View>
  );
}

export default function FriendsScreen() {
  const tint = useThemeColor({}, 'tint');
  const textColor = useThemeColor({}, 'text');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const [query, setQuery] = useState('');
  const [friends, setFriends] = useState(INITIAL_FRIENDS);
  const [requests, setRequests] = useState(INITIAL_REQUESTS);
  const [sentIds, setSentIds] = useState<string[]>([]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return SUGGESTIONS.filter((person) => person.name.toLowerCase().includes(q));
  }, [query]);

  function acceptRequest(person: Person) {
    setRequests((prev) => prev.filter((item) => item.id !== person.id));
    setFriends((prev) => [{ ...person, meta: 'Uusi kaveri' }, ...prev]);
  }

  function declineRequest(id: string) {
    setRequests((prev) => prev.filter((item) => item.id !== id));
  }

  function sendRequest(id: string) {
    setSentIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        <ThemedText type="title">Friends</ThemedText>

        <ThemedView
          style={[styles.searchBar, { backgroundColor: cardColor, borderColor }]}
          elevated>
          <IconSymbol name="magnifyingglass" size={18} color={textColor} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Etsi kavereita"
            placeholderTextColor="#8888"
            style={[styles.searchInput, { color: textColor }]}
          />
        </ThemedView>

        {results.length > 0 && (
          <View style={styles.section}>
            <ThemedText type="eyebrow">Hakutulokset</ThemedText>
            <View style={styles.list}>
              {results.map((person) => {
                const sent = sentIds.includes(person.id);
                return (
                  <ThemedView
                    key={person.id}
                    style={[styles.row, { backgroundColor: cardColor, borderColor }]}
                    elevated>
                    <Avatar initials={person.initials} />
                    <View style={styles.rowText}>
                      <ThemedText type="defaultSemiBold">{person.name}</ThemedText>
                      <ThemedText style={styles.rowMeta}>{person.meta}</ThemedText>
                    </View>
                    <Pressable
                      onPress={() => sendRequest(person.id)}
                      disabled={sent}
                      style={({ pressed }) => [
                        styles.addButton,
                        { backgroundColor: sent ? '#8882' : tint, opacity: pressed ? 0.85 : 1 },
                      ]}>
                      <ThemedText style={[styles.addButtonText, sent && { color: textColor }]}>
                        {sent ? 'Lähetetty' : 'Lisää'}
                      </ThemedText>
                    </Pressable>
                  </ThemedView>
                );
              })}
            </View>
          </View>
        )}

        {requests.length > 0 && (
          <View style={styles.section}>
            <ThemedText type="eyebrow">Seurantapyynnöt</ThemedText>
            <View style={styles.list}>
              {requests.map((person) => (
                <ThemedView
                  key={person.id}
                  style={[styles.row, { backgroundColor: cardColor, borderColor }]}
                  elevated>
                  <Avatar initials={person.initials} />
                  <View style={styles.rowText}>
                    <ThemedText type="defaultSemiBold">{person.name}</ThemedText>
                    <ThemedText style={styles.rowMeta}>{person.meta}</ThemedText>
                  </View>
                  <View style={styles.requestActions}>
                    <Pressable
                      onPress={() => acceptRequest(person)}
                      style={({ pressed }) => [
                        styles.iconButton,
                        { backgroundColor: '#3AA65C22', opacity: pressed ? 0.7 : 1 },
                      ]}>
                      <IconSymbol name="checkmark" size={16} color="#3AA65C" />
                    </Pressable>
                    <Pressable
                      onPress={() => declineRequest(person.id)}
                      style={({ pressed }) => [
                        styles.iconButton,
                        { backgroundColor: '#D6454522', opacity: pressed ? 0.7 : 1 },
                      ]}>
                      <IconSymbol name="xmark" size={16} color="#D64545" />
                    </Pressable>
                  </View>
                </ThemedView>
              ))}
            </View>
          </View>
        )}

        <View style={styles.section}>
          <ThemedText type="eyebrow">Kaverit · {friends.length}</ThemedText>
          <View style={styles.list}>
            {friends.map((person) => (
              <ThemedView
                key={person.id}
                style={[styles.row, { backgroundColor: cardColor, borderColor }]}
                elevated>
                <Avatar initials={person.initials} />
                <View style={styles.rowText}>
                  <ThemedText type="defaultSemiBold">{person.name}</ThemedText>
                  <ThemedText style={styles.rowMeta}>{person.meta}</ThemedText>
                </View>
              </ThemedView>
            ))}
          </View>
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
  rowMeta: {
    fontSize: 13,
    opacity: 0.6,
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
});
