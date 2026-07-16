import { version } from 'expo/package.json';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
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
  const url = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent('Bbeer feedback')}`;
  try {
    const supported = await Linking.canOpenURL(url);
    if (!supported) throw new Error('No email app found.');
    await Linking.openURL(url);
  } catch (error) {
    Alert.alert('Failed to open email', getErrorMessage(error));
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
  const { profile, updateUsername, uploadAvatar, deleteAccount } = useProfile();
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
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const textSecondary = useThemeColor({ light: '#687076', dark: '#9BA1A6' }, 'text');
  const textColor = useThemeColor({}, 'text');
  const cardColor = useThemeColor({}, 'card');
  const tint = useThemeColor({}, 'tint');
  const tintSoft = useThemeColor({}, 'tintSoft');

  const openEdit = () => {
    setUsernameDraft(profile?.username ?? '');
    setEditVisible(true);
  };

  const closeEdit = () => {
    if (saving) return;
    setEditVisible(false);
  };

  const handlePickAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Could not open gallery', 'Allow photo access to change your profile picture.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;

    setAvatarSaving(true);
    try {
      await uploadAvatar(result.assets[0].uri);
    } catch (error) {
      Alert.alert('Failed to update photo', getErrorMessage(error));
    } finally {
      setAvatarSaving(false);
    }
  };

  const handleSaveUsername = async () => {
    setSaving(true);
    try {
      await updateUsername(usernameDraft.trim());
      setEditVisible(false);
    } catch (error) {
      Alert.alert('Save failed', getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleNotifications = async (value: boolean) => {
    setNotifSaving(true);
    try {
      await setNotificationsEnabled(value);
    } catch (error) {
      Alert.alert('Failed to change notifications', getErrorMessage(error));
    } finally {
      setNotifSaving(false);
    }
  };

  const handleToggleFriendEvenings = async (value: boolean) => {
    setNotifSaving(true);
    try {
      await setNotifyFriendEvenings(value);
    } catch (error) {
      Alert.alert('Failed to save setting', getErrorMessage(error));
    } finally {
      setNotifSaving(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete account',
      'This will permanently delete your account and all your data (profile, friends, evenings, beer entries). This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            setDeletingAccount(true);
            try {
              await deleteAccount();
              await signOut();
            } catch (error) {
              Alert.alert('Failed to delete account', getErrorMessage(error));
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

        <SettingsSection title="Notifications">
          <Row
            icon="bell.fill"
            label="Notifications"
            description="Turn phone notifications on/off"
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
            label="Friend starts an evening"
            description="Notify me when a friend starts an evening"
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

        <SettingsSection title="Appearance">
          <Row
            icon="moon.fill"
            label="Force dark mode"
            description="Override the system setting"
            control={<Switch value={forceDarkMode} onValueChange={setForceDarkMode} />}
            last
          />
        </SettingsSection>

        <SettingsSection title="Account">
          <Row
            icon="person.crop.circle.fill"
            label="Edit profile"
            description={profile ? `@${profile.username} · ${session?.user.email}` : session?.user.email}
            control={<IconSymbol name="chevron.right" size={18} color={textSecondary} />}
            onPress={openEdit}
          />
          <Row
            icon="lock.fill"
            label="Privacy"
            control={<IconSymbol name="chevron.right" size={18} color={textSecondary} />}
            onPress={() => router.push('/privacy')}
          />
          <Row icon="rectangle.portrait.and.arrow.right" label="Sign out" onPress={signOut} />
          <Row
            icon="trash.fill"
            label="Delete account"
            description={deletingAccount ? 'Deleting…' : undefined}
            onPress={deletingAccount ? undefined : handleDeleteAccount}
            last
          />
        </SettingsSection>

        <SettingsSection title="Support">
          <Row
            icon="questionmark.circle.fill"
            label="Send feedback"
            control={<IconSymbol name="chevron.right" size={18} color={textSecondary} />}
            onPress={handleFeedbackPress}
          />
          <Row icon="info.circle.fill" label="About this app" description={`Version ${version}`} last />
        </SettingsSection>
      </ScrollView>

      <Modal visible={editVisible} animationType="slide" transparent onRequestClose={closeEdit}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ThemedView style={styles.modalCard} lightColor={cardColor} darkColor={cardColor}>
            <ThemedText type="subtitle">Edit profile</ThemedText>

            <Pressable onPress={handlePickAvatar} disabled={avatarSaving} style={styles.avatarPickerWrap}>
              {profile?.avatarUrl ? (
                <Image source={{ uri: profile.avatarUrl }} style={styles.avatarPicker} contentFit="cover" />
              ) : (
                <View style={[styles.avatarPicker, styles.avatarPickerEmpty, { backgroundColor: tintSoft }]}>
                  <ThemedText style={{ color: tint }}>
                    {(profile?.username ?? '?').slice(0, 2).toUpperCase()}
                  </ThemedText>
                </View>
              )}
              {avatarSaving && (
                <View style={[styles.avatarPicker, styles.avatarPickerOverlay]}>
                  <ActivityIndicator color="#fff" />
                </View>
              )}
              <ThemedText style={styles.avatarPickerLabel}>Change photo</ThemedText>
            </Pressable>

            <ThemedText style={styles.modalLabel}>Username</ThemedText>
            <TextInput
              style={[styles.modalInput, { color: textColor }]}
              placeholder="e.g. johndoe123"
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
                <ThemedText>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.modalSaveButton, saving && styles.buttonDisabled]}
                onPress={handleSaveUsername}
                disabled={saving || usernameDraft.trim().length === 0}>
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText style={styles.modalSaveButtonText}>Save</ThemedText>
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
  avatarPickerWrap: {
    alignSelf: 'center',
    alignItems: 'center',
    gap: 6,
  },
  avatarPicker: {
    width: 76,
    height: 76,
    borderRadius: 38,
  },
  avatarPickerEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPickerOverlay: {
    position: 'absolute',
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#00000066',
  },
  avatarPickerLabel: {
    fontSize: 13,
    opacity: 0.6,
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
