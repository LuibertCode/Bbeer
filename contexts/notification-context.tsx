import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { createContext, PropsWithChildren, useContext, useEffect, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/lib/supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type NotificationContextValue = {
  loading: boolean;
  notificationsEnabled: boolean;
  notifyFriendEvenings: boolean;
  setNotificationsEnabled: (value: boolean) => Promise<void>;
  setNotifyFriendEvenings: (value: boolean) => Promise<void>;
};

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

async function requestPushToken(): Promise<string> {
  const current = await Notifications.getPermissionsAsync();
  let status = current.status;
  if (status !== 'granted') {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== 'granted') {
    throw new Error('Notification permission was not granted. Enable notifications in your device settings.');
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) {
    throw new Error(
      "The app isn't linked to an EAS project yet, so a push token can't be fetched. Run \"eas init\" in the project root."
    );
  }

  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  return data;
}

export function NotificationProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const userId = session!.user.id;

  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [notificationsEnabled, setNotificationsEnabledState] = useState(false);
  const [notifyFriendEvenings, setNotifyFriendEveningsState] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    supabase
      .from('push_tokens')
      .select('token, notifications_enabled, notify_friend_evenings')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && data) {
          setToken(data.token);
          setNotificationsEnabledState(data.notifications_enabled);
          setNotifyFriendEveningsState(data.notify_friend_evenings);
        }
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const setNotificationsEnabled = async (value: boolean) => {
    if (value) {
      // Throws if permission is denied or no EAS project is linked yet --
      // callers surface that as an alert and leave the switch off.
      const pushToken = await requestPushToken();
      const { error } = await supabase
        .from('push_tokens')
        .upsert(
          { user_id: userId, token: pushToken, notifications_enabled: true, notify_friend_evenings: notifyFriendEvenings },
          { onConflict: 'user_id' }
        );
      if (error) throw error;

      setToken(pushToken);
      setNotificationsEnabledState(true);
      return;
    }

    // Never got as far as owning a token, so there's nothing to update.
    if (token) {
      const { error } = await supabase
        .from('push_tokens')
        .update({ notifications_enabled: false })
        .eq('user_id', userId);
      if (error) throw error;
    }
    setNotificationsEnabledState(false);
  };

  const setNotifyFriendEvenings = async (value: boolean) => {
    setNotifyFriendEveningsState(value);
    if (token) {
      const { error } = await supabase
        .from('push_tokens')
        .update({ notify_friend_evenings: value })
        .eq('user_id', userId);
      if (error) throw error;
    }
  };

  return (
    <NotificationContext.Provider
      value={{
        loading,
        notificationsEnabled,
        notifyFriendEvenings,
        setNotificationsEnabled,
        setNotifyFriendEvenings,
      }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotificationPrefs() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotificationPrefs must be used within a NotificationProvider');
  }
  return context;
}
