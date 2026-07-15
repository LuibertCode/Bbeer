import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet } from 'react-native';
import 'react-native-reanimated';

import { AuthScreen } from '@/components/auth-screen';
import { CreateProfileScreen } from '@/components/create-profile-screen';
import { SetNewPasswordScreen } from '@/components/set-new-password-screen';
import { ThemedView } from '@/components/themed-view';
import { AuthProvider, useAuth } from '@/contexts/auth-context';
import { BeerProvider } from '@/contexts/beer-context';
import { EngagementProvider } from '@/contexts/engagement-context';
import { EveningProvider } from '@/contexts/evening-context';
import { FriendsProvider } from '@/contexts/friends-context';
import { NotificationProvider } from '@/contexts/notification-context';
import { ProfileProvider, useProfile } from '@/contexts/profile-context';
import { ThemePreferenceProvider } from '@/contexts/theme-preference-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemeColor } from '@/hooks/use-theme-color';

export const unstable_settings = {
  anchor: '(tabs)',
};

function ProfileGate() {
  const { profile, loading } = useProfile();
  const tint = useThemeColor({}, 'tint');

  if (loading) {
    return (
      <ThemedView style={styles.loading}>
        <ActivityIndicator size="large" color={tint} />
      </ThemedView>
    );
  }

  if (!profile) {
    return <CreateProfileScreen />;
  }

  return (
    <FriendsProvider>
      <EveningProvider>
        <BeerProvider>
          <EngagementProvider>
            <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="evening" options={{ title: 'Evening feed' }} />
              <Stack.Screen name="friend" options={{ title: 'Profile' }} />
              <Stack.Screen name="privacy" options={{ title: 'Privacy' }} />
            </Stack>
          </EngagementProvider>
        </BeerProvider>
      </EveningProvider>
    </FriendsProvider>
  );
}

function AppGate() {
  const { session, loading, passwordRecovery } = useAuth();
  const tint = useThemeColor({}, 'tint');

  if (loading) {
    return (
      <ThemedView style={styles.loading}>
        <ActivityIndicator size="large" color={tint} />
      </ThemedView>
    );
  }

  // Checked before the normal !session branch: the recovery link's deep
  // link already exchanged a code for a real session, but the user still
  // needs to set a new password before doing anything else in the app.
  if (passwordRecovery) {
    return <SetNewPasswordScreen />;
  }

  if (!session) {
    return <AuthScreen />;
  }

  return (
    <ProfileProvider>
      <NotificationProvider>
        <ProfileGate />
      </NotificationProvider>
    </ProfileProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemePreferenceProvider>
      <ThemedRootLayout />
    </ThemePreferenceProvider>
  );
}

function ThemedRootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <AppGate />
        <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      </AuthProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
