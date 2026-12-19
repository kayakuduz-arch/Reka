import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { stopAllAudioPlayers } from './services/messagingRealtime';
import { AuthProvider } from './auth/AuthContext';
import { NativeDeepLinkHandler } from './auth/NativeDeepLinkHandler';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { LanguageProvider } from './context/LanguageContext';
import { LiveSessionProvider, useLiveSession } from './context/LiveSessionContext';
import { MessagingProvider, useMessaging } from './context/MessagingContext';
import { SharedListeningProvider } from './context/SharedListeningContext';
import { ThemeProvider } from './context/ThemeContext';
import { SharedListeningOverlays } from './components/music/SharedListeningOverlays';
import { BilliardsInviteOverlay } from './components/games/BilliardsInviteOverlay';
import { ChessInviteOverlay } from './components/games/ChessInviteOverlay';
import { BackgammonInviteOverlay } from './components/games/BackgammonInviteOverlay';
import { UnoInviteOverlay } from './components/games/UnoInviteOverlay';
import { HangmanInviteOverlay } from './components/games/HangmanInviteOverlay';
import { VampireInviteOverlay } from './components/games/VampireInviteOverlay';
import { WhoAmIInviteOverlay } from './components/games/WhoAmIInviteOverlay';
import { TruthDareInviteOverlay } from './components/games/TruthDareInviteOverlay';
import { LiarCafeInviteOverlay } from './components/games/LiarCafeInviteOverlay';
import { DrawGuessInviteOverlay } from './components/games/DrawGuessInviteOverlay';
import { MoleInviteOverlay } from './components/games/MoleInviteOverlay';
import { EmojiGuessInviteOverlay } from './components/games/EmojiGuessInviteOverlay';
import { RacingInviteOverlay } from './components/games/RacingInviteOverlay';
import type { LiveStreamMeta } from './services/liveStreamService';
import { FeedScreen } from './screens/FeedScreen';
import { LoginScreen } from './screens/LoginScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';

function lazyNamed<T extends Record<string, unknown>, K extends keyof T>(
  loader: () => Promise<T>,
  name: K
) {
  return lazy(() =>
    loader().then((m) => ({ default: m[name] as ComponentType }))
  );
}

const loadExploreScreen = () => import('./screens/ExploreScreen');
const loadProfileScreen = () => import('./screens/ProfileScreen');
const loadReksScreen = () => import('./screens/ReksScreen');
const loadMessagesInboxScreen = () => import('./screens/MessagesInboxScreen');
const loadCreatePostScreen = () => import('./screens/CreatePostScreen');

