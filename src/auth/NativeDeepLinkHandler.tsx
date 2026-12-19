import { App as CapacitorApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Android/iOS uygulamasında Chrome Custom Tabs'tan dönen `reka://auth/callback`
 * deep-link adresini yakalar, tarayıcı sekmesini kapatır ve uygulamayı callback ekranına yönlendirir.
 */
export function NativeDeepLinkHandler() {
  const navigate = useNavigate();
  const lastHandledUrlRef = useRef<string>('');

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const handleIncomingUrl = async (incomingUrl: string) => {
      if (!incomingUrl || incomingUrl === lastHandledUrlRef.current) return;
      if (!incomingUrl.includes('auth/callback')) return;

      lastHandledUrlRef.current = incomingUrl;

      try {
        await Browser.close();
      } catch {
        // Tarayıcı zaten kapalıysa sessizce devam et
      }

      try {
        const parsed = new URL(incomingUrl);
        const target = `/auth/callback${parsed.search}${parsed.hash}`;
        navigate(target, { replace: true });
      } catch {
        const queryIdx = incomingUrl.indexOf('?');
        const hashIdx = incomingUrl.indexOf('#');
        let suffix = '';
        if (queryIdx >= 0) {
          suffix = incomingUrl.slice(queryIdx);
        } else if (hashIdx >= 0) {
          suffix = incomingUrl.slice(hashIdx);
        }
        navigate(`/auth/callback${suffix}`, { replace: true });
      }
    };

    const listenerPromise = CapacitorApp.addListener('appUrlOpen', (event) => {
      void handleIncomingUrl(event.url);
    });

    void CapacitorApp.getLaunchUrl().then((launch) => {
      if (launch?.url) {
        void handleIncomingUrl(launch.url);
      }
    });

    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [navigate]);

  return null;
}
