import 'react-native-url-polyfill/auto';
import './webcrypto';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { env } from '@/core/config/env';
import { secureAuthStorage } from './secure-storage';

export const supabase = createClient(
  env.supabaseUrl || 'http://localhost:54321',
  env.supabaseAnonKey || 'public-anon-key-not-configured',
  {
    auth: {
      storage: secureAuthStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
    realtime: {
      params: { eventsPerSecond: 20 },
    },
  },
);

// Refresh tokens only while the app is in the foreground (Supabase RN guidance);
// the background task calls getSession() which refreshes on demand.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
