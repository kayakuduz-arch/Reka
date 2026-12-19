import type { Session } from '@supabase/supabase-js';
import type { UserProfile } from '../types/auth';
import { resolveAvatarUrl } from '../utils/socialUtils';

export const MAX_ACCOUNTS_PER_EMAIL = 3;
export const MAX_ACCOUNTS_PER_DEVICE = 6;

const STORAGE_KEY = 'reka_multi_accounts_v1';

export interface StoredAccount {
  userId: string;
  username: string;
  displayName: string;
  email: string; // Gerçek Supabase auth e-postası (+alias içerebilir)
  baseEmail: string; // Ana e-posta (+alias temizlenmiş; aynı mail 3 hesap kuralı için)
  avatarUrl: string | null;
  accessToken: string;
  refreshToken: string;
  lastActiveAt: number;
  addedAt: number;
}

// Yalnızca çalışma zamanında (RAM) tutulan son giriş şifresi (diske yazılmaz)
const volatileSessionPasswords = new Map<string, string>();

export function rememberVolatilePassword(email: string, password: string): void {
  const clean = normalizeBaseEmail(email);
  if (clean && password) {
    volatileSessionPasswords.set(clean, password);
  }
}

export function getVolatilePassword(email?: string | null): string | null {
  if (!email) return null;
  return volatileSessionPasswords.get(normalizeBaseEmail(email)) ?? null;
}

export function clearVolatilePassword(email?: string | null): void {
  if (!email) return;
  volatileSessionPasswords.delete(normalizeBaseEmail(email));
}

/**
 * E-postadaki `+alias` etiketini temizleyerek ana e-posta adresini döndürür.
 * Örn: "ali+reka2@gmail.com" -> "ali@gmail.com"
 */
export function normalizeBaseEmail(email: string): string {
  const clean = email.trim().toLowerCase();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return clean;
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  const plusIdx = local.indexOf('+');
  const baseLocal = plusIdx >= 0 ? local.slice(0, plusIdx) : local;
  return `${baseLocal}@${domain}`;
}

/**
 * Aynı e-posta gelen kutusuna (RFC 5233 `+` alt-adresleme) yönlenecek
 * benzersiz Supabase auth e-postası üretir.
 */
export function buildSubaddressedEmail(
  baseEmail: string,
  username: string,
  existingAccounts: StoredAccount[]
): string {
  const normalized = normalizeBaseEmail(baseEmail);
  const atIdx = normalized.indexOf('@');
  if (atIdx <= 0) return normalized;
  const local = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1);

  const usedEmails = new Set(
    existingAccounts.map((acc) => acc.email.trim().toLowerCase())
  );

  // Önce temiz kullanıcı adı etiketi dene, çakışırsa sayısal sonek ekle
  const slug = username
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12);
  const candidates = [
    slug ? `${local}+${slug}@${domain}` : `${local}+reka2@${domain}`,
    `${local}+reka2@${domain}`,
    `${local}+reka3@${domain}`,
    `${local}+r${Date.now().toString(36).slice(-4)}@${domain}`,
  ];

  for (const cand of candidates) {
    if (!usedEmails.has(cand)) return cand;
  }
  return `${local}+r${Math.random().toString(36).slice(2, 7)}@${domain}`;
}

export function readStoredAccounts(): StoredAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredAccount =>
        Boolean(item) &&
        typeof item.userId === 'string' &&
        typeof item.refreshToken === 'string' &&
        typeof item.email === 'string'
    );
  } catch {
    return [];
  }
}

export function writeStoredAccounts(accounts: StoredAccount[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // localStorage dolu veya kapalıysa sessizce devam et
  }
}

export function countAccountsForBaseEmail(
  accounts: StoredAccount[],
  email: string
): number {
  const targetBase = normalizeBaseEmail(email);
  return accounts.filter((a) => normalizeBaseEmail(a.baseEmail || a.email) === targetBase)
    .length;
}

export function checkAccountLimits(
  accounts: StoredAccount[],
  email: string,
  ignoreUserId?: string
): { allowed: boolean; reason: string | null } {
  const filtered = ignoreUserId
    ? accounts.filter((a) => a.userId !== ignoreUserId)
    : accounts;

  if (filtered.length >= MAX_ACCOUNTS_PER_DEVICE) {
    return {
      allowed: false,
      reason: `Bu cihazda en fazla ${MAX_ACCOUNTS_PER_DEVICE} hesap eklenebilir (${filtered.length}/${MAX_ACCOUNTS_PER_DEVICE}). Yeni hesap eklemek için önce bir hesaptan çıkış yapmalısın.`,
    };
  }

  const sameEmailCount = countAccountsForBaseEmail(filtered, email);
  if (sameEmailCount >= MAX_ACCOUNTS_PER_EMAIL) {
    return {
      allowed: false,
      reason: `Aynı e-posta adresiyle en fazla ${MAX_ACCOUNTS_PER_EMAIL} hesap açılabilir (${sameEmailCount}/${MAX_ACCOUNTS_PER_EMAIL}). Farklı bir e-posta adresi kullanabilirsin.`,
    };
  }

  return { allowed: true, reason: null };
}

export function upsertStoredAccount(
  session: Session,
  profile: UserProfile | null,
  markActiveNow = true
): StoredAccount[] {
  const user = session.user;
  if (!user || !session.refresh_token) return readStoredAccounts();

  const existing = readStoredAccounts();
  const prev = existing.find((a) => a.userId === user.id);
  const authEmail = (user.email || prev?.email || '').trim().toLowerCase();
  const baseEmail = normalizeBaseEmail(authEmail);

  const meta = user.user_metadata || {};
  const fallbackUsername =
    typeof meta.username === 'string' ? meta.username : authEmail.split('@')[0] || 'reka';
  const fallbackDisplayName =
    typeof meta.display_name === 'string' ? meta.display_name : fallbackUsername;

  const now = Date.now();
  const updatedEntry: StoredAccount = {
    userId: user.id,
    username: profile?.username || prev?.username || fallbackUsername,
    displayName: profile?.display_name || prev?.displayName || fallbackDisplayName,
    email: authEmail,
    baseEmail,
    avatarUrl: profile ? resolveAvatarUrl(profile) : prev?.avatarUrl ?? null,
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    lastActiveAt: markActiveNow ? now : prev?.lastActiveAt ?? now,
    addedAt: prev?.addedAt ?? now,
  };

  let next: StoredAccount[];
  if (prev) {
    next = existing.map((a) => (a.userId === user.id ? updatedEntry : a));
  } else {
    // Cihaz sınırı (6) dolduysa en eski pasif hesabı değiştirmek yerine listeyi 6 ile sınırla
    next = [...existing, updatedEntry].slice(-MAX_ACCOUNTS_PER_DEVICE);
  }

  writeStoredAccounts(next);
  return next;
}

export function removeStoredAccount(userId: string): StoredAccount[] {
  const next = readStoredAccounts().filter((a) => a.userId !== userId);
  writeStoredAccounts(next);
  return next;
}

/**
 * Aktif hesap dışındaki EN SON aktif olmuş ikinci hesabı döndürür.
 * (Profil alt menü butonuna çift dokunma için)
 */
export function getLastOtherAccount(
  accounts: StoredAccount[],
  activeUserId?: string | null
): StoredAccount | null {
  const others = accounts
    .filter((a) => a.userId !== activeUserId)
    .sort((a, b) => b.lastActiveAt - a.lastActiveAt);
  return others[0] || null;
}
