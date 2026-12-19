import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import type { Session, User } from '@supabase/supabase-js';
import type { AuthProviderType, UserPrivate, UserProfile } from '../types/auth';
import {
  getOAuthRedirectUrl,
  isSupabaseConfigured,
  supabase,
} from './supabaseClient';
import { rememberVolatilePassword } from './multiAccountService';
import { extractProfileWebsiteAndThemeSong } from '../utils/musicCodec';
import { registerUserAvatarFrame } from './profileFrames';
import { registerUserAccountType, resolveAccountType } from './creatorService';

const REQUEST_TIMEOUT_MS = 15000;

export class RekaAuthError extends Error {
  code: string;

  constructor(message: string, code = 'unknown') {
    super(message);
    this.name = 'RekaAuthError';
    this.code = code;
  }
}

function ensureConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new RekaAuthError(
      'Supabase bağlantısı henüz yapılandırılmamış. Lütfen .env dosyasında VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY değerlerini tanımla.',
      'supabase_not_configured'
    );
  }
}

async function withTimeout<T>(promise: Promise<T>, ms = REQUEST_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new RekaAuthError(
          'İstek zaman aşımına uğradı. İnternet bağlantını kontrol edip tekrar dene.',
          'timeout'
        )
      );
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function mapAuthError(
  error: unknown,
  context: 'login' | 'signup' | 'otp' | 'reset' | 'oauth' | 'profile' | 'general' = 'general'
): RekaAuthError {
  if (error instanceof RekaAuthError) {
    return error;
  }

  const errObj = error as { message?: string; code?: string; status?: number } | null;
  const rawMessage = (errObj?.message || '').toLowerCase();
  const rawCode = (errObj?.code || '').toLowerCase();

  // Ağ ve zaman aşımı hataları
  if (
    rawMessage.includes('failed to fetch') ||
    rawMessage.includes('networkerror') ||
    rawMessage.includes('network request failed') ||
    rawMessage.includes('load failed')
  ) {
    return new RekaAuthError(
      'Sunucuya ulaşılamıyor. İnternet bağlantını kontrol edip tekrar dene.',
      'network_error'
    );
  }

  // Çok fazla deneme / hız sınırı
  if (
    errObj?.status === 429 ||
    rawCode.includes('rate_limit') ||
    rawMessage.includes('rate limit') ||
    rawMessage.includes('too many requests') ||
    rawMessage.includes('for security purposes')
  ) {
    return new RekaAuthError(
      'Çok fazla deneme yapıldı. Güvenliğin için lütfen kısa bir süre bekleyip tekrar dene.',
      'rate_limited'
    );
  }

  // Giriş özel kuralları (hesap varlığını gereksiz yere ifşa etme)
  if (context === 'login') {
    if (
      rawCode === 'email_not_confirmed' ||
      rawMessage.includes('email not confirmed')
    ) {
      return new RekaAuthError(
        'E-posta adresin henüz doğrulanmamış. 6 haneli doğrulama kodunu girerek devam edebilirsin.',
        'email_not_confirmed'
      );
    }

    if (
      rawCode === 'invalid_credentials' ||
      rawMessage.includes('invalid login credentials') ||
      rawMessage.includes('invalid credentials')
    ) {
      return new RekaAuthError('E-posta veya şifre hatalı.', 'invalid_credentials');
    }
  }

  // OTP doğrulama hataları
  if (context === 'otp') {
    if (rawMessage.includes('expired') || rawCode === 'otp_expired') {
      return new RekaAuthError(
        'Doğrulama kodunun süresi dolmuş. Yeni bir kod isteyebilirsin.',
        'otp_expired'
      );
    }
    if (
      rawMessage.includes('token') ||
      rawMessage.includes('invalid') ||
      rawCode.includes('otp')
    ) {
      return new RekaAuthError(
        'Girdiğin 6 haneli kod hatalı veya artık geçersiz. Kontrol edip tekrar dene.',
        'otp_invalid'
      );
    }
  }

  // Veritabanı / sunucu doğrulama hataları
  if (
    rawCode === '23505' ||
    rawMessage.includes('username_taken') ||
    rawMessage.includes('profiles_username')
  ) {
    return new RekaAuthError(
      'Bu kullanıcı adı başka bir hesap tarafından kullanılıyor. Lütfen farklı bir kullanıcı adı seç.',
      'username_taken'
    );
  }

  if (rawMessage.includes('underage_user') || rawMessage.includes('min_age_13')) {
    return new RekaAuthError(
      'Reka’nın bu başlangıç sürümünde hesap oluşturabilmek için en az 13 yaşında olman gerekiyor.',
      'underage'
    );
  }

  if (rawMessage.includes('birth_date_in_future')) {
    return new RekaAuthError('Doğum tarihi gelecekte bir tarih olamaz.', 'invalid_birth_date');
  }

  if (rawMessage.includes('invalid_username')) {
    return new RekaAuthError(
      'Kullanıcı adı 3–30 karakter olmalı; yalnızca küçük harf, rakam, nokta ve alt çizgi içermelidir.',
      'invalid_username'
    );
  }

  if (
    rawMessage.includes('user already registered') ||
    rawCode === 'user_already_exists' ||
    rawCode === 'email_exists'
  ) {
    return new RekaAuthError(
      'Bu e-posta adresiyle zaten bir hesap bulunuyor. E-posta/şifre veya Google ile giriş yapmayı dene.',
      'email_exists'
    );
  }

  if (
    rawMessage.includes('identity_already_exists') ||
    rawMessage.includes('already linked') ||
    rawMessage.includes('manual linking')
  ) {
    return new RekaAuthError(
      'Bu e-posta adresi farklı bir giriş yöntemiyle kayıtlı görünüyor. Daha önce kullandığın yöntemle giriş yapabilirsin.',
      'provider_conflict'
    );
  }

  if (rawMessage.includes('same password') || rawMessage.includes('different from the old')) {
    return new RekaAuthError(
      'Yeni şifren mevcut şifrenden farklı olmalıdır.',
      'same_password'
    );
  }

  if (rawMessage.includes('weak password') || rawMessage.includes('at least')) {
    return new RekaAuthError(
      'Şifren en az 8 karakter olmalı ve kolay tahmin edilemeyecek şekilde seçilmelidir.',
      'weak_password'
    );
  }

  if (rawMessage.includes('provider is not enabled') || rawMessage.includes('unsupported provider')) {
    return new RekaAuthError(
      'Google ile giriş şu anda sunucuda etkinleştirilmemiş. Supabase Auth > Providers bölümünden Google sağlayıcısını etkinleştirin.',
      'provider_disabled'
    );
  }

  if (context === 'reset') {
    return new RekaAuthError(
      'Şifre sıfırlama işlemi şu anda tamamlanamadı. Lütfen bilgilerini kontrol edip tekrar dene.',
      'reset_failed'
    );
  }

  return new RekaAuthError(
    'İşlem sırasında beklenmeyen bir sorun oluştu. Lütfen biraz sonra tekrar dene.',
    rawCode || 'unknown'
  );
}

