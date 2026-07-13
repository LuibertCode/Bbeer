import { version } from 'expo/package.json';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { useAuth } from '@/contexts/auth-context';
import { useThemeColor } from '@/hooks/use-theme-color';

function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');

  return (
    <View style={styles.section}>
      <ThemedText type="eyebrow" style={styles.sectionTitle}>
        {title}
      </ThemedText>
      <ThemedView
        style={[styles.sectionBody, { backgroundColor: cardColor, borderColor }]}
        elevated>
        {children}
      </ThemedView>
    </View>
  );
}

function Row({
  icon,
  label,
  description,
  control,
  onPress,
  last,
}: {
  icon: IconSymbolName;
  label: string;
  description?: string;
  control?: ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  const tint = useThemeColor({}, 'tint');
  const tintSoft = useThemeColor({}, 'tintSoft');
  const dividerColor = useThemeColor({}, 'border');

  const content = (
    <View style={[styles.row, !last && [styles.rowDivider, { borderBottomColor: dividerColor }]]}>
      <View style={[styles.rowIcon, { backgroundColor: tintSoft }]}>
        <IconSymbol name={icon} size={18} color={tint} />
      </View>
      <View style={styles.rowText}>
        <ThemedText type="default">{label}</ThemedText>
        {description ? <ThemedText style={styles.rowDescription}>{description}</ThemedText> : null}
      </View>
      {control}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      {content}
    </Pressable>
  );
}

export default function SettingsScreen() {
  const { session, signOut } = useAuth();
  const [notifications, setNotifications] = useState(true);
  const [friendActivity, setFriendActivity] = useState(true);
  const [forceDarkMode, setForceDarkMode] = useState(false);
  const [metricUnits, setMetricUnits] = useState(true);
  const textSecondary = useThemeColor({ light: '#687076', dark: '#9BA1A6' }, 'text');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        <ThemedText type="title">Settings</ThemedText>

        <SettingsSection title="Ilmoitukset">
          <Row
            icon="bell.fill"
            label="Ilmoitukset"
            description="Muistutukset ja päivitykset"
            control={<Switch value={notifications} onValueChange={setNotifications} />}
          />
          <Row
            icon="person.2.fill"
            label="Kavereiden aktiviteetti"
            description="Kun kaveri kirjaa uuden oluen"
            control={<Switch value={friendActivity} onValueChange={setFriendActivity} />}
            last
          />
        </SettingsSection>

        <SettingsSection title="Ulkoasu">
          <Row
            icon="moon.fill"
            label="Pakota tumma tila"
            description="Ohita järjestelmän asetus"
            control={<Switch value={forceDarkMode} onValueChange={setForceDarkMode} />}
            last
          />
        </SettingsSection>

        <SettingsSection title="Yksiköt">
          <Row
            icon="ruler.fill"
            label="Mittayksiköt"
            description={metricUnits ? 'Senttilitrat (cl)' : 'Unssit (oz)'}
            control={<Switch value={metricUnits} onValueChange={setMetricUnits} />}
            last
          />
        </SettingsSection>

        <SettingsSection title="Tili">
          <Row
            icon="person.crop.circle.fill"
            label="Muokkaa profiilia"
            description={session?.user.email}
            control={<IconSymbol name="chevron.right" size={18} color={textSecondary} />}
            onPress={() => {}}
          />
          <Row
            icon="lock.fill"
            label="Yksityisyys"
            control={<IconSymbol name="chevron.right" size={18} color={textSecondary} />}
            onPress={() => {}}
          />
          <Row icon="rectangle.portrait.and.arrow.right" label="Kirjaudu ulos" onPress={signOut} last />
        </SettingsSection>

        <SettingsSection title="Tuki">
          <Row
            icon="questionmark.circle.fill"
            label="Anna palautetta"
            control={<IconSymbol name="chevron.right" size={18} color={textSecondary} />}
            onPress={() => {}}
          />
          <Row icon="info.circle.fill" label="Tietoa sovelluksesta" description={`Versio ${version}`} last />
        </SettingsSection>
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
    borderRadius: 11,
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
  pressed: {
    opacity: 0.7,
  },
});
