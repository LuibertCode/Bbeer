import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import 'react-native-url-polyfill/auto';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase config. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env (see .env.example), then restart the dev server.'
  );
}

// AsyncStorage's web implementation touches `window` unconditionally, which
// crashes Expo Router's static/SSR web rendering (no `window` on the server).
// On web, fall back to Supabase's own SSR-safe default storage instead.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: Platform.OS === 'web' ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // PKCE lets us finish the email-confirmation flow by handing the "code"
    // from the deep link to exchangeCodeForSession() (see auth-context.tsx).
    flowType: 'pkce',
  },
});