const ActivityScreen = lazyNamed(() => import('./screens/ActivityScreen'), 'ActivityScreen');
const AddAccountScreen = lazyNamed(() => import('./screens/AddAccountScreen'), 'AddAccountScreen');
const AdminPanelScreen = lazyNamed(() => import('./screens/AdminPanelScreen'), 'AdminPanelScreen');
const AuthCallbackScreen = lazyNamed(() => import('./screens/AuthCallbackScreen'), 'AuthCallbackScreen');
const ChatScreen = lazyNamed(() => import('./screens/ChatScreen'), 'ChatScreen');
const CreatorApplicationScreen = lazyNamed(() => import('./screens/CreatorApplicationScreen'), 'CreatorApplicationScreen');
const CreatorStudioScreen = lazyNamed(() => import('./screens/CreatorStudioScreen'), 'CreatorStudioScreen');
const CreatePostScreen = lazyNamed(loadCreatePostScreen, 'CreatePostScreen');
const CreateReksScreen = lazyNamed(() => import('./screens/CreateReksScreen'), 'CreateReksScreen');
const CreateStoryScreen = lazyNamed(() => import('./screens/CreateStoryScreen'), 'CreateStoryScreen');
const LiveStreamScreen = lazyNamed(() => import('./screens/LiveStreamScreen'), 'LiveStreamScreen');
const EditProfileScreen = lazyNamed(() => import('./screens/EditProfileScreen'), 'EditProfileScreen');
const ExploreScreen = lazyNamed(loadExploreScreen, 'ExploreScreen');
const GamesHubScreen = lazyNamed(() => import('./screens/GamesHubScreen'), 'GamesHubScreen');
const BilliardsMatchScreen = lazyNamed(
  () => import('./screens/BilliardsMatchScreen'),
  'BilliardsMatchScreen'
);
const ChessMatchScreen = lazyNamed(
  () => import('./screens/ChessMatchScreen'),
  'ChessMatchScreen'
);
const BackgammonMatchScreen = lazyNamed(
  () => import('./screens/BackgammonMatchScreen'),
  'BackgammonMatchScreen'
);
const UnoMatchScreen = lazyNamed(
  () => import('./screens/UnoMatchScreen'),
  'UnoMatchScreen'
);
const HangmanMatchScreen = lazyNamed(
  () => import('./screens/HangmanMatchScreen'),
  'HangmanMatchScreen'
);
const VampireMatchScreen = lazyNamed(
  () => import('./screens/VampireMatchScreen'),
  'VampireMatchScreen'
);
const WhoAmIMatchScreen = lazyNamed(
  () => import('./screens/WhoAmIMatchScreen'),
  'WhoAmIMatchScreen'
);
const TruthDareMatchScreen = lazyNamed(
  () => import('./screens/TruthDareMatchScreen'),
  'TruthDareMatchScreen'
);
const LiarCafeMatchScreen = lazyNamed(
  () => import('./screens/LiarCafeMatchScreen'),
  'LiarCafeMatchScreen'
);
const DrawGuessCreateScreen = lazyNamed(
  () => import('./screens/DrawGuessCreateScreen'),
  'DrawGuessCreateScreen'
);
const DrawGuessMatchScreen = lazyNamed(
  () => import('./screens/DrawGuessMatchScreen'),
  'DrawGuessMatchScreen'
);
const MoleCreateScreen = lazyNamed(
  () => import('./screens/MoleCreateScreen'),
  'MoleCreateScreen'
);
const MoleMatchScreen = lazyNamed(
  () => import('./screens/MoleMatchScreen'),
  'MoleMatchScreen'
);
const EmojiGuessCreateScreen = lazyNamed(
  () => import('./screens/EmojiGuessCreateScreen'),
  'EmojiGuessCreateScreen'
);
const EmojiGuessMatchScreen = lazyNamed(
  () => import('./screens/EmojiGuessMatchScreen'),
  'EmojiGuessMatchScreen'
);
const RacingGarageScreen = lazyNamed(
  () => import('./screens/RacingGarageScreen'),
  'RacingGarageScreen'
);
const RacingMatchScreen = lazyNamed(
  () => import('./screens/RacingMatchScreen'),
  'RacingMatchScreen'
);
const BowlingCreateScreen = lazyNamed(
  () => import('./screens/BowlingCreateScreen'),
  'BowlingCreateScreen'
);
const BowlingMatchScreen = lazyNamed(
  () => import('./screens/BowlingMatchScreen'),
  'BowlingMatchScreen'
);
const JengaCreateScreen = lazyNamed(
  () => import('./screens/JengaCreateScreen'),
  'JengaCreateScreen'
);
const JengaMatchScreen = lazyNamed(
  () => import('./screens/JengaMatchScreen'),
  'JengaMatchScreen'
);
const MinigolfCreateScreen = lazyNamed(
  () => import('./screens/MinigolfCreateScreen'),
  'MinigolfCreateScreen'
);
const MinigolfMatchScreen = lazyNamed(
  () => import('./screens/MinigolfMatchScreen'),
  'MinigolfMatchScreen'
);
const ChaosCreateScreen = lazyNamed(
  () => import('./screens/ChaosCreateScreen'),
  'ChaosCreateScreen'
);
const ChaosMatchScreen = lazyNamed(
  () => import('./screens/ChaosMatchScreen'),
  'ChaosMatchScreen'
);
const BasketballCreateScreen = lazyNamed(
  () => import('./screens/BasketballCreateScreen'),
  'BasketballCreateScreen'
);
const BasketballMatchScreen = lazyNamed(
  () => import('./screens/BasketballMatchScreen'),
  'BasketballMatchScreen'
);
const SquidCreateScreen = lazyNamed(
  () => import('./screens/SquidCreateScreen'),
  'SquidCreateScreen'
);
const SquidMatchScreen = lazyNamed(
  () => import('./screens/SquidMatchScreen'),
  'SquidMatchScreen'
);
const FollowConnectionsScreen = lazyNamed(() => import('./screens/FollowConnectionsScreen'), 'FollowConnectionsScreen');
const GoogleOnboardingScreen = lazyNamed(() => import('./screens/GoogleOnboardingScreen'), 'GoogleOnboardingScreen');
const GroupInviteJoinScreen = lazyNamed(() => import('./screens/GroupInviteJoinScreen'), 'GroupInviteJoinScreen');
const HashtagDetailScreen = lazyNamed(() => import('./screens/HashtagDetailScreen'), 'HashtagDetailScreen');
const HomeScreen = lazyNamed(() => import('./screens/HomeScreen'), 'HomeScreen');
const MessagesInboxScreen = lazyNamed(loadMessagesInboxScreen, 'MessagesInboxScreen');
const ProfileScreen = lazyNamed(loadProfileScreen, 'ProfileScreen');
const ProviderConflictScreen = lazyNamed(() => import('./screens/ProviderConflictScreen'), 'ProviderConflictScreen');
const ReksScreen = lazyNamed(loadReksScreen, 'ReksScreen');
const ResetPasswordScreen = lazyNamed(() => import('./screens/ResetPasswordScreen'), 'ResetPasswordScreen');
const SignupFlowScreen = lazyNamed(() => import('./screens/SignupFlowScreen'), 'SignupFlowScreen');
const VerifyEmailScreen = lazyNamed(() => import('./screens/VerifyEmailScreen'), 'VerifyEmailScreen');

