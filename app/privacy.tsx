import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { type Person, useFriends } from '@/contexts/friends-context';
import { useProfile } from '@/contexts/profile-context';
import { useThemeColor } from '@/hooks/use-theme-color';
import { getErrorMessage } from '@/lib/format';

function Section({ title, children }: { title: string; children: ReactNode }) {
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');

  return (
    <View style={styles.section}>
      <ThemedText type="eyebrow" style={styles.sectionTitle}>
        {title}
      </ThemedText>
      <ThemedView style={[styles.sectionBody, { backgroundColor: cardColor, borderColor }]} elevated>
        {children}
      </ThemedView>
    </View>
  );
}

function BlockedRow({ person, onUnblock, last }: { person: Person; onUnblock: () => void; last?: boolean }) {
  const dividerColor = useThemeColor({}, 'border');

  return (
    <View style={[styles.row, !last && [styles.rowDivider, { borderBottomColor: dividerColor }]]}>
      <ThemedText style={styles.rowUsername}>@{person.username}</ThemedText>
      <Pressable onPress={onUnblock} hitSlop={8}>
        <ThemedText type="link">Poista esto</ThemedText>
      </Pressable>
    </View>
  );
}

export default function PrivacyScreen() {
  const { profile, setDiscoverable } = useProfile();
  const { blockedUsers, unblockUser } = useFriends();
  const [discoverableSaving, setDiscoverableSaving] = useState(false);
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const textSecondary = useThemeColor({ light: '#687076', dark: '#9BA1A6' }, 'text');

  const handleToggleDiscoverable = async (value: boolean) => {
    setDiscoverableSaving(true);
    try {
      await setDiscoverable(value);
    } catch (error) {
      Alert.alert('Asetuksen tallennus epäonnistui', getErrorMessage(error));
    } finally {
      setDiscoverableSaving(false);
    }
  };

  const handleUnblock = (person: Person) => {
    setPendingIds((prev) => [...prev, person.id]);
    unblockUser(person.id)
      .catch((error) => Alert.alert('Eston poisto epäonnistui', getErrorMessage(error)))
      .finally(() => setPendingIds((prev) => prev.filter((id) => id !== person.id)));
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        <Section title="Näkyvyys">
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <IconSymbol name="magnifyingglass" size={18} color={textSecondary} />
            </View>
            <View style={styles.rowText}>
              <ThemedText type="default">Näy kaverihaussa</ThemedText>
              <ThemedText style={styles.rowDescription}>
                Muut käyttäjät löytävät profiilisi kun he etsivät käyttäjänimellä
              </ThemedText>
            </View>
            <Switch
              value={profile?.discoverable ?? true}
              onValueChange={handleToggleDiscoverable}
              disabled={discoverableSaving}
            />
          </View>
        </Section>

        <Section title={`Estetyt käyttäjät · ${blockedUsers.length}`}>
          {blockedUsers.length === 0 ? (
            <View style={styles.row}>
              <ThemedText style={styles.emptyText}>Et ole estänyt ketään.</ThemedText>
            </View>
          ) : (
            blockedUsers.map((person, index) => (
              <View key={person.id}>
                {pendingIds.includes(person.id) ? (
                  <View style={styles.row}>
                    <ActivityIndicator />
                  </View>
                ) : (
                  <BlockedRow
                    person={person}
                    onUnblock={() => handleUnblock(person)}
                    last={index === blockedUsers.length - 1}
                  />
                )}
              </View>
            ))
          )}
        </Section>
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
    paddingTop: 16,
    paddingBottom: 32,
    gap: 20,
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    paddingHorizontal: 4,
  },
  sectionBody: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  rowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowDescription: {
    fontSize: 13,
    opacity: 0.6,
  },
  rowUsername: {
    flex: 1,
  },
  emptyText: {
    opacity: 0.6,
    fontSize: 14,
  },
});
