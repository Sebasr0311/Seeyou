/**
 * Public runtime configuration. Only *public* values belong here (EXPO_PUBLIC_*).
 * The Supabase anon key is safe to ship: every table is protected by RLS and all
 * mutations go through SECURITY DEFINER RPCs that validate auth.uid().
 * Never put the service-role key in the app.
 */
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const env = {
  supabaseUrl,
  supabaseAnonKey,
  isConfigured: supabaseUrl.length > 0 && supabaseAnonKey.length > 0,
  /** Vector tile styles. OpenFreeMap is free (incl. commercial) and needs no key. */
  mapStyleLight: process.env.EXPO_PUBLIC_MAP_STYLE_LIGHT ?? 'https://tiles.openfreemap.org/styles/liberty',
  mapStyleDark: process.env.EXPO_PUBLIC_MAP_STYLE_DARK ?? 'https://tiles.openfreemap.org/styles/dark',
  inviteBaseUrl: process.env.EXPO_PUBLIC_INVITE_BASE_URL ?? 'seeyou://join',
  policyVersion: '2026-12',
  /**
   * Legal pages and support inbox. The seeyou.app domain is not ours, so these come
   * from the build profile; an empty URL hides the link instead of opening a stranger's site.
   */
  privacyUrl: process.env.EXPO_PUBLIC_PRIVACY_URL ?? '',
  termsUrl: process.env.EXPO_PUBLIC_TERMS_URL ?? '',
  supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? '',
} as const;