export async function checkUsernameAvailability(
  username: string
): Promise<{ available: boolean; reason: string }> {
  ensureConfigured();
  const clean = username.trim().toLowerCase();

  const { data, error } = await withTimeout(
    Promise.resolve(supabase.rpc('is_username_available', { p_username: clean }))
  );

  if (error) {
    throw mapAuthError(error, 'profile');
  }

  const result = data as { available?: boolean; reason?: string } | null;
  return {
    available: Boolean(result?.available),
    reason: result?.reason || 'unknown',
  };
}

export interface EmailSignUpParams {
  email: string;
  password: string;
  username: string;
  displayName: string;
  birthDate: string;
}

export async function signUpWithEmail(params: EmailSignUpParams): Promise<{
  user: User | null;
  session: Session | null;
  requiresEmailVerification: boolean;
}> {
  ensureConfigured();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanUsername = params.username.trim().toLowerCase();
  const cleanDisplayName = params.displayName.trim();

  const { data, error } = await withTimeout(
    supabase.auth.signUp({
      email: cleanEmail,
      password: params.password,
      options: {
        data: {
          username: cleanUsername,
          display_name: cleanDisplayName,
          birth_date: params.birthDate,
          auth_provider: 'email',
        },
      },
    })
  );

  if (error) {
    throw mapAuthError(error, 'signup');
  }

  // Supabase, e-posta doğrulama açıkken mevcut e-posta için identities dizisini boş döndürür.
  // Böylece çift hesap veya kafa karıştırıcı doğrulama akışını baştan önlüyoruz.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new RekaAuthError(
      'Bu e-posta adresiyle kayıtlı bir hesap zaten mevcut. E-posta/şifre veya Google ile giriş yapabilirsin.',
      'email_exists'
    );
  }

  rememberVolatilePassword(cleanEmail, params.password);

  return {
    user: data.user,
    session: data.session,
    requiresEmailVerification: !data.session,
  };
}

