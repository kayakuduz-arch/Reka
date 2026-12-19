import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type {
  AuthProviderType,
  ProviderConflictInfo,
  UserPrivate,
  UserProfile,
} from '../types/auth';
import {
  fetchAccountRecords,
  signOut as serviceSignOut,
} from '../services/authService';
import {
  clearVolatilePassword,
  getLastOtherAccount,
  readStoredAccounts,
  removeStoredAccount,
  upsertStoredAccount,
  writeStoredAccounts,
  type StoredAccount,
} from '../services/multiAccountService';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';
import { clearLocalMessagingDataForUser } from '../services/offlineChatQueue';
import { invalidateScreenCache } from '../utils/screenCache';

const AUTH_PROFILE_CACHE_PREFIX = 'reka_auth_records_v1_';

interface CachedAuthRecords {
  profile: UserProfile | null;
  userPrivate: UserPrivate | null;
  linkedProviders: AuthProviderType[];
}

function readCachedAuthRecords(userId: string): CachedAuthRecords | null {
  try {
    const raw = localStorage.getItem(`${AUTH_PROFILE_CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedAuthRecords;
    if (parsed && parsed.profile?.id === userId) return parsed;
  } catch {
    // ignore
  }
  return null;
}

function writeCachedAuthRecords(userId: string, records: CachedAuthRecords): void {
  try {
    localStorage.setItem(`${AUTH_PROFILE_CACHE_PREFIX}${userId}`, JSON.stringify(records));
  } catch {
    // ignore
  }
}

export interface SwitchAccountResult {
  ok: boolean;
  switchedTo?: StoredAccount;
  requiresReloginEmail?: string;
  error?: string;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  userPrivate: UserPrivate | null;
  linkedProviders: AuthProviderType[];
  accounts: StoredAccount[];
  switchingAccount: boolean;
  loading: boolean;
  profileLoading: boolean;
  isProfileComplete: boolean;
  isEmailVerified: boolean;
  isRecoveryFlow: boolean;
  providerConflict: ProviderConflictInfo | null;
  setRecoveryFlow: (active: boolean) => void;
  setProviderConflict: (conflict: ProviderConflictInfo | null) => void;
  clearProviderConflict: () => void;
  refreshAccount: () => Promise<{
    profile: UserProfile | null;
    userPrivate: UserPrivate | null;
    linkedProviders: AuthProviderType[];
  } | null>;
  switchAccount: (targetUserId: string) => Promise<SwitchAccountResult>;
  switchToLastOtherAccount: () => Promise<SwitchAccountResult>;
  removeAccountFromDevice: (targetUserId: string) => Promise<{ signedOutAll: boolean }>;
  signOut: () => Promise<void>;
  signOutAllAccounts: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [userPrivate, setUserPrivate] = useState<UserPrivate | null>(null);
  const [linkedProviders, setLinkedProviders] = useState<AuthProviderType[]>([]);
  const [accounts, setAccounts] = useState<StoredAccount[]>(() => readStoredAccounts());
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [isRecoveryFlow, setRecoveryFlow] = useState<boolean>(false);
  const [providerConflict, setProviderConflict] =
    useState<ProviderConflictInfo | null>(null);

  const sessionRef = useRef<Session | null>(null);
  const profileRef = useRef<UserProfile | null>(null);
  const switchingRef = useRef<boolean>(false);
  const inFlightLoadRef = useRef<{ userId: string; promise: Promise<CachedAuthRecords | null> } | null>(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const loadAccountData = useCallback(
    async (
      targetUser: User | null,
      activeSession?: Session | null,
      options?: { silent?: boolean }
    ) => {
      if (!targetUser || !isSupabaseConfigured) {
        setProfile(null);
        setUserPrivate(null);
        setLinkedProviders([]);
        setProfileLoading(false);
        return null;
      }

      // Aynı kullanıcı için devam eden bir yükleme varsa yeniden istek atma
      if (inFlightLoadRef.current?.userId === targetUser.id) {
        return inFlightLoadRef.current.promise;
      }

      const alreadyHaveThisUser = profileRef.current?.id === targetUser.id;

      // İlk açılışta önbellekten anında profil yükle -> ekranları bekletme
      if (!alreadyHaveThisUser) {
        const cached = readCachedAuthRecords(targetUser.id);
        if (cached?.profile) {
          profileRef.current = cached.profile;
          setProfile(cached.profile);
          setUserPrivate(cached.userPrivate);
          setLinkedProviders(cached.linkedProviders);
        }
      }

      const shouldBlockUi = !options?.silent && profileRef.current?.id !== targetUser.id;
      if (shouldBlockUi) {
        setProfileLoading(true);
      }

      const run = (async (): Promise<CachedAuthRecords | null> => {
        try {
          const records = await fetchAccountRecords(targetUser.id);
          profileRef.current = records.profile;
          setProfile(records.profile);
          setUserPrivate(records.userPrivate);
          setLinkedProviders(records.linkedProviders);
          writeCachedAuthRecords(targetUser.id, records);

          const sessToSave = activeSession ?? sessionRef.current;
          if (sessToSave && sessToSave.user.id === targetUser.id) {
            const updatedList = upsertStoredAccount(sessToSave, records.profile, true);
            setAccounts(updatedList);
          }

          return records;
        } catch {
          if (profileRef.current?.id !== targetUser.id) {
            setProfile(null);
            setUserPrivate(null);
          }
          return null;
        } finally {
          if (inFlightLoadRef.current?.userId === targetUser.id) {
            inFlightLoadRef.current = null;
          }
          setProfileLoading(false);
        }
      })();

      inFlightLoadRef.current = { userId: targetUser.id, promise: run };
      return run;
    },
    []
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        const currentSession = data.session ?? null;
        sessionRef.current = currentSession;
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        if (currentSession?.user) {
          setAccounts(upsertStoredAccount(currentSession, null, true));
          const cached = readCachedAuthRecords(currentSession.user.id);
          if (cached?.profile) {
            profileRef.current = cached.profile;
            setProfile(cached.profile);
            setUserPrivate(cached.userPrivate);
            setLinkedProviders(cached.linkedProviders);
            if (mounted) setLoading(false);
            void loadAccountData(currentSession.user, currentSession, { silent: true });
            return;
          }
          await loadAccountData(currentSession.user, currentSession);
        }
        if (mounted) setLoading(false);
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    const { data: subscriptionData } = supabase.auth.onAuthStateChange(
      (event, nextSession) => {
        if (!mounted) return;
        sessionRef.current = nextSession ?? null;
        setSession(nextSession ?? null);
        setUser(nextSession?.user ?? null);

        if (event === 'PASSWORD_RECOVERY') {
          setRecoveryFlow(true);
        }

        if (event === 'SIGNED_OUT') {
          if (!switchingRef.current) {
            invalidateScreenCache();
            clearLocalMessagingDataForUser(sessionRef.current?.user?.id);
            profileRef.current = null;
            setProfile(null);
            setUserPrivate(null);
            setLinkedProviders([]);
            setRecoveryFlow(false);
            setProfileLoading(false);
          }
          return;
        }

        if (nextSession?.user) {
          // TOKEN_REFRESHED / SIGNED_IN olduğunda güncel tokenları kasaya kaydet
          const existingProfile =
            profileRef.current?.id === nextSession.user.id
              ? profileRef.current
              : null;
          setAccounts(
            upsertStoredAccount(
              nextSession,
              existingProfile,
              event === 'SIGNED_IN'
            )
          );

          // INITIAL_SESSION veya TOKEN_REFRESHED olaylarında ekranı kapatmadan sessiz yenile
          const isSilentBgEvent =
            event === 'TOKEN_REFRESHED' ||
            event === 'INITIAL_SESSION' ||
            existingProfile !== null;

          if (event === 'TOKEN_REFRESHED' && existingProfile) {
            return;
          }

          queueMicrotask(() => {
            if (mounted) {
              void loadAccountData(nextSession.user, nextSession, {
                silent: isSilentBgEvent,
              });
            }
          });
        } else {
          profileRef.current = null;
          setProfile(null);
          setUserPrivate(null);
          setLinkedProviders([]);
        }
      }
    );

    return () => {
      mounted = false;
      subscriptionData.subscription.unsubscribe();
    };
  }, [loadAccountData]);

  const refreshAccount = useCallback(async () => {
    const activeSess = sessionRef.current;
    const targetUser = activeSess?.user ?? user;
    if (!targetUser) return null;
    return loadAccountData(targetUser, activeSess);
  }, [user, loadAccountData]);

  const clearProviderConflict = useCallback(() => {
    setProviderConflict(null);
  }, []);

  const switchAccount = useCallback(
    async (targetUserId: string): Promise<SwitchAccountResult> => {
      if (!isSupabaseConfigured) {
        return { ok: false, error: 'Supabase yapılandırılmamış.' };
      }
      if (switchingRef.current) {
        return { ok: false, error: 'Hesap geçişi zaten devam ediyor.' };
      }

      const currentSession = sessionRef.current;
      if (currentSession?.user?.id === targetUserId) {
        const currentStored = readStoredAccounts().find(
          (a) => a.userId === targetUserId
        );
        return { ok: true, switchedTo: currentStored };
      }

      // 1. Önce aktif hesabın güncel token'larını ve son aktif zamanını kaydet
      if (currentSession?.user) {
        const savedCurrent = upsertStoredAccount(
          currentSession,
          profileRef.current,
          true
        );
        setAccounts(savedCurrent);
      }

      const stored = readStoredAccounts();
      const target = stored.find((a) => a.userId === targetUserId);
      if (!target) {
        return { ok: false, error: 'Seçilen hesap bu cihazda bulunamadı.' };
      }

      switchingRef.current = true;
      setSwitchingAccount(true);

      try {
        const { data, error } = await supabase.auth.setSession({
          access_token: target.accessToken,
          refresh_token: target.refreshToken,
        });

        if (error || !data.session || !data.user) {
          // Hedef hesabın oturum süresi dolmuşsa kasadan kaldır ve yeniden giriş iste
          const cleaned = removeStoredAccount(target.userId);
          setAccounts(cleaned);
          // Önceki aktif hesaba geri dönmeye çalış
          if (currentSession?.refresh_token) {
            await supabase.auth
              .setSession({
                access_token: currentSession.access_token,
                refresh_token: currentSession.refresh_token,
              })
              .catch(() => {});
          }
          return {
            ok: false,
            requiresReloginEmail: target.email,
            error: `@${target.username} oturumunun süresi dolmuş. Lütfen tekrar giriş yap.`,
          };
        }

        sessionRef.current = data.session;
        invalidateScreenCache();
        setSession(data.session);
        setUser(data.user);

        const records = await fetchAccountRecords(data.user.id).catch(() => null);
        if (records) {
          profileRef.current = records.profile;
          setProfile(records.profile);
          setUserPrivate(records.userPrivate);
          setLinkedProviders(records.linkedProviders);
          writeCachedAuthRecords(data.user.id, records);
        }

        const updatedList = upsertStoredAccount(
          data.session,
          records?.profile ?? null,
          true
        );
        setAccounts(updatedList);

        const switchedEntry = updatedList.find((a) => a.userId === data.user?.id);
        return { ok: true, switchedTo: switchedEntry || target };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : 'Hesap değiştirilemedi.',
        };
      } finally {
        switchingRef.current = false;
        setSwitchingAccount(false);
      }
    },
    []
  );

  const switchToLastOtherAccount = useCallback(async (): Promise<SwitchAccountResult> => {
    const activeId = sessionRef.current?.user?.id ?? user?.id;
    const latestAccounts = readStoredAccounts();
    if (latestAccounts.length <= 1) {
      return { ok: false };
    }
    const target = getLastOtherAccount(latestAccounts, activeId);
    if (!target) {
      return { ok: false };
    }
    return switchAccount(target.userId);
  }, [user?.id, switchAccount]);

  const removeAccountFromDevice = useCallback(
    async (targetUserId: string): Promise<{ signedOutAll: boolean }> => {
      const activeId = sessionRef.current?.user?.id ?? user?.id;
      const targetAcc = readStoredAccounts().find((a) => a.userId === targetUserId);
      if (targetAcc) {
        clearVolatilePassword(targetAcc.baseEmail);
      }

      const remaining = removeStoredAccount(targetUserId);
      setAccounts(remaining);

      if (activeId !== targetUserId) {
        return { signedOutAll: false };
      }

      // Aktif hesaptan çıkış yapılıyor
      setProviderConflict(null);
      setRecoveryFlow(false);
      clearLocalMessagingDataForUser(targetUserId);

      const nextAccount = getLastOtherAccount(remaining, targetUserId);
      if (nextAccount) {
        switchingRef.current = true;
        setSwitchingAccount(true);
        try {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
          const { data, error } = await supabase.auth.setSession({
            access_token: nextAccount.accessToken,
            refresh_token: nextAccount.refreshToken,
          });
          if (!error && data.session && data.user) {
            sessionRef.current = data.session;
            setSession(data.session);
            setUser(data.user);
            const records = await fetchAccountRecords(data.user.id).catch(() => null);
            if (records) {
              setProfile(records.profile);
              setUserPrivate(records.userPrivate);
              setLinkedProviders(records.linkedProviders);
            }
            setAccounts(
              upsertStoredAccount(data.session, records?.profile ?? null, true)
            );
            return { signedOutAll: false };
          }
          // Sıradaki hesap da geçersizse kasadan sil ve tam çıkış yap
          setAccounts(removeStoredAccount(nextAccount.userId));
        } finally {
          switchingRef.current = false;
          setSwitchingAccount(false);
        }
      }

      await serviceSignOut();
      return { signedOutAll: true };
    },
    [user?.id]
  );

  const handleSignOut = useCallback(async () => {
    const activeId = sessionRef.current?.user?.id ?? user?.id;
    if (activeId) {
      await removeAccountFromDevice(activeId);
      return;
    }
    setProviderConflict(null);
    setRecoveryFlow(false);
    await serviceSignOut();
  }, [user?.id, removeAccountFromDevice]);

  const signOutAllAccounts = useCallback(async () => {
    setProviderConflict(null);
    setRecoveryFlow(false);
    for (const acc of readStoredAccounts()) {
      clearLocalMessagingDataForUser(acc.userId);
    }
    if (sessionRef.current?.user?.id) {
      clearLocalMessagingDataForUser(sessionRef.current.user.id);
    }
    writeStoredAccounts([]);
    setAccounts([]);
    await serviceSignOut();
  }, []);

  const isEmailVerified = Boolean(user?.email_confirmed_at);
  const isProfileComplete = Boolean(profile?.username && userPrivate?.birth_date);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      userPrivate,
      linkedProviders,
      accounts,
      switchingAccount,
      loading,
      profileLoading,
      isProfileComplete,
      isEmailVerified,
      isRecoveryFlow,
      providerConflict,
      setRecoveryFlow,
      setProviderConflict,
      clearProviderConflict,
      refreshAccount,
      switchAccount,
      switchToLastOtherAccount,
      removeAccountFromDevice,
      signOut: handleSignOut,
      signOutAllAccounts,
    }),
    [
      session,
      user,
      profile,
      userPrivate,
      linkedProviders,
      accounts,
      switchingAccount,
      loading,
      profileLoading,
      isProfileComplete,
      isEmailVerified,
      isRecoveryFlow,
      providerConflict,
      clearProviderConflict,
      refreshAccount,
      switchAccount,
      switchToLastOtherAccount,
      removeAccountFromDevice,
      handleSignOut,
      signOutAllAccounts,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth yalnızca AuthProvider içinde kullanılabilir.');
  }
  return ctx;
}
