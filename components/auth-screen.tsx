import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AccentGradient, Shadow } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemeColor } from '@/hooks/use-theme-color';

type Mode = 'signIn' | 'signUp';

export function AuthScreen() {
  const { signIn, signUp } = useAuth();
  const scheme = useColorScheme() ?? 'light';
  const textColor = useThemeColor({}, 'text');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');

  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const switchMode = () => {
    setMode((prev) => (prev === 'signIn' ? 'signUp' : 'signIn'));
    setError(null);
    setInfo(null);
  };

  const handleSubmit = async () => {
    setError(null);
    setInfo(null);

    if (!email.trim() || !password) {
      setError('Please fill in both email and password.');
      return;
    }

    setSubmitting(true);
    if (mode === 'signIn') {
      const { error } = await signIn(email.trim(), password);
      if (error) setError(error);
    } else {
      const { error, needsEmailConfirmation } = await signUp(email.trim(), password);
      if (error) {
        setError(error);
      } else if (needsEmailConfirmation) {
        setInfo('Check your email and confirm your account before signing in.');
      }
    }
    setSubmitting(false);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <View style={styles.content}>
          <ThemedText type="title" style={styles.title}>
            🍻 Bbeer
          </ThemedText>
          <ThemedText style={styles.subtitle}>
            {mode === 'signIn' ? 'Sign in to continue' : 'Create an account to get started'}
          </ThemedText>

          <ThemedView style={[styles.card, { backgroundColor: cardColor, borderColor }]} elevated>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              placeholderTextColor="#8888"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              style={[styles.input, { color: textColor, borderColor }]}
            />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor="#8888"
              secureTextEntry
              autoCapitalize="none"
              style={[styles.input, { color: textColor, borderColor }]}
            />

            {error ? <ThemedText style={styles.errorText}>{error}</ThemedText> : null}
            {info ? <ThemedText style={styles.infoText}>{info}</ThemedText> : null}

            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              style={({ pressed }) => [styles.submitWrap, { opacity: pressed || submitting ? 0.85 : 1 }]}>
              <LinearGradient
                colors={AccentGradient[scheme]}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={[styles.submitButton, Shadow]}>
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText style={styles.submitButtonText}>
                    {mode === 'signIn' ? 'Sign in' : 'Create account'}
                  </ThemedText>
                )}
              </LinearGradient>
            </Pressable>
          </ThemedView>

          <Pressable onPress={switchMode} style={styles.switchModeButton}>
            <ThemedText style={styles.switchModeText}>
              {mode === 'signIn' ? "Don't have an account? Create one" : 'Already have an account? Sign in'}
            </ThemedText>
          </Pressable>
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
  infoText: {
    color: '#3AA65C',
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
  switchModeButton: {
    alignSelf: 'center',
    marginTop: 20,
    padding: 8,
  },
  switchModeText: {
    fontSize: 14,
    opacity: 0.7,
  },
});