export async function verifySignupOtp(
  email: string,
  token: string
): Promise<{ user: User | null; session: Session | null }> {
  ensureConfigured();
  const cleanEmail = email.trim().toLowerCase();
  const cleanToken = token.replace(/\D/g, '').slice(0, 6);

  const { data, error } = await withTimeout(
    supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'signup',
    })
  );

  if (error) {
    throw mapAuthError(error, 'otp');
  }

  // Trigger tarafından oluşturulamamış olası profil verilerini metadata'dan güvenle tamamla
  if (data.user) {
    await ensureProfileFromMetadataIfNeeded(data.user);
  }

  return {
    user: data.user,
    session: data.session,
  };
}

export async function resendSignupOtp(email: string): Promise<void> {
  ensureConfigured();
  const cleanEmail = email.trim().toLowerCase();

  const { error } = await withTimeout(
    supabase.auth.resend({
      type: 'signup',
      email: cleanEmail,
    })
  );

  if (error) {
    throw mapAuthError(error, 'otp');
  }
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ user: User; session: Session }> {
  ensureConfigured();
  const cleanEmail = email.trim().toLowerCase();

  const { data, error } = await withTimeout(
    supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    })
  );

  if (error) {
    throw mapAuthError(error, 'login');
  }

  if (!data.user || !data.session) {
    throw new RekaAuthError('Oturum başlatılamadı. Lütfen tekrar dene.', 'login_failed');
  }

  await ensureProfileFromMetadataIfNeeded(data.user);
  rememberVolatilePassword(cleanEmail, password);

  return {
    user: data.user,
    session: data.session,
  };
}

export async function signInWithGoogle(): Promise<void> {
  ensureConfigured();

  // OAuth başlangıç işaretçisi: dönüşte sağlayıcı çakışması kontrolü için
  try {
    sessionStorage.setItem('reka_pending_oauth_provider', 'google');
  } catch {
    // sessionStorage erişilemezse sessizce devam et
  }

  const redirectTo = getOAuthRedirectUrl();
  const native = Capacitor.isNativePlatform();

  const { data, error } = await withTimeout(
    supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: native,
        queryParams: {
          prompt: 'select_account',
        },
      },
    })
  );

  if (error) {
    throw mapAuthError(error, 'oauth');
  }

  if (native && data?.url) {
    // Google, Android WebView içinde OAuth'u engellediği için Chrome Custom Tabs ile açılır.
    await Browser.open({
      url: data.url,
      presentationStyle: 'popover',
      toolbarColor: '#F4F8FA',
    });
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  ensureConfigured();
  const cleanEmail = email.trim().toLowerCase();

  const { error } = await withTimeout(
    supabase.auth.resetPasswordForEmail(cleanEmail)
  );

  if (error) {
    throw mapAuthError(error, 'reset');
  }
}

export async function verifyRecoveryOtp(
  email: string,
  token: string
): Promise<{ user: User | null; session: Session | null }> {
  ensureConfigured();
  const cleanEmail = email.trim().toLowerCase();
  const cleanToken = token.replace(/\D/g, '').slice(0, 6);

  const { data, error } = await withTimeout(
    supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'recovery',
    })
  );

  if (error) {
    throw mapAuthError(error, 'otp');
  }

  return {
    user: data.user,
    session: data.session,
  };
}

