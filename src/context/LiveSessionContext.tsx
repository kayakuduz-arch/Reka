import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { LiveStreamMeta } from '../services/liveStreamService';

export interface ActiveLiveSession {
  key: string;
  mode: 'host' | 'viewer';
  streamId?: string;
  initialStreamMeta?: LiveStreamMeta | null;
  minimized: boolean;
}

interface LiveSessionContextValue {
  session: ActiveLiveSession | null;
  openHostLive: () => void;
  openViewerLive: (streamId: string, meta?: LiveStreamMeta | null) => void;
  minimizeLive: () => void;
  expandLive: () => void;
  closeLiveSession: () => void;
}

const LiveSessionContext = createContext<LiveSessionContextValue | null>(null);

export function LiveSessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<ActiveLiveSession | null>(null);

  const openHostLive = useCallback(() => {
    setSession((prev) => {
      if (prev && prev.mode === 'host') {
        return { ...prev, minimized: false };
      }
      return {
        key: `host-${Date.now()}`,
        mode: 'host',
        minimized: false,
      };
    });
  }, []);

  const openViewerLive = useCallback((streamId: string, meta?: LiveStreamMeta | null) => {
    setSession((prev) => {
      if (prev && prev.mode === 'viewer' && prev.streamId === streamId) {
        return {
          ...prev,
          initialStreamMeta: meta || prev.initialStreamMeta,
          minimized: false,
        };
      }
      return {
        key: `viewer-${streamId}-${Date.now()}`,
        mode: 'viewer',
        streamId,
        initialStreamMeta: meta || null,
        minimized: false,
      };
    });
  }, []);

  const minimizeLive = useCallback(() => {
    setSession((prev) => (prev ? { ...prev, minimized: true } : prev));
  }, []);

  const expandLive = useCallback(() => {
    setSession((prev) => (prev ? { ...prev, minimized: false } : prev));
  }, []);

  const closeLiveSession = useCallback(() => {
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({
      session,
      openHostLive,
      openViewerLive,
      minimizeLive,
      expandLive,
      closeLiveSession,
    }),
    [session, openHostLive, openViewerLive, minimizeLive, expandLive, closeLiveSession]
  );

  return (
    <LiveSessionContext.Provider value={value}>{children}</LiveSessionContext.Provider>
  );
}

export function useLiveSession() {
  const ctx = useContext(LiveSessionContext);
  if (!ctx) {
    throw new Error('useLiveSession must be used inside LiveSessionProvider');
  }
  return ctx;
}