const LazyCallOverlayModal = lazyNamed(
  () => import('./components/messaging/CallOverlayModal'),
  'CallOverlayModal'
);

function RouteFallback() {
  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '14px',
        background: 'var(--bg-page, #F4F8FA)',
      }}
      aria-busy="true"
    >
      <div
        style={{
          width: '72px',
          height: '72px',
          borderRadius: '22px',
          background: 'linear-gradient(145deg, #5F6D78 0%, #748896 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 10px 26px rgba(95, 109, 120, 0.24)',
        }}
      >
        <svg width="38" height="38" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path
            d="M5.5 18.5V8.5C5.5 6.84315 6.84315 5.5 8.5 5.5H13.5C15.9853 5.5 18 7.51472 18 10C18 12.1636 16.4728 13.9708 14.4366 14.403L18.2 18.5"
            stroke="#F4F8FA"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="9.8" cy="10" r="1.4" fill="#D9F1F7" />
        </svg>
      </div>
      <Loader2 size={18} className="spin" color="#7D8D99" aria-hidden="true" />
    </div>
  );
}

function CallOverlayMount() {
  const { activeCall } = useMessaging();
  if (!activeCall) return null;
  return (
    <Suspense fallback={null}>
      <LazyCallOverlayModal />
    </Suspense>
  );
}

function LiveRouteBridge({ mode }: { mode: 'host' | 'viewer' }) {
  const { streamId } = useParams<{ streamId?: string }>();
  const location = useLocation();
  const { openHostLive, openViewerLive } = useLiveSession();

  useEffect(() => {
    if (mode === 'host') {
      openHostLive();
    } else if (streamId) {
      const meta =
        (location.state as { streamMeta?: LiveStreamMeta } | null)?.streamMeta || null;
      openViewerLive(streamId, meta);
    }
  }, [mode, streamId, location.state, openHostLive, openViewerLive]);

  return null;
}

function LiveOverlayMount() {
  const { session } = useLiveSession();
  if (!session) return null;
  return (
    <Suspense fallback={null}>
      <LiveStreamScreen key={session.key} />
    </Suspense>
  );
}

function RouteAudioGuard() {
  const location = useLocation();

  // Her rota/ekran değişiminde önceki ekranda çalan şarkıları kesin olarak durdur
  useEffect(() => {
    stopAllAudioPlayers();
  }, [location.pathname, location.search]);

  // Sekme gizlendiğinde veya uygulama arka plana alındığında tüm şarkıları durdur
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopAllAudioPlayers();
      }
    };
    const onPageHide = () => stopAllAudioPlayers();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);

    let removeCapListener: (() => void) | null = null;
    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) stopAllAudioPlayers();
      }).then((handle) => {
        removeCapListener = () => {
          void handle.remove();
        };
      });
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      removeCapListener?.();
    };
  }, []);

  return null;
}