export async function updateUserPassword(newPassword: string): Promise<void> {
  ensureConfigured();

  const { error } = await withTimeout(
    supabase.auth.updateUser({
      password: newPassword,
    })
  );

  if (error) {
    throw mapAuthError(error, 'reset');
  }
}

export async function completeUserProfile(params: {
  username: string;
  displayName: string;
  birthDate: string;
}): Promise<void> {
  ensureConfigured();

  const { error } = await withTimeout(
    Promise.resolve(
      supabase.rpc('complete_user_profile', {
        p_username: params.username.trim().toLowerCase(),
        p_display_name: params.displayName.trim(),
        p_birth_date: params.birthDate,
      })
    )
  );

  if (error) {
    throw mapAuthError(error, 'profile');
  }
}

export async function updateOwnDisplayName(
  userId: string,
  displayName: string
): Promise<UserProfile> {
  ensureConfigured();

  const { data, error } = await withTimeout(
    Promise.resolve(
      supabase
        .from('profiles')
        .update({ display_name: displayName.trim() })
        .eq('id', userId)
        .select('*')
        .single()
    )
  );

  if (error) {
    throw mapAuthError(error, 'profile');
  }

  return data as UserProfile;
}

export async function fetchAccountRecords(userId: string): Promise<{
  profile: UserProfile | null;
  userPrivate: UserPrivate | null;
  linkedProviders: AuthProviderType[];
}> {
  ensureConfigured();

  const [profileRes, privateRes, providersRes] = await withTimeout(
    Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('user_private').select('*').eq('user_id', userId).maybeSingle(),
      supabase.rpc('get_my_auth_providers'),
    ])
  );

  const rawProviders = Array.isArray(providersRes.data)
    ? (providersRes.data as string[])
    : [];

  const linkedProviders = rawProviders.filter(
    (p): p is AuthProviderType => p === 'email' || p === 'google'
  );

  const rawProfile = profileRes.data as
    | (UserProfile & { theme_song?: string | null; banner_path?: string | null })
    | null;
  let normalizedProfile: UserProfile | null = null;
  if (rawProfile) {
    const parsedSong = extractProfileWebsiteAndThemeSong(
      rawProfile.website,
      rawProfile.theme_song,
      rawProfile.banner_path
    );
    registerUserAvatarFrame(rawProfile.username, parsedSong.avatarFrameId);
    const resolvedAcctType = resolveAccountType(rawProfile.username, rawProfile.account_type);
    registerUserAccountType(rawProfile.username, resolvedAcctType);
    normalizedProfile = {
      ...rawProfile,
      account_type: resolvedAcctType,
      website: parsedSong.website,
      theme_song: parsedSong.themeSongEncoded,
      banner_path: parsedSong.bannerPath,
      avatar_frame: parsedSong.avatarFrameId,
      banner_frame: parsedSong.bannerFrameId,
    };
  }

  return {
    profile: normalizedProfile,
    userPrivate: (privateRes.data as UserPrivate | null) ?? null,
    linkedProviders,
  };
}

async function ensureProfileFromMetadataIfNeeded(user: User): Promise<void> {
  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', user.id)
    .maybeSingle();

  const { data: existingPrivate } = await supabase
    .from('user_private')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (existingProfile && existingPrivate) {
    return;
  }

  const meta = user.user_metadata || {};
  const username = typeof meta.username === 'string' ? meta.username.trim().toLowerCase() : '';
  const displayName =
    typeof meta.display_name === 'string' ? meta.display_name.trim() : '';
  const birthDate = typeof meta.birth_date === 'string' ? meta.birth_date.trim() : '';

  if (username && displayName && birthDate) {
    await supabase.rpc('complete_user_profile', {
      p_username: username,
      p_display_name: displayName,
      p_birth_date: birthDate,
    });
  }
}

export async function signOut(): Promise<void> {
  if (!isSupabaseConfigured) return;

  try {
    sessionStorage.removeItem('reka_pending_oauth_provider');
  } catch {
    // yoksay
  }

  const { error } = await withTimeout(supabase.auth.signOut());
  if (error) {
    throw mapAuthError(error, 'general');
  }
}
