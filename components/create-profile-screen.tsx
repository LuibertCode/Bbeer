import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AccentGradient, Shadow } from '@/constants/theme';
import { useProfile } from '@/contexts/profile-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemeColor } from '@/hooks/use-theme-color';
import { getErrorMessage } from '@/lib/format';

export function CreateProfileScreen() {
  const { createProfile } = useProfile();
  const scheme = useColorScheme() ?? 'light';
  const textColor = useThemeColor({}, 'text');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const tint = useThemeColor({}, 'tint');
  const tintSoft = useThemeColor({}, 'tintSoft');

  const [username, setUsername] = useState('');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickAvatar = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Could not open gallery', 'Allow photo access to set a profile picture.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      mediaTypes: ['images'],
      quality: 0.7,
    });

    if (!result.canceled && result.assets[0]) {
      setAvatarUri(result.assets[0].uri);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await createProfile(username.trim(), avatarUri);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <View style={styles.content}>
          <ThemedText type="title" style={styles.title}>
            🍻 Choose a username
          </ThemedText>
          <ThemedText style={styles.subtitle}>
            Your friends will find you by this name. 3-20 characters: letters, numbers, or underscores.
          </ThemedText>

          <ThemedView style={[styles.card, { backgroundColor: cardColor, borderColor }]} elevated>
            <Pressable onPress={pickAvatar} style={styles.avatarPickerWrap}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.avatarPicker} contentFit="cover" />
              ) : (
                <View style={[styles.avatarPicker, styles.avatarPickerEmpty, { backgroundColor: tintSoft }]}>
                  <ThemedText style={{ color: tint }}>Add photo</ThemedText>
                </View>
              )}
            </Pressable>

            <TextInput
              value={username}
              onChangeText={setUsername}
              placeholder="e.g. johndoe123"
              placeholderTextColor="#8888"
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, { color: textColor, borderColor }]}
            />

            {error ? <ThemedText style={styles.errorText}>{error}</ThemedText> : null}

            <Pressable
              onPress={handleSubmit}
              disabled={submitting || username.trim().length === 0}
              style={({ pressed }) => [
                styles.submitWrap,
                { opacity: pressed || submitting || username.trim().length === 0 ? 0.85 : 1 },
              ]}>
              <LinearGradient
                colors={AccentGradient[scheme]}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={[styles.submitButton, Shadow]}>
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText style={styles.submitButtonText}>Continue</ThemedText>
                )}
              </LinearGradient>
            </Pressable>
          </ThemedView>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 8,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    opacity: 0.6,
    marginBottom: 24,
  },
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 12,
  },
  avatarPickerWrap: {
    alignSelf: 'center',
    marginBottom: 4,
  },
  avatarPicker: {
    width: 88,
    height: 88,
    borderRadius: 44,
  },
  avatarPickerEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
  },
  errorText: {
    color: '#D64545',
    fontSize: 13,
  },
  submitWrap: {
    marginTop: 4,
  },
  submitButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 14,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});