function IdleTabPrefetcher() {
  useEffect(() => {
    const run = () => {
      void loadExploreScreen();
      void loadProfileScreen();
      void loadReksScreen();
      void loadMessagesInboxScreen();
      void loadCreatePostScreen();
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(run, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(run, 1400);
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <AppErrorBoundary>
        <ThemeProvider>
          <LanguageProvider>
          <AuthProvider>
            <MessagingProvider>
              <SharedListeningProvider>
              <LiveSessionProvider>
              <NativeDeepLinkHandler />
              <RouteAudioGuard />
              <IdleTabPrefetcher />
              <CallOverlayMount />
              <SharedListeningOverlays />
              <BilliardsInviteOverlay />
              <ChessInviteOverlay />
              <BackgammonInviteOverlay />
              <UnoInviteOverlay />
              <HangmanInviteOverlay />
              <VampireInviteOverlay />
              <WhoAmIInviteOverlay />
              <TruthDareInviteOverlay />
              <LiarCafeInviteOverlay />
              <DrawGuessInviteOverlay />
              <MoleInviteOverlay />
              <EmojiGuessInviteOverlay />
              <RacingInviteOverlay />
              <LiveOverlayMount />
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  {/* Mevcut 0.1.1 Auth akışı (korunur) */}
                  <Route path="/" element={<WelcomeScreen />} />
                  <Route path="/signup" element={<SignupFlowScreen />} />
                  <Route path="/login" element={<LoginScreen />} />
                  <Route path="/verify-email" element={<VerifyEmailScreen />} />
                  <Route path="/reset-password" element={<ResetPasswordScreen />} />
                  <Route path="/auth/callback" element={<AuthCallbackScreen />} />
                  <Route path="/complete-profile" element={<GoogleOnboardingScreen />} />
                  <Route path="/provider-conflict" element={<ProviderConflictScreen />} />

                  {/* Sosyal Akış, Profil, Reks ve Hikâyeler */}
                  <Route
                    path="/home"
                    element={
                      <ProtectedRoute>
                        <FeedScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/explore"
                    element={
                      <ProtectedRoute>
                        <ExploreScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/hashtag/:tag"
                    element={
                      <ProtectedRoute>
                        <HashtagDetailScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/create"
                    element={
                      <ProtectedRoute>
                        <CreatePostScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/create/story"
                    element={
                      <ProtectedRoute>
                        <CreateStoryScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/create/reks"
                    element={
                      <ProtectedRoute>
                        <CreateReksScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/create/live"
                    element={
                      <ProtectedRoute>
                        <LiveRouteBridge mode="host" />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/live/:streamId"
                    element={
                      <ProtectedRoute>
                        <LiveRouteBridge mode="viewer" />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/reels"
                    element={
                      <ProtectedRoute>
                        <ReksScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/reks"
                    element={
                      <ProtectedRoute>
                        <ReksScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile"
                    element={
                      <ProtectedRoute>
                        <ProfileScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile/edit"
                    element={
                      <ProtectedRoute>
                        <EditProfileScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile/connections/:tab"
                    element={
                      <ProtectedRoute>
                        <FollowConnectionsScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/u/:username"
                    element={
                      <ProtectedRoute>
                        <ProfileScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/u/:username/connections/:tab"
                    element={
                      <ProtectedRoute>
                        <FollowConnectionsScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/activity"
                    element={
                      <ProtectedRoute>
                        <ActivityScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/messages"
                    element={
                      <ProtectedRoute>
                        <MessagesInboxScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/messages/invite/:token"
                    element={
                      <ProtectedRoute>
                        <GroupInviteJoinScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/messages/:conversationId"
                    element={
                      <ProtectedRoute>
                        <ChatScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/add-account"
                    element={
                      <ProtectedRoute>
                        <AddAccountScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/account-info"
                    element={
                      <ProtectedRoute>
                        <HomeScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/settings/creator-application"
                    element={
                      <ProtectedRoute>
                        <CreatorApplicationScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/creator-studio"
                    element={
                      <ProtectedRoute>
                        <CreatorStudioScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/creator-applications"
                    element={
                      <ProtectedRoute>
                        <AdminPanelScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games"
                    element={
                      <ProtectedRoute>
                        <GamesHubScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/billiards/practice"
                    element={
                      <ProtectedRoute>
                        <BilliardsMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/billiards/:matchId"
                    element={
                      <ProtectedRoute>
                        <BilliardsMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/chess/practice"
                    element={
                      <ProtectedRoute>
                        <ChessMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/chess/:matchId"
                    element={
                      <ProtectedRoute>
                        <ChessMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/backgammon/practice"
                    element={
                      <ProtectedRoute>
                        <BackgammonMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/backgammon/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <BackgammonMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/backgammon/:matchId"
                    element={
                      <ProtectedRoute>
                        <BackgammonMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/uno/practice"
                    element={
                      <ProtectedRoute>
                        <UnoMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/uno/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <UnoMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/uno/:roomId"
                    element={
                      <ProtectedRoute>
                        <UnoMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/hangman/practice"
                    element={
                      <ProtectedRoute>
                        <HangmanMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/hangman/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <HangmanMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/hangman/:roomId"
                    element={
                      <ProtectedRoute>
                        <HangmanMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/vampire/practice"
                    element={
                      <ProtectedRoute>
                        <VampireMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/vampire/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <VampireMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/vampire/:roomId"
                    element={
                      <ProtectedRoute>
                        <VampireMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/whoami/practice"
                    element={
                      <ProtectedRoute>
                        <WhoAmIMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/whoami/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <WhoAmIMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/whoami/:matchId"
                    element={
                      <ProtectedRoute>
                        <WhoAmIMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/truthdare/practice"
                    element={
                      <ProtectedRoute>
                        <TruthDareMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/truthdare/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <TruthDareMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/truthdare/:roomId"
                    element={
                      <ProtectedRoute>
                        <TruthDareMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/liarcafe/practice"
                    element={
                      <ProtectedRoute>
                        <LiarCafeMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/liarcafe/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <LiarCafeMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/liarcafe/:roomId"
                    element={
                      <ProtectedRoute>
                        <LiarCafeMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/drawguess/new"
                    element={
                      <ProtectedRoute>
                        <DrawGuessCreateScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/drawguess/practice"
                    element={
                      <ProtectedRoute>
                        <DrawGuessMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/drawguess/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <DrawGuessMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/drawguess/:roomId"
                    element={
                      <ProtectedRoute>
                        <DrawGuessMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/mole/new"
                    element={
                      <ProtectedRoute>
                        <MoleCreateScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/mole/practice"
                    element={
                      <ProtectedRoute>
                        <MoleMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/mole/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <MoleMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/mole/:roomId"
                    element={
                      <ProtectedRoute>
                        <MoleMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/emojiguess/new"
                    element={
                      <ProtectedRoute>
                        <EmojiGuessCreateScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/emojiguess/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <EmojiGuessMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/emojiguess/:roomId"
                    element={
                      <ProtectedRoute>
                        <EmojiGuessMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/racing"
                    element={
                      <ProtectedRoute>
                        <RacingGarageScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/racing/practice"
                    element={
                      <ProtectedRoute>
                        <RacingMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/racing/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <RacingMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/racing/:roomId"
                    element={
                      <ProtectedRoute>
                        <RacingMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/bowling/new"
                    element={
                      <ProtectedRoute>
                        <BowlingCreateScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/bowling/practice"
                    element={
                      <ProtectedRoute>
                        <BowlingMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/bowling/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <BowlingMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/bowling/:roomId"
                    element={
                      <ProtectedRoute>
                        <BowlingMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/jenga/new"
                    element={
                      <ProtectedRoute>
                        <JengaCreateScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/jenga/practice"
                    element={
                      <ProtectedRoute>
                        <JengaMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/jenga/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <JengaMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/jenga/:roomId"
                    element={
                      <ProtectedRoute>
                        <JengaMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/minigolf/new"
                    element={
                      <ProtectedRoute>
                        <MinigolfCreateScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/minigolf/practice"
                    element={
                      <ProtectedRoute>
                        <MinigolfMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/minigolf/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <MinigolfMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/minigolf/:roomId"
                    element={
                      <ProtectedRoute>
                        <MinigolfMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/chaos/new"
                    element={
                      <ProtectedRoute>
                        <ChaosCreateScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/chaos/practice"
                    element={
                      <ProtectedRoute>
                        <ChaosMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/chaos/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <ChaosMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/chaos/:roomId"
                    element={
                      <ProtectedRoute>
                        <ChaosMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/basketball/new"
                    element={
                      <ProtectedRoute>
                        <BasketballCreateScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/basketball/practice"
                    element={
                      <ProtectedRoute>
                        <BasketballMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/basketball/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <BasketballMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/basketball/:roomId"
                    element={
                      <ProtectedRoute>
                        <BasketballMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/squid/new"
                    element={
                      <ProtectedRoute>
                        <SquidCreateScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/squid/practice"
                    element={
                      <ProtectedRoute>
                        <SquidMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/squid/join/:roomCode"
                    element={
                      <ProtectedRoute>
                        <SquidMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/games/squid/:roomId"
                    element={
                      <ProtectedRoute>
                        <SquidMatchScreen />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
              </LiveSessionProvider>
              </SharedListeningProvider>
            </MessagingProvider>
          </AuthProvider>
          </LanguageProvider>
        </ThemeProvider>
      </AppErrorBoundary>
    </BrowserRouter>
  );
}

export default App;
