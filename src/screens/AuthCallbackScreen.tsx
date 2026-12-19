import { Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AlertBanner } from '../components/AlertBanner';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/Button';
import { fetchAccountRecords } from '../services/authService';
import { supabase } from '../services/supabaseClient';

export function AuthCallbackScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setProviderConflict, refreshAccount } = useAuth();
  const [callbackError, setCallbackError] = useState<string | null>(null);
  const handledKeyRef = useRef<string>('');

  useEffect(() => {
    const callbackKey = `${location.search}${location.hash}`;
    if (handledKeyRef.current === callbackKey && callbackKey !== '') {
      return;
    }
    handledKeyRef.current = callbackKey;

    let active = true;

    async function handleOAuthReturn() {
      const searchParams = new URLSearchParams(location.search || window.location.search);
      const rawHash = (location.hash || window.location.hash || '').replace(/^#/, '');
      const hashParams = new URLSearchParams(rawHash);

      const urlError = searchParams.get('error') || hashParams.get('error');
      const urlErrorCode =
        searchParams.get('error_code') || hashParams.get('error_code');
      const urlErrorDesc =
        searchParams.get('error_description') || hashParams.get('error_description');

      if (urlError || urlErrorCode) {
        const lowerDesc = `${urlError || ''} ${urlErrorCode || ''} ${urlErrorDesc || ''}`.toLowerCase();
        if (
          lowerDesc.includes('already') ||
          lowerDesc.includes('identity') ||
          lowerDesc.includes('email_exists') ||
          lowerDesc.includes('linking')
        ) {
          setProviderConflict({
            email: null,
            existingProvider: 'email',
            attemptedProvider: 'google',
            reason:
              'Bu e-posta adresiyle daha önce e-posta ve şifre kullanılarak bir Reka hesabı oluşturulmuş. Çift hesap oluşmaması için mevcut giriş yönteminle devam edebilirsin.',
          });
          navigate('/provider-conflict', { replace: true });
          return;
        }

        if (active) {
          setCallbackError(
            'Google ile giriş tamamlanamadı veya iptal edildi. Tekrar deneyebilir ya da e-posta ile giriş yapabilirsin.'
          );
        }
        return;
      }

      // PKCE kod değişimi (Android Custom Tabs ve Web PKCE)
      const code = searchParams.get('code');
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) {
          // Oturum başka bir akışla zaten açılmış olabilir; kontrol et
          const { data: fallbackSession } = await supabase.auth.getSession();
          if (!fallbackSession.session) {
            if (active) {
              setCallbackError(
                'Oturum doğrulaması tamamlanamadı. Lütfen Google ile tekrar giriş yap.'
              );
            }
            return;
          }
        }
      } else {
        // Hash içinde access_token / refresh_token döndüyse oturumu doğrudan kur
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        if (accessToken && refreshToken) {
          await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
        }
      }

      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;

      if (!user) {
        if (active) {
          setCallbackError('Oturum bilgisi alınamadı. Lütfen tekrar giriş yap.');
        }
        return;
      }

      let pendingProvider: string | null = null;
      try {
        pendingProvider = sessionStorage.getItem('reka_pending_oauth_provider');
        sessionStorage.removeItem('reka_pending_oauth_provider');
      } catch {
        // yoksay
      }

      const records = await fetchAccountRecords(user.id);
      await refreshAccount();

      if (!active) return;

      const hasProfile = Boolean(records.profile?.username && records.userPrivate?.birth_date);

      if (
        hasProfile &&
        pendingProvider === 'google' &&
        records.userPrivate?.auth_provider === 'email'
      ) {
        setProviderConflict({
          email: user.email || null,
          existingProvider: 'email',
          attemptedProvider: 'google',
          reason:
            'Bu e-posta adresiyle daha önce e-posta/şifre hesabı oluşturulmuş. Yeni bir çift hesap açılmadı; mevcut hesabınla devam edebilir veya e-posta/şifre ile giriş yapabilirsin.',
        });
        navigate('/provider-conflict', { replace: true });
        return;
      }

      if (hasProfile) {
        navigate('/home', { replace: true });
      } else {
        navigate('/complete-profile', { replace: true });
      }
    }

    void handleOAuthReturn();

    return () => {
      active = false;
    };
  }, [location.search, location.hash, navigate, refreshAccount, setProviderConflict]);

  if (callbackError) {
    return (
      <AuthShell onBack={() => navigate('/login')}>
        <header className="auth-header">
          <h1 className="auth-title">Giriş tamamlanamadı</h1>
        </header>
        <AlertBanner variant="error">{callbackError}</AlertBanner>
        <Button variant="primary" onClick={() => navigate('/login', { replace: true })}>
          Giriş ekranına dön
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
          padding: '28px 8px',
          textAlign: 'center',
        }}
        aria-busy="true"
      >
        <Loader2 size={28} className="spin" color="#5F6D78" aria-hidden="true" />
        <h1 className="auth-title" style={{ fontSize: '1.2rem' }}>
          Google oturumun hazırlanıyor
        </h1>
        <p className="auth-subtitle">
          Hesap bilgilerin kontrol ediliyor, lütfen bekle...
        </p>
      </div>
    </AuthShell>
  );
}
