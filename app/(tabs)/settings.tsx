import { version } from 'expo/package.json';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol, type IconSymbolName } from '@/components/ui/icon-symbol';
import { useAuth } from '@/contexts/auth-context';
import { useNotificationPrefs } from '@/contexts/notification-context';
import { useProfile } from '@/contexts/profile-context';
import { useThemePreference } from '@/contexts/theme-preference-context';
import { useThemeColor } from '@/hooks/use-theme-color';
import { getErrorMessage } from '@/lib/format';

const FEEDBACK_EMAIL = 'luuhieta@gmail.com';

async function handleFeedbackPress() {
  const url = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent('Bbeer-palaute')}`;
  try {
    const supported = await Linking.canOpenURL(url);
    if (!supported) throw new Error('Sähköpostisovellusta ei löytynyt.');
    await Linking.openURL(url);
  } catch (error) {
    Alert.alert('Sähköpostin avaus epäonnistui', getErrorMessage(error));
  }
}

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
  const { profile, updateUsername, deleteAccount } = useProfile();
  const { forceDarkMode, setForceDarkMode } = useThemePreference();
  const {
    notificationsEnabled,
    notifyFriendEvenings,
    setNotificationsEnabled,
    setNotifyFriendEvenings,
  } = useNotificationPrefs();
  const [notifSaving, setNotifSaving] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [usernameDraft, setUsernameDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const textSecondary = useThemeColor({ light: '#687076', dark: '#9BA1A6' }, 'text');
  const textColor = useThemeColor({}, 'text');
  const cardColor = useThemeColor({}, 'card');

  const openEdit = () => {
    setUsernameDraft(profile?.username ?? '');
    setEditVisible(true);
  };

  const closeEdit = () => {
    if (saving) return;
    setEditVisible(false);
  };

  const handleSaveUsername = async () => {
    setSaving(true);
    try {
      await updateUsername(usernameDraft.trim());
      setEditVisible(false);
    } catch (error) {
      Alert.alert('Tallennus epäonnistui', getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleNotifications = async (value: boolean) => {
    setNotifSaving(true);
    try {
      await setNotificationsEnabled(value);
    } catch (error) {
      Alert.alert('Ilmoitusten muutos epäonnistui', getErrorMessage(error));
    } finally {
      setNotifSaving(false);
    }
  };

  const handleToggleFriendEvenings = async (value: boolean) => {
    setNotifSaving(true);
    try {
      await setNotifyFriendEvenings(value);
    } catch (error) {
      Alert.alert('Asetuksen tallennus epäonnistui', getErrorMessage(error));
    } finally {
      setNotifSaving(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Poista tili',
      'Tämä poistaa tilisi ja kaiken datasi (profiili, kaverit, illat, kaljamerkinnät) pysyvästi. Tätä ei voi perua.',
      [
        { text: 'Peruuta', style: 'cancel' },
        {
          text: 'Poista tili',
          style: 'destructive',
          onPress: async () => {
            setDeletingAccount(true);
            try {
              await deleteAccount();
              await signOut();
            } catch (error) {
              Alert.alert('Tilin poisto epäonnistui', getErrorMessage(error));
              setDeletingAccount(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        <ThemedText type="title">Settings</ThemedText>

        <SettingsSection title="Ilmoitukset">
          <Row
            icon="bell.fill"
            label="Ilmoitukset"
            description="Puhelimen ilmoitukset päälle/pois"
            control={
              <Switch
                value={notificationsEnabled}
                onValueChange={handleToggleNotifications}
                disabled={notifSaving}
              />
            }
          />
          <Row
            icon="person.2.fill"
            label="Kaveri aloittaa illan"
            description="Ilmoitus kun kaveri aloittaa illan"
            control={
              <Switch
                value={notificationsEnabled && notifyFriendEvenings}
                onValueChange={handleToggleFriendEvenings}
                disabled={notifSaving || !notificationsEnabled}
              />
            }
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

        <SettingsSection title="Tili">
          <Row
            icon="person.crop.circle.fill"
            label="Muokkaa profiilia"
            description={profile ? `@${profile.username} · ${session?.user.email}` : session?.user.email}
            control={<IconSymbol name="chevron.right" size={18} color={textSecondary} />}
            onPress={openEdit}
          />
          <Row
            icon="lock.fill"
            label="Yksityisyys"
            control={<IconSymbol name="chevron.right" size={18} color={textSecondary} />}
            onPress={() => router.push('/privacy')}
          />
          <Row icon="rectangle.portrait.and.arrow.right" label="Kirjaudu ulos" onPress={signOut} />
          <Row
            icon="trash.fill"
            label="Poista tili"
            description={deletingAccount ? 'Poistetaan…' : undefined}
            onPress={deletingAccount ? undefined : handleDeleteAccount}
            last
          />
        </SettingsSection>

        <SettingsSection title="Tuki">
          <Row
            icon="questionmark.circle.fill"
            label="Anna palautetta"
            control={<IconSymbol name="chevron.right" size={18} color={textSecondary} />}
            onPress={handleFeedbackPress}
          />
          <Row icon="info.circle.fill" label="Tietoa sovelluksesta" description={`Versio ${version}`} last />
        </SettingsSection>
      </ScrollView>

      <Modal visible={editVisible} animationType="slide" transparent onRequestClose={closeEdit}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ThemedView style={styles.modalCard} lightColor={cardColor} darkColor={cardColor}>
            <ThemedText type="subtitle">Muokkaa profiilia</ThemedText>
            <ThemedText style={styles.modalLabel}>Käyttäjänimi</ThemedText>
            <TextInput
              style={[styles.modalInput, { color: textColor }]}
              placeholder="esim. luukas123"
              placeholderTextColor="#8888"
              autoCapitalize="none"
              autoCorrect={false}
              value={usernameDraft}
              onChangeText={setUsernameDraft}
            />
            <View style={styles.modalButtons}>
              <Pressable
                style={[styles.modalCancelButton, saving && styles.buttonDisabled]}
                onPress={closeEdit}
                disabled={saving}>
                <ThemedText>Peruuta</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalSaveButton, saving && styles.buttonDisabled]}
                onPress={handleSaveUsername}
                disabled={saving || usernameDraft.trim().length === 0}>
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText style={styles.modalSaveButtonText}>Tallenna</ThemedText>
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
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: '#00000088',
  },
  modalCard: {
    padding: 20,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    gap: 10,
  },
  modalLabel: {
    fontSize: 13,
    opacity: 0.6,
    marginTop: 4,
  },
  modalInput: {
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
    marginTop: 8,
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
