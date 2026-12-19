import { Capacitor } from '@capacitor/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('YOUR_PROJECT_REF') &&
    !supabaseAnonKey.includes('YOUR_SUPABASE_PUBLIC_ANON_KEY')
);

export const isNativeApp = Capacitor.isNativePlatform();

/**
 * OAuth yönlendirme adresi:
 * - Android / iOS yerel uygulamasında özel deep-link şeması (`reka://auth/callback`) kullanılır.
 * - Web ortamında ortam değişkeni veya mevcut origin'in `/auth/callback` adresi kullanılır.
 */
export function getOAuthRedirectUrl(): string {
  if (Capacitor.isNativePlatform()) {
    const nativeRedirect = (
      import.meta.env.VITE_NATIVE_OAUTH_REDIRECT_URL as string | undefined
    )?.trim();
    return nativeRedirect || 'reka://auth/callback';
  }

  const configured = (
    import.meta.env.VITE_OAUTH_REDIRECT_URL as string | undefined
  )?.trim();
  if (configured && !configured.startsWith('reka://')) {
    return configured;
  }
  return `${window.location.origin}/auth/callback`;
}

export const supabase: SupabaseClient = createClient(
  isSupabaseConfigured ? supabaseUrl : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? supabaseAnonKey : 'placeholder-anon-key',
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: !Capacitor.isNativePlatform(),
      flowType: 'pkce',
      storageKey: 'reka-auth-session',
    },
  }
);
