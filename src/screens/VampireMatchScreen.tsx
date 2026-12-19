import {
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Eye,
  Ghost,
  Loader2,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings,
  Shield,
  Skull,
  Smile,
  Sparkles,
  Sun,
  Swords,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Vote,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import {
  VampireVillage3D,
  type VampireVillage3DHandle,
} from '../games/vampire/VampireVillage3D';
import { VampireRulesModal } from '../games/vampire/VampireRulesModal';
import { EMOTE_EMOJI_MAP } from '../games/vampire/vampireAvatars';
import {
  advanceFromEliminationToNextNight,
  canUserSeeChatChannel,
  createBotPracticeLobby,
  enterDiscussionPhase,
  enterNightPhase,
  enterVotingPhase,
  generateBotDiscussionLine,
  resolveNightToDawn,
  resolveVotingToElimination,
  runBotsDayVotes,
  runBotsNightActions,
  startVampireMatch,
  submitDayVote,
  submitNightAction,
} from '../games/vampire/vampireEngine';
import {
  resolveRoleDistribution,
  VAMPIRE_ROLE_INFO,
} from '../games/vampire/vampireRoles';
import { vampireSound } from '../games/vampire/vampireSoundEngine';
import { VampireProximityVoiceEngine } from '../games/vampire/vampireVoiceEngine';
import {
  DEFAULT_VAMPIRE_SETTINGS,
  VAMPIRE_MAX_PLAYERS,
  VAMPIRE_MIN_PLAYERS,
  type DetectiveReport,
  type VampireChatChannel,
  type VampireEmoteId,
  type VampireMatchState,
  type VampirePhase,
  type VampirePlayerEntity,
  type VampireRole,
  type VampireRoomSettings,
} from '../games/vampire/types';
import {
  advanceVampirePhaseServer,
  createVampireRoom,
  fetchVampireRoomBundle,
  formatVampireErrorMessage,
  joinVampireRoom,
  leaveVampireRoomServer,
  sendVampireChatServer,
  sendVampireHeartbeat,
  setVampireReady,
  startVampireGameServer,
  submitVampireDayVoteServer,
  submitVampireNightActionServer,
  subscribeToVampireRoom,
  updateVampireRoomSettings,
  type VampireRealtimeSubscription,
  type VampireRoomBundle,
} from '../services/vampireService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { followOrRequestUser, searchProfiles } from '../services/socialService';
import type { ProfileSummary } from '../types/social';
import { restoreDefaultOrientation } from '../utils/screenOrientation';
import { resolveAvatarUrl } from '../utils/socialUtils';

const EMOTE_LIST: { id: VampireEmoteId; label: string }[] = [
  { id: 'wave', label: 'Selam' },
  { id: 'cheer', label: 'Alkış' },
  { id: 'suspect', label: 'Şüpheli' },
  { id: 'shock', label: 'Şaşkın' },
  { id: 'laugh', label: 'Gül' },
];

const PRACTICE_COUNT_OPTIONS = [7, 10, 12, 15, 20] as const;

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem} sn`;
  return `${m} dk ${rem} sn`;
}

function getPhaseLabel(phase: VampirePhase, dayNumber: number, isRunoff: boolean): string {
  switch (phase) {
    case 'lobby':
      return 'Köy Meydanı Lobisi';
    case 'role_reveal':
      return 'Rol Dağıtımı';
    case 'night':
      return `Gece ${Math.max(1, dayNumber)}`;
    case 'dawn':
      return `Gün ${Math.max(1, dayNumber)} · Şafak`;
    case 'discussion':
      return `Gün ${Math.max(1, dayNumber)} · Tartışma`;
    case 'voting':
      return isRunoff
        ? `Gün ${Math.max(1, dayNumber)} · 2. Tur Oylama`
        : `Gün ${Math.max(1, dayNumber)} · Oylama`;
    case 'elimination':
      return `Gün ${Math.max(1, dayNumber)} · Eleme Portalı`;
    case 'finished':
      return 'Maç Sonu';
  }
}

function isValidTestRole(raw: string | null): raw is VampireRole {
  return raw === 'vampire' || raw === 'doctor' || raw === 'detective' || raw === 'villager';
}

export function VampireMatchScreen() {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const isPractice = !roomId && !roomCode;
  const myId = user?.id || 'local-player';
  const myUsername = profile?.username || 'oyuncu';
  const myDisplayName = profile?.display_name || profile?.username || 'Sen';
  const myAvatarUrl = resolveAvatarUrl(profile) ?? profile?.avatar_url ?? null;

  const initialBotCount = useMemo(() => {
    const raw = Number(searchParams.get('players') || '10');
    if (!Number.isFinite(raw)) return 10;
    return Math.max(VAMPIRE_MIN_PLAYERS, Math.min(VAMPIRE_MAX_PLAYERS, Math.floor(raw)));
  }, [searchParams]);

  const initialPreferredRole = useMemo<VampireRole | 'random'>(() => {
    const r = searchParams.get('role');
    return isValidTestRole(r) ? r : 'random';
  }, [searchParams]);

  // ── Core State (Practice vs Online) ──
  const [practicePlayerCount, setPracticePlayerCount] = useState<number>(initialBotCount);
  const [preferredRole, setPreferredRole] = useState<VampireRole | 'random'>(initialPreferredRole);
  const [practiceState, setPracticeState] = useState<VampireMatchState>(() =>
    createBotPracticeLobby({
      myId,
      myUsername,
      myDisplayName,
      myAvatarUrl,
      playerCount: initialBotCount,
    })
  );

  const [bundle, setBundle] = useState<VampireRoomBundle | null>(null);
  const [loadingOnline, setLoadingOnline] = useState<boolean>(!isPractice);
  const [connected, setConnected] = useState<boolean>(isPractice);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Live ephemeral broadcast overlays for Online 3D avatars
  const [livePositions, setLivePositions] = useState<
    Record<string, { x: number; z: number; yaw: number }>
  >({});
  const [liveEmotes, setLiveEmotes] = useState<
    Record<string, { emote: VampireEmoteId; at: number }>
  >({});
  const [liveSpeaking, setLiveSpeaking] = useState<Record<string, boolean>>({});

  // UI overlays & controls
  const [zoneName, setZoneName] = useState<string>('Merkez Meydan & Kamp Ateşi');
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => vampireSound.isMuted());
  const [micActive, setMicActive] = useState<boolean>(false);
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [playersModalOpen, setPlayersModalOpen] = useState<boolean>(false);
  const [inviteModalOpen, setInviteModalOpen] = useState<boolean>(false);
  const [rolePeekOpen, setRolePeekOpen] = useState<boolean>(false);
  const [roleDismissedForDay, setRoleDismissedForDay] = useState<number>(0);
  const [sheetCollapsed, setSheetCollapsed] = useState<boolean>(false);
  const [emoteMenuOpen, setEmoteMenuOpen] = useState<boolean>(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState<boolean>(false);
  const [chatChannel, setChatChannel] = useState<VampireChatChannel>('all');
  const [chatInput, setChatInput] = useState<string>('');
  const [selectedNightTarget, setSelectedNightTarget] = useState<string | null>(null);
  const [selectedVoteTarget, setSelectedVoteTarget] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<boolean>(false);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Settings draft modal state
  const [settingsDraft, setSettingsDraft] = useState<VampireRoomSettings>(DEFAULT_VAMPIRE_SETTINGS);

  // Invite search & friend requests
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<ProfileSummary[]>([]);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [invitedUserIds, setInvitedUserIds] = useState<Record<string, boolean>>({});
  const [addedFriendIds, setAddedFriendIds] = useState<Record<string, string>>({});

  // Virtual Joystick visual state
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const joyPointerIdRef = useRef<number | null>(null);
  const joyCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const villageRef = useRef<VampireVillage3DHandle | null>(null);
  const realtimeRef = useRef<VampireRealtimeSubscription | null>(null);
  const voiceRef = useRef<VampireProximityVoiceEngine | null>(null);
  const localPosRef = useRef<{ x: number; z: number }>({ x: 0, z: 4.5 });
  const prevPhaseRef = useRef<VampirePhase>('lobby');
  const advancingLockRef = useRef<number>(0);
  const botNightActedDayRef = useRef<number>(0);
  const botVotedKeyRef = useRef<string>('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  // Portrait orientation lock/restore for mobile
  useEffect(() => {
    void restoreDefaultOrientation();
  }, []);

  // Join by room code route (/games/vampire/join/:roomCode)
  useEffect(() => {
    if (!roomCode || roomId) return;
    let active = true;
    setLoadingOnline(true);
    setErrorMsg(null);
    void joinVampireRoom({ roomCode })
      .then((joined) => {
        if (!active) return;
        navigate(`/games/vampire/${joined.id}`, { replace: true });
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(formatVampireErrorMessage(err));
        setLoadingOnline(false);
      });
    return () => {
      active = false;
    };
  }, [roomCode, roomId, navigate]);

  // Load & subscribe to Online Room
  const refreshOnlineBundle = useCallback(async () => {
    if (!roomId || !user?.id) return;
    try {
      const next = await fetchVampireRoomBundle(roomId, user.id);
      if (!next) {
        setErrorMsg('Vampir Köylü odası bulunamadı veya kapatıldı.');
        setLoadingOnline(false);
        return;
      }
      setBundle(next);
      setLoadingOnline(false);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(formatVampireErrorMessage(err));
      setLoadingOnline(false);
    }
  }, [roomId, user?.id]);

  useEffect(() => {
    if (isPractice || !roomId || !user?.id) return;
    let active = true;
    setLoadingOnline(true);

    // Ensure current user is joined in the room (idempotent RPC for reconnect / direct link)
    void joinVampireRoom({ roomId })
      .catch(() => {
        // Already started / already member -> fetch bundle directly
      })
      .finally(() => {
        if (active) void refreshOnlineBundle();
      });

    const sub = subscribeToVampireRoom(roomId, {
      onConnectionStatus: (ok) => {
        if (active) setConnected(ok);
      },
      onStateChanged: () => {
        if (active) void refreshOnlineBundle();
      },
      onRemotePosition: (p) => {
        setLivePositions((prev) => ({ ...prev, [p.userId]: { x: p.x, z: p.z, yaw: p.yaw } }));
      },
      onRemoteEmote: (e) => {
        setLiveEmotes((prev) => ({ ...prev, [e.userId]: { emote: e.emote, at: Date.now() } }));
      },
      onRemoteSpeaking: (s) => {
        setLiveSpeaking((prev) => ({ ...prev, [s.userId]: s.speaking }));
      },
      onVoiceSignal: (sig) => {
        void voiceRef.current?.handleIncomingSignal(sig);
      },
    });
    realtimeRef.current = sub;

    const hb = window.setInterval(() => {
      void sendVampireHeartbeat(roomId);
    }, 10_000);

    return () => {
      active = false;
      window.clearInterval(hb);
      sub.unsubscribe();
      realtimeRef.current = null;
    };
  }, [isPractice, roomId, user?.id, refreshOnlineBundle]);

  // Voice Chat Engine lifecycle
  useEffect(() => {
    const engine = new VampireProximityVoiceEngine();
    engine.configure({
      localId: myId,
      onSignalOut: (sig) => {
        realtimeRef.current?.broadcastVoiceSignal(sig);
      },
      onSpeakingChange: (speaking) => {
        setLiveSpeaking((prev) => ({ ...prev, [myId]: speaking }));
        if (!isPractice) {
          realtimeRef.current?.broadcastSpeaking({ userId: myId, speaking });
        }
      },
    });
    voiceRef.current = engine;
    return () => {
      engine.dispose();
      voiceRef.current = null;
    };
  }, [myId, isPractice]);

  // Unified Derived Game View Model
  const phase: VampirePhase = useMemo(() => {
    if (isPractice) return practiceState.phase;
    if (!bundle || bundle.room.phase === 'cancelled') return 'lobby';
    return bundle.room.phase;
  }, [isPractice, practiceState.phase, bundle]);

  const dayNumber = isPractice ? practiceState.dayNumber : bundle?.room.day_number ?? 0;
  const settings = isPractice
    ? practiceState.settings
    : bundle?.settings ?? DEFAULT_VAMPIRE_SETTINGS;
  const activeRoomCode = isPractice ? practiceState.roomCode : bundle?.room.room_code ?? '-----';
  const phaseEndsAtMs = useMemo(() => {
    if (isPractice) return practiceState.phaseEndsAtMs;
    const raw = bundle?.room.phase_deadline_at;
    return raw ? Date.parse(raw) || 0 : 0;
  }, [isPractice, practiceState.phaseEndsAtMs, bundle?.room.phase_deadline_at]);

  const players: VampirePlayerEntity[] = useMemo(() => {
    const base = isPractice ? practiceState.players : bundle?.players ?? [];
    return base.map((p) => {
      const pos = livePositions[p.id];
      const emo = liveEmotes[p.id];
      const spk = liveSpeaking[p.id];
      const keepSeatPos =
        phase === 'discussion' || phase === 'voting' || phase === 'dawn' || phase === 'role_reveal';
      return {
        ...p,
        x: !keepSeatPos && pos && p.id !== myId ? pos.x : p.x,
        z: !keepSeatPos && pos && p.id !== myId ? pos.z : p.z,
        yaw: !keepSeatPos && pos && p.id !== myId ? pos.yaw : p.yaw,
        activeEmote: emo ? emo.emote : p.activeEmote,
        activeEmoteAt: emo ? emo.at : p.activeEmoteAt,
        isSpeaking: typeof spk === 'boolean' ? spk : p.isSpeaking,
      };
    });
  }, [isPractice, practiceState.players, bundle?.players, livePositions, liveEmotes, liveSpeaking, phase, myId]);

  const me = useMemo(() => players.find((p) => p.id === myId) ?? players[0], [players, myId]);
  const myRole: VampireRole | undefined = isPractice ? me?.role : bundle?.mySecret?.role ?? me?.role;
  const isHost = isPractice ? true : bundle?.room.host_id === myId;
  const myIsGhost = Boolean(me && (me.isGhost || !me.alive));
  const myIsVampire = myRole === 'vampire';

  const vampireVotes = isPractice ? practiceState.vampireVotes : bundle?.vampireVotes ?? {};
  const dayVotes = isPractice ? practiceState.dayVotes : bundle?.dayVotes ?? {};
  const runoffCandidates = isPractice
    ? practiceState.runoffCandidates
    : bundle?.room.runoff_candidates ?? [];
  const lastDawn = isPractice ? practiceState.lastDawn : bundle?.room.last_dawn_json ?? null;
  const lastElimination = isPractice
    ? practiceState.lastElimination
    : bundle?.room.last_elimination_json ?? null;
  const winnerSide = isPractice ? practiceState.winnerSide : bundle?.room.winner_side ?? null;
  const winReason = isPractice ? practiceState.winReason : bundle?.room.win_reason ?? null;

  const myNightTarget = useMemo(() => {
    if (isPractice) {
      if (myRole === 'vampire') return practiceState.vampireVotes[myId] ?? null;
      if (myRole === 'doctor') return practiceState.doctorTargets[myId] ?? null;
      if (myRole === 'detective') return practiceState.detectiveTargets[myId] ?? null;
      return null;
    }
    return bundle?.myNightTarget ?? null;
  }, [
    isPractice,
    myRole,
    myId,
    practiceState.vampireVotes,
    practiceState.doctorTargets,
    practiceState.detectiveTargets,
    bundle?.myNightTarget,
  ]);

  const myDetectiveReports: DetectiveReport[] = useMemo(() => {
    if (isPractice) return practiceState.detectiveReportsByUser[myId] ?? [];
    return bundle?.mySecret?.detective_reports ?? [];
  }, [isPractice, practiceState.detectiveReportsByUser, myId, bundle?.mySecret?.detective_reports]);

  const myLastSelfProtectNight = useMemo(() => {
    if (isPractice) return practiceState.doctorLastSelfProtectNight[myId] ?? -10;
    return bundle?.mySecret?.last_self_protect_night ?? -10;
  }, [
    isPractice,
    practiceState.doctorLastSelfProtectNight,
    myId,
    bundle?.mySecret?.last_self_protect_night,
  ]);

  const fellowVampires = useMemo(() => {
    if (!myIsVampire) return [];
    if (isPractice) {
      return players.filter((p) => p.role === 'vampire' && p.id !== myId);
    }
    const ids = new Set(bundle?.mySecret?.fellow_vampire_ids ?? []);
    return players.filter((p) => ids.has(p.id) && p.id !== myId);
  }, [myIsVampire, isPractice, players, myId, bundle?.mySecret?.fellow_vampire_ids]);

  const visibleMessages = useMemo(() => {
    const raw = isPractice ? practiceState.messages : bundle?.messages ?? [];
    return raw.filter((m) => canUserSeeChatChannel(me, m.channel));
  }, [isPractice, practiceState.messages, bundle?.messages, me]);

  const filteredChannelMessages = useMemo(
    () => visibleMessages.filter((m) => m.channel === chatChannel),
    [visibleMessages, chatChannel]
  );

  // Remaining phase countdown seconds
  const remainingSec = useMemo(() => {
    if (!phaseEndsAtMs || phase === 'lobby' || phase === 'finished') return 0;
    return Math.max(0, Math.ceil((phaseEndsAtMs - nowTick) / 1000));
  }, [phaseEndsAtMs, phase, nowTick]);

  // Free walk allowed in Lobby, Night (explore dark village!), or anytime as Ghost!
  const canFreeWalk = phase === 'lobby' || phase === 'night' || myIsGhost;

  // Can use microphone in current phase?
  const micLockedByRule = useMemo(() => {
    if (phase === 'night' && settings.nightVoiceMuted && !myIsGhost) {
      return 'Gece evresinde oda kuralı gereği mikrofonlar kapalı.';
    }
    if (phase === 'role_reveal') {
      return 'Rol dağıtımı sırasında sessizlik...';
    }
    return null;
  }, [phase, settings.nightVoiceMuted, myIsGhost]);

  // Auto-mute mic when Night Mute activates
  useEffect(() => {
    if (micLockedByRule && micActive) {
      void voiceRef.current?.setMicEnabled(false);
      setMicActive(false);
    }
  }, [micLockedByRule, micActive]);

  // Connect WebRTC peers in online rooms & update proximity mix
  useEffect(() => {
    if (isPractice || !connected || !voiceRef.current) return;
    for (const p of players) {
      if (p.id !== myId && p.online && myId < p.id) {
        void voiceRef.current.connectToPeer(p.id, true);
      }
    }
  }, [isPractice, connected, players, myId]);

  useEffect(() => {
    if (isPractice || !voiceRef.current) return;
    voiceRef.current.updateSpatialMix({
      localPos: localPosRef.current,
      localIsGhost: myIsGhost,
      nightMuted: phase === 'night' && settings.nightVoiceMuted && !myIsGhost,
      proximityEnabled: settings.proximityVoice && phase === 'lobby',
      remotes: players
        .filter((p) => p.id !== myId)
        .map((p) => ({ id: p.id, x: p.x, z: p.z, isGhost: p.isGhost || !p.alive })),
    });
  }, [isPractice, myIsGhost, phase, settings.nightVoiceMuted, settings.proximityVoice, players, myId]);

  // Sound effects & selection resets on phase transitions
  useEffect(() => {
    const prev = prevPhaseRef.current;
    if (prev !== phase) {
      prevPhaseRef.current = phase;
      setSelectedNightTarget(null);
      setSelectedVoteTarget(null);
      setSheetCollapsed(false);

      if (phase === 'role_reveal') {
        setRoleDismissedForDay(0);
        vampireSound.playRoleReveal(myRole === 'vampire');
      } else if (phase === 'night') {
        vampireSound.playNightFall();
      } else if (phase === 'dawn') {
        vampireSound.playSunrise();
      } else if (phase === 'elimination') {
        vampireSound.playPortalElimination();
      } else if (phase === 'finished') {
        const myTeam = myRole === 'vampire' ? 'vampires' : 'villagers';
        vampireSound.playVictory(winnerSide === myTeam);
      }
    }
  }, [phase, myRole, winnerSide]);

  // Keep chat channel valid (e.g., if player dies -> can switch to ghost; never stuck in vampire/ghost if unauthorized)
  useEffect(() => {
    if (!canUserSeeChatChannel(me, chatChannel)) {
      setChatChannel('all');
    }
  }, [me, chatChannel]);

  // Auto-scroll chat log
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [filteredChannelMessages.length, chatDrawerOpen, phase]);

  // 1-second global clock + Online Phase Advancement + Practice Phase & Bot Simulation Loop
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      setNowTick(now);

      if (isPractice) {
        setPracticeState((cur) => {
          if (cur.phase === 'lobby' || cur.phase === 'finished') return cur;

          // Bot Night Actions (trigger after 2.2s into night so player sees live vampire teammate vote!)
          if (cur.phase === 'night' && botNightActedDayRef.current !== cur.dayNumber) {
            const elapsed = cur.settings.nightSeconds * 1000 - (cur.phaseEndsAtMs - now);
            if (elapsed >= 2200) {
              botNightActedDayRef.current = cur.dayNumber;
              return runBotsNightActions(cur);
            }
          }

          // Bot Day Votes (trigger after 2.5s into voting)
          const voteKey = `${cur.dayNumber}-${cur.runoffCandidates.length}`;
          if (cur.phase === 'voting' && botVotedKeyRef.current !== voteKey) {
            const elapsed = cur.settings.votingSeconds * 1000 - (cur.phaseEndsAtMs - now);
            if (elapsed >= 2500) {
              botVotedKeyRef.current = voteKey;
              return runBotsDayVotes(cur);
            }
          }

          // Auto-advance when timer expires
          if (cur.phaseEndsAtMs > 0 && now >= cur.phaseEndsAtMs) {
            if (cur.phase === 'role_reveal') {
              return enterNightPhase(cur, now);
            }
            if (cur.phase === 'night') {
              const withBots = runBotsNightActions(cur);
              return resolveNightToDawn(withBots, now);
            }
            if (cur.phase === 'dawn') {
              return enterDiscussionPhase(cur, now);
            }
            if (cur.phase === 'discussion') {
              return enterVotingPhase(cur, [], now);
            }
            if (cur.phase === 'voting') {
              const withVotes = runBotsDayVotes(cur);
              return resolveVotingToElimination(withVotes, now);
            }
            if (cur.phase === 'elimination') {
              return advanceFromEliminationToNextNight(cur, now);
            }
          }
          return cur;
        });
      } else if (
        roomId &&
        bundle &&
        phase !== 'lobby' &&
        phase !== 'finished' &&
        phaseEndsAtMs > 0 &&
        now >= phaseEndsAtMs + 800 &&
        now - advancingLockRef.current > 2500
      ) {
        advancingLockRef.current = now;
        void advanceVampirePhaseServer(roomId, false)
          .then(() => refreshOnlineBundle())
          .catch(() => {
            // Another client may have advanced simultaneously
          });
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isPractice, roomId, bundle, phase, phaseEndsAtMs, refreshOnlineBundle]);

  // Practice Bot Discussion Chat & Speaking Ring Animation
  useEffect(() => {
    if (!isPractice || practiceState.phase !== 'discussion') return;
    const timer = window.setInterval(() => {
      setPracticeState((cur) => {
        if (cur.phase !== 'discussion') return cur;
        const livingBots = cur.players.filter((p) => p.alive && p.isBot);
        if (livingBots.length === 0) return cur;
        const speaker = livingBots[Math.floor(Math.random() * livingBots.length)];
        const text = generateBotDiscussionLine(cur, speaker);

        setLiveSpeaking((prev) => ({ ...prev, [speaker.id]: true }));
        window.setTimeout(() => {
          setLiveSpeaking((prev) => ({ ...prev, [speaker.id]: false }));
        }, 2400);

        return {
          ...cur,
          messages: [
            ...cur.messages.slice(-55),
            {
              id: `bot-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              senderId: speaker.id,
              senderName: speaker.displayName,
              senderSeat: speaker.seatNumber,
              channel: 'all',
              body: text,
              createdAt: Date.now(),
            },
          ],
        };
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isPractice, practiceState.phase]);

  // Invite search debounce
  useEffect(() => {
    if (!inviteModalOpen || !user?.id) return;
    const q = inviteQuery.trim();
    const timer = window.setTimeout(() => {
      setInviteLoading(true);
      void searchProfiles(q, user.id)
        .then((res) => setInviteResults(res.slice(0, 12)))
        .catch(() => setInviteResults([]))
        .finally(() => setInviteLoading(false));
    }, 240);
    return () => window.clearTimeout(timer);
  }, [inviteModalOpen, inviteQuery, user?.id]);

  // ── Actions ──
  const handleToggleSfx = () => {
    const next = !sfxMuted;
    setSfxMuted(next);
    vampireSound.setMuted(next);
  };

  const handleToggleMic = async () => {
    if (micLockedByRule) {
      showToast(micLockedByRule);
      return;
    }
    if (!voiceRef.current) return;
    const next = !micActive;
    const res = await voiceRef.current.setMicEnabled(next);
    if (!res.ok) {
      showToast(res.error || 'Mikrofon açılamadı.');
      setMicActive(false);
    } else {
      setMicActive(next);
      showToast(next ? 'Mikrofon açık — konuşabilirsin!' : 'Mikrofon kapatıldı.');
    }
  };

  const handleTriggerEmote = (emote: VampireEmoteId) => {
    setEmoteMenuOpen(false);
    vampireSound.playActionSelect();
    setLiveEmotes((prev) => ({ ...prev, [myId]: { emote, at: Date.now() } }));
    if (!isPractice) {
      realtimeRef.current?.broadcastEmote({ userId: myId, emote });
    }
  };

  const handleLocalMove = useCallback(
    (x: number, z: number, yaw: number) => {
      localPosRef.current = { x, z };
      if (!isPractice) {
        realtimeRef.current?.broadcastPosition({ userId: myId, x, z, yaw });
      }
    },
    [isPractice, myId]
  );

  const handleLeaveRoom = async () => {
    if (!isPractice && roomId) {
      try {
        await leaveVampireRoomServer(roomId);
      } catch {
        // ignore
      }
    }
    navigate('/games');
  };

  const handleCopyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(activeRoomCode);
      setCopiedCode(true);
      showToast(`Oda kodu kopyalandı: #${activeRoomCode}`);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      showToast(`Oda Kodu: #${activeRoomCode}`);
    }
  };

  const handlePracticeCountChange = (count: number) => {
    setPracticePlayerCount(count);
    setPracticeState((cur) =>
      createBotPracticeLobby({
        myId,
        myUsername,
        myDisplayName,
        myAvatarUrl,
        playerCount: count,
        settings: { ...cur.settings, maxPlayers: Math.max(count, cur.settings.maxPlayers) },
      })
    );
  };

  const handleToggleReady = async () => {
    if (isPractice || !roomId || !me) return;
    setBusyAction(true);
    try {
      await setVampireReady(roomId, !me.isReady);
      vampireSound.playActionSelect();
      await refreshOnlineBundle();
    } catch (err) {
      showToast(formatVampireErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleStartGame = async () => {
    if (players.length < VAMPIRE_MIN_PLAYERS) {
      showToast(`Oyunu başlatmak için en az ${VAMPIRE_MIN_PLAYERS} oyuncu gerekir.`);
      return;
    }
    if (isPractice) {
      botNightActedDayRef.current = 0;
      botVotedKeyRef.current = '';
      setPracticeState((cur) =>
        startVampireMatch(
          cur,
          preferredRole === 'random' ? null : { userId: myId, role: preferredRole }
        )
      );
      return;
    }
    if (!roomId) return;
    setBusyAction(true);
    try {
      await startVampireGameServer(roomId);
      await refreshOnlineBundle();
    } catch (err) {
      showToast(formatVampireErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleOpenSettings = () => {
    setSettingsDraft({ ...settings });
    setSettingsOpen(true);
  };

  const handleSaveSettings = async () => {
    if (isPractice) {
      setPracticeState((cur) => ({ ...cur, settings: { ...settingsDraft } }));
      setSettingsOpen(false);
      showToast('Oda ayarları güncellendi.');
      return;
    }
    if (!roomId) return;
    setBusyAction(true);
    try {
      await updateVampireRoomSettings(roomId, settingsDraft);
      await refreshOnlineBundle();
      setSettingsOpen(false);
      showToast('Oda ayarları kaydedildi.');
    } catch (err) {
      showToast(formatVampireErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmNightAction = async () => {
    if (!selectedNightTarget || !me || !me.alive) return;
    if (isPractice) {
      const res = submitNightAction(practiceState, myId, selectedNightTarget);
      if (!res.accepted) {
        showToast(res.reason || 'Bu hedef seçilemez.');
        return;
      }
      vampireSound.playActionSelect();
      // Pratik modda tüm botları da koordine edip geceyi hızlıca sonuçlandırma seçeneği
      let next = runBotsNightActions(res.nextState);
      botNightActedDayRef.current = next.dayNumber;
      setPracticeState(next);
      showToast(
        myRole === 'vampire'
          ? 'Saldırı oyun kaydedildi! Diğer vampirler hedefine yöneldi.'
          : myRole === 'doctor'
            ? 'Koruma kalkanı hazırlandı!'
            : 'Araştırma emri verildi! Sonuç sabah dosyana düşecek.'
      );
      return;
    }
    if (!roomId) return;
    setBusyAction(true);
    try {
      await submitVampireNightActionServer(roomId, selectedNightTarget);
      vampireSound.playActionSelect();
      await refreshOnlineBundle();
      showToast('Gece seçimin sunucuda onaylandı.');
    } catch (err) {
      showToast(formatVampireErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDayVote = async (targetKey: string) => {
    if (!me || !me.alive) return;
    if (isPractice) {
      const res = submitDayVote(practiceState, myId, targetKey);
      if (!res.accepted) {
        showToast(res.reason || 'Oy verilemedi.');
        return;
      }
      vampireSound.playVoteCast();
      setSelectedVoteTarget(targetKey);
      const withBots = runBotsDayVotes(res.nextState);
      botVotedKeyRef.current = `${withBots.dayNumber}-${withBots.runoffCandidates.length}`;
      setPracticeState(withBots);
      showToast(targetKey === 'skip' ? 'Oylamayı geçtin.' : 'Oyun sandığa atıldı!');
      return;
    }
    if (!roomId) return;
    setBusyAction(true);
    try {
      await submitVampireDayVoteServer(roomId, targetKey);
      vampireSound.playVoteCast();
      setSelectedVoteTarget(targetKey);
      await refreshOnlineBundle();
      showToast(targetKey === 'skip' ? 'Oylamayı geçtin.' : 'Oyun onaylandı!');
    } catch (err) {
      showToast(formatVampireErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleForceAdvancePhase = async () => {
    if (isPractice) {
      const now = Date.now();
      setPracticeState((cur) => {
        if (cur.phase === 'role_reveal') return enterNightPhase(cur, now);
        if (cur.phase === 'night') return resolveNightToDawn(runBotsNightActions(cur), now);
        if (cur.phase === 'dawn') return enterDiscussionPhase(cur, now);
        if (cur.phase === 'discussion') return enterVotingPhase(cur, [], now);
        if (cur.phase === 'voting') return resolveVotingToElimination(runBotsDayVotes(cur), now);
        if (cur.phase === 'elimination') return advanceFromEliminationToNextNight(cur, now);
        return cur;
      });
      return;
    }
    if (!roomId || !isHost) return;
    setBusyAction(true);
    try {
      await advanceVampirePhaseServer(roomId, true);
      await refreshOnlineBundle();
    } catch (err) {
      showToast(formatVampireErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleSendChat = async () => {
    const clean = chatInput.trim();
    if (!clean || !me) return;
    // Living cannot talk in ghost channel; ghosts can only send in ghost channel!
    const effectiveChannel: VampireChatChannel = myIsGhost
      ? 'ghost'
      : chatChannel === 'vampire' && myIsVampire
        ? 'vampire'
        : 'all';

    setChatInput('');
    if (isPractice) {
      setPracticeState((cur) => ({
        ...cur,
        messages: [
          ...cur.messages.slice(-70),
          {
            id: `msg-${Date.now()}`,
            senderId: me.id,
            senderName: me.displayName,
            senderSeat: me.seatNumber,
            channel: effectiveChannel,
            body: clean,
            createdAt: Date.now(),
          },
        ],
      }));
      return;
    }
    if (!roomId) return;
    try {
      await sendVampireChatServer(roomId, effectiveChannel, clean);
      await refreshOnlineBundle();
    } catch (err) {
      showToast(formatVampireErrorMessage(err));
    }
  };

  const handleInviteFriend = async (friend: ProfileSummary) => {
    if (!user?.id) return;
    setInvitedUserIds((prev) => ({ ...prev, [friend.id]: true }));
    try {
      let targetRoomId = roomId;
      let targetCode = activeRoomCode;
      let targetMax = settings.maxPlayers;
      let targetCount = players.length;

      if (isPractice || !targetRoomId) {
        const created = await createVampireRoom({
          mode: 'friends',
          maxPlayers: settings.maxPlayers,
          settings,
          inviteUserIds: [friend.id],
        });
        targetRoomId = created.id;
        targetCode = created.room_code;
        targetMax = created.max_players;
        targetCount = 1;
      }

      const convId = await createOrGetDirectConversation(friend.id);
      const roomMode = isPractice ? 'friends' : bundle?.room.mode ?? 'friends';
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `🦇 @${myUsername} seni Vampir Köylü 3D oyununa (#${targetCode}) davet etti!`,
        metadata: {
          reka_game_card: {
            kind: 'vampire_invite',
            roomId: targetRoomId,
            roomCode: targetCode,
            hostName: myDisplayName,
            inviterId: user.id,
            inviterUsername: myUsername,
            playerCount: targetCount,
            maxPlayers: targetMax,
            mode: roomMode,
          },
        },
      });
      showToast(`${friend.display_name || friend.username} oyuncusuna Vampir Köylü daveti gönderildi!`);
      if (isPractice && targetRoomId) {
        navigate(`/games/vampire/${targetRoomId}`);
      }
    } catch (err) {
      setInvitedUserIds((prev) => ({ ...prev, [friend.id]: false }));
      showToast(formatVampireErrorMessage(err));
    }
  };

  const handleAddFriendFromEnd = async (target: VampirePlayerEntity) => {
    if (!user?.id || target.isBot || target.id === user.id) return;
    try {
      const status = await followOrRequestUser(user.id, target.id, false);
      setAddedFriendIds((prev) => ({
        ...prev,
        [target.id]: status === 'requested' ? 'İstek Gönderildi' : 'Takip Edildi',
      }));
      showToast(`${target.displayName} için arkadaşlık isteği gönderildi!`);
    } catch {
      showToast('Arkadaş eklenirken bir sorun oluştu.');
    }
  };

  const handlePlayAgain = async () => {
    if (isPractice) {
      botNightActedDayRef.current = 0;
      botVotedKeyRef.current = '';
      setPracticeState(
        createBotPracticeLobby({
          myId,
          myUsername,
          myDisplayName,
          myAvatarUrl,
          playerCount: practicePlayerCount,
          settings,
        })
      );
      return;
    }
    try {
      const created = await createVampireRoom({
        mode: bundle?.room.mode ?? 'private',
        maxPlayers: settings.maxPlayers,
        settings,
      });
      navigate(`/games/vampire/${created.id}`);
    } catch (err) {
      showToast(formatVampireErrorMessage(err));
    }
  };

  // ── Virtual Joystick Pointer Handlers ──
  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canFreeWalk) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    joyCenterRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    joyPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoyFromClient(e.clientX, e.clientY);
  };

  const updateJoyFromClient = (clientX: number, clientY: number) => {
    const maxR = 38;
    const rawX = clientX - joyCenterRef.current.x;
    const rawY = clientY - joyCenterRef.current.y;
    const dist = Math.hypot(rawX, rawY);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(rawY, rawX);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setJoyKnob({ x: kx, y: ky, active: true });
    villageRef.current?.setJoystickVector(kx / maxR, ky / maxR);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoyFromClient(e.clientX, e.clientY);
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerIdRef.current = null;
    setJoyKnob({ x: 0, y: 0, active: false });
    villageRef.current?.setJoystickVector(0, 0);
  };

  // ── Computed Helpers for Sheets ──
  const livingPlayers = useMemo(() => players.filter((p) => p.alive), [players]);
  const roleDistribution = useMemo(
    () => resolveRoleDistribution(Math.max(VAMPIRE_MIN_PLAYERS, players.length), settings),
    [players.length, settings]
  );

  // Count vampire night votes per target
  const vampireVoteCountByTarget = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tid of Object.values(vampireVotes)) {
      map[tid] = (map[tid] ?? 0) + 1;
    }
    return map;
  }, [vampireVotes]);

  // Count day votes per target
  const dayVoteCountByTarget = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tid of Object.values(dayVotes)) {
      map[tid] = (map[tid] ?? 0) + 1;
    }
    return map;
  }, [dayVotes]);

  const totalDayVotesCast = Object.keys(dayVotes).length;
  const myDayVote = dayVotes[myId] ?? selectedVoteTarget ?? null;

  // Valid night targets for local player
  const nightTargets = useMemo(() => {
    if (!me || !me.alive || !myRole) return [];
    if (myRole === 'vampire') {
      const fellowIds = new Set(fellowVampires.map((f) => f.id));
      return livingPlayers.filter(
        (p) => p.id !== myId && p.role !== 'vampire' && !fellowIds.has(p.id)
      );
    }
    if (myRole === 'doctor') {
      return livingPlayers;
    }
    if (myRole === 'detective') {
      return livingPlayers.filter((p) => p.id !== myId);
    }
    return [];
  }, [me, myRole, fellowVampires, livingPlayers, myId]);

  const votingCandidates = useMemo(() => {
    if (runoffCandidates.length > 0) {
      return livingPlayers.filter((p) => runoffCandidates.includes(p.id));
    }
    return livingPlayers;
  }, [livingPlayers, runoffCandidates]);

  const myRoleInfo = myRole ? VAMPIRE_ROLE_INFO[myRole] : null;
  const showRoleCardOverlay =
    Boolean(myRoleInfo) &&
    (rolePeekOpen || (phase === 'role_reveal' && roleDismissedForDay !== dayNumber));

  const latestDetectiveReport = useMemo(() => {
    if (myDetectiveReports.length === 0) return null;
    return myDetectiveReports[myDetectiveReports.length - 1];
  }, [myDetectiveReports]);

  // ── Loading / Error State ──
  if (!isPractice && loadingOnline) {
    return (
      <div className="reka-vv-viewport reka-vv-center-screen">
        <div className="reka-vv-glass-card" style={{ maxWidth: 340, textAlign: 'center', padding: 24 }}>
          <Loader2 size={32} className="reka-spin" color="#93c5fd" style={{ margin: '0 auto 12px' }} />
          <h3 style={{ margin: '0 0 6px', color: '#f8fafc' }}>3D Köy Meydanı Yükleniyor</h3>
          <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1' }}>
            Oyuncular ve gizli roller sunucudan eşitleniyor...
          </p>
        </div>
      </div>
    );
  }

  if (!isPractice && errorMsg && !bundle) {
    return (
      <div className="reka-vv-viewport reka-vv-center-screen">
        <div className="reka-vv-glass-card" style={{ maxWidth: 360, textAlign: 'center', padding: 24 }}>
          <Moon size={34} color="#fb7185" style={{ margin: '0 auto 10px' }} />
          <h3 style={{ margin: '0 0 8px', color: '#f8fafc' }}>Vampir Köylü 3D</h3>
          <p style={{ margin: '0 0 16px', fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>
            {errorMsg}
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="reka-vv-btn-primary"
              onClick={() => navigate('/games/vampire/practice?players=10')}
            >
              3D Botlu Köyde Oyna
            </button>
            <button
              type="button"
              className="reka-vv-btn-ghost"
              onClick={() => navigate('/games')}
            >
              Oyun Merkezi
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`reka-vv-viewport phase-${phase}`}>
      {/* ═══ FULL-SCREEN 3D INTERACTIVE VILLAGE WORLD ═══ */}
      <div className="reka-vv-canvas-layer">
        <VampireVillage3D
          ref={villageRef}
          players={players}
          localPlayerId={myId}
          phase={phase}
          localIsGhost={myIsGhost}
          localIsVampire={myIsVampire}
          canFreeWalk={canFreeWalk}
          eliminatedPlayerId={phase === 'elimination' ? lastElimination?.eliminatedId : null}
          onLocalMoveBroadcast={handleLocalMove}
          onZoneChanged={setZoneName}
        />
      </div>

      {/* ═══ TOP HUD BAR ═══ */}
      <header className="reka-vv-topbar">
        <div className="reka-vv-top-row">
          <button
            type="button"
            className="reka-vv-icon-btn"
            onClick={() => void handleLeaveRoom()}
            aria-label="Ayrıl"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="reka-vv-title-cluster">
            <div className="reka-vv-title-line">
              <strong>Vampir Köylü</strong>
              <span className={`reka-vv-conn-dot ${connected ? 'is-on' : 'is-off'}`}>
                {isPractice ? '3D BOT' : connected ? <Wifi size={11} /> : <WifiOff size={11} />}
              </span>
            </div>
            <span className="reka-vv-room-sub">
              Oda #{activeRoomCode} · {livingPlayers.length}/{players.length} Yaşayan
            </span>
          </div>

          <div className="reka-vv-top-actions">
            {myRoleInfo && phase !== 'lobby' && (
              <button
                type="button"
                className="reka-vv-role-pill-btn"
                style={{ borderColor: myRoleInfo.cardBorder }}
                onClick={() => setRolePeekOpen(true)}
              >
                <span>{myRoleInfo.badge}</span>
                <span>Rolüm</span>
              </button>
            )}
            <button
              type="button"
              className="reka-vv-icon-btn"
              onClick={() => setPlayersModalOpen(true)}
              aria-label="Oyuncular"
            >
              <Users size={16} />
            </button>
            <button
              type="button"
              className="reka-vv-icon-btn"
              onClick={handleToggleSfx}
              aria-label={sfxMuted ? 'Sesi Aç' : 'Sesi Kapat'}
            >
              {sfxMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button
              type="button"
              className="reka-vv-icon-btn"
              onClick={() => setRulesOpen(true)}
              aria-label="Kurallar"
            >
              <BookOpen size={16} />
            </button>
            {isHost && phase === 'lobby' && (
              <button
                type="button"
                className="reka-vv-icon-btn"
                onClick={handleOpenSettings}
                aria-label="Oda Ayarları"
              >
                <Settings size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Phase & Countdown Pill + Current 3D Zone */}
        <div className="reka-vv-phase-row">
          <div className={`reka-vv-phase-pill is-${phase}`}>
            {phase === 'night' ? (
              <Moon size={14} color="#93c5fd" />
            ) : phase === 'voting' ? (
              <Vote size={14} color="#c4b5fd" />
            ) : phase === 'elimination' ? (
              <Sparkles size={14} color="#a78bfa" />
            ) : (
              <Sun size={14} color="#fcd34d" />
            )}
            <span>{getPhaseLabel(phase, dayNumber, runoffCandidates.length > 0)}</span>
            {remainingSec > 0 && (
              <strong className="reka-vv-phase-timer">
                <Clock size={12} />
                {formatClock(remainingSec)}
              </strong>
            )}
          </div>

          <div className="reka-vv-zone-pill">
            <MapPin size={12} color="#93c5fd" />
            <span>{zoneName}</span>
          </div>
        </div>

        {myIsGhost && phase !== 'finished' && (
          <div className="reka-vv-ghost-banner">
            <Ghost size={14} />
            <span>
              Hayalet Modu — Haritada özgürce dolaşabilir, yalnızca diğer hayaletlerle
              konuşabilirsin.
            </span>
          </div>
        )}
      </header>

      {/* ═══ TOAST NOTIFICATION ═══ */}
      {toastMsg && (
        <div className="reka-vv-toast" role="status">
          {toastMsg}
        </div>
      )}

      {/* ═══ 3D MOVEMENT JOYSTICK & FLOATING ACTION CONTROLS ═══ */}
      {phase !== 'finished' && (
        <div className="reka-vv-world-controls">
          {/* Bottom-Left: Mobile Virtual Joystick */}
          {canFreeWalk ? (
            <div
              className={`reka-vv-joystick ${joyKnob.active ? 'is-active' : ''}`}
              onPointerDown={handleJoyDown}
              onPointerMove={handleJoyMove}
              onPointerUp={handleJoyEnd}
              onPointerCancel={handleJoyEnd}
              aria-label="Hareket Joystick"
            >
              <div className="reka-vv-joy-ring" />
              <div
                className="reka-vv-joy-knob"
                style={{
                  transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
                }}
              />
            </div>
          ) : (
            <div />
          )}

          {/* Bottom-Right: Jump, Emote, Mic, Chat, Sheet Restore */}
          <div className="reka-vv-action-stack">
            {emoteMenuOpen && (
              <div className="reka-vv-emote-bar">
                {EMOTE_LIST.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    className="reka-vv-emote-chip"
                    onClick={() => handleTriggerEmote(em.id)}
                    title={em.label}
                  >
                    <span>{EMOTE_EMOJI_MAP[em.id]}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="reka-vv-fab-row">
              {canFreeWalk && (
                <button
                  type="button"
                  className="reka-vv-fab"
                  onClick={() => villageRef.current?.triggerJump()}
                  aria-label="Zıpla"
                  title="Zıpla"
                >
                  <ArrowUp size={18} />
                </button>
              )}

              <button
                type="button"
                className={`reka-vv-fab ${emoteMenuOpen ? 'is-lit' : ''}`}
                onClick={() => setEmoteMenuOpen((v) => !v)}
                aria-label="Emote"
                title="Emote"
              >
                <Smile size={18} />
              </button>

              <button
                type="button"
                className={`reka-vv-fab ${micActive ? 'is-mic-on' : ''} ${micLockedByRule ? 'is-locked' : ''}`}
                onClick={() => void handleToggleMic()}
                aria-label={micActive ? 'Mikrofonu Kapat' : 'Mikrofonu Aç'}
                title={micLockedByRule || 'Sesli Sohbet'}
              >
                {micActive ? <Mic size={18} /> : <MicOff size={18} />}
              </button>

              {phase !== 'discussion' && (
                <button
                  type="button"
                  className={`reka-vv-fab ${chatDrawerOpen ? 'is-lit' : ''}`}
                  onClick={() => setChatDrawerOpen((v) => !v)}
                  aria-label="Sohbet"
                  title="Sohbet"
                >
                  <MessageSquare size={18} />
                </button>
              )}

              {sheetCollapsed && phase !== 'role_reveal' && (
                <button
                  type="button"
                  className="reka-vv-fab is-accent"
                  onClick={() => setSheetCollapsed(false)}
                  aria-label="Paneli Aç"
                  title="Paneli Aç"
                >
                  <ChevronUp size={19} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ FLOATING CHAT DRAWER (Lobby, Night, Ghost) ═══ */}
      {chatDrawerOpen && phase !== 'discussion' && phase !== 'finished' && (
        <div className="reka-vv-chat-drawer">
          <div className="reka-vv-chat-head">
            <div className="reka-vv-chat-tabs">
              {!myIsGhost && (
                <button
                  type="button"
                  className={`reka-vv-chat-tab ${chatChannel === 'all' ? 'is-active' : ''}`}
                  onClick={() => setChatChannel('all')}
                >
                  Köy
                </button>
              )}
              {myIsVampire && !myIsGhost && (
                <button
                  type="button"
                  className={`reka-vv-chat-tab is-vamp ${chatChannel === 'vampire' ? 'is-active' : ''}`}
                  onClick={() => setChatChannel('vampire')}
                >
                  🦇 Vampir
                </button>
              )}
              {myIsGhost && (
                <button
                  type="button"
                  className={`reka-vv-chat-tab is-ghost ${chatChannel === 'ghost' ? 'is-active' : ''}`}
                  onClick={() => setChatChannel('ghost')}
                >
                  👻 Hayalet
                </button>
              )}
            </div>
            <button
              type="button"
              className="reka-vv-icon-btn"
              onClick={() => setChatDrawerOpen(false)}
              aria-label="Sohbeti Kapat"
            >
              <X size={15} />
            </button>
          </div>

          <div className="reka-vv-chat-list" ref={chatScrollRef}>
            {filteredChannelMessages.length === 0 ? (
              <div className="reka-vv-chat-empty">Henüz mesaj yok...</div>
            ) : (
              filteredChannelMessages.map((m) => (
                <div key={m.id} className={`reka-vv-chat-line ch-${m.channel}`}>
                  <strong>
                    {m.senderSeat > 0 ? `#${m.senderSeat} ` : ''}
                    {m.senderName}:
                  </strong>{' '}
                  <span>{m.body}</span>
                </div>
              ))
            )}
          </div>

          <form
            className="reka-vv-chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendChat();
            }}
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={
                myIsGhost
                  ? 'Hayaletlere mesaj yaz...'
                  : chatChannel === 'vampire'
                    ? 'Vampir takımına gizlice yaz...'
                    : 'Köy meydanına yaz...'
              }
              maxLength={240}
            />
            <button type="submit" aria-label="Gönder">
              <Send size={15} />
            </button>
          </form>
        </div>
      )}

      {/* ═══ PHASE 1: LOBBY BOTTOM SHEET ═══ */}
      {phase === 'lobby' && !sheetCollapsed && (
        <section className="reka-vv-bottom-sheet">
          <div className="reka-vv-sheet-head">
            <div>
              <div className="reka-vv-sheet-title">
                <strong>Köy Meydanı ({players.length}/{settings.maxPlayers})</strong>
                <button
                  type="button"
                  className="reka-vv-code-chip"
                  onClick={() => void handleCopyRoomCode()}
                >
                  <span>#{activeRoomCode}</span>
                  {copiedCode ? <Check size={12} /> : <Copy size={12} />}
                </button>
              </div>
              <div className="reka-vv-dist-line">
                🦇 {roleDistribution.vampires} Vampir · 🩺 {roleDistribution.doctors} Doktor · 🔍{' '}
                {roleDistribution.detectives} Dedektif · 🏘️ {roleDistribution.villagers} Köylü
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="reka-vv-mini-btn"
                onClick={() => setInviteModalOpen(true)}
              >
                <UserPlus size={14} />
                <span>Davet</span>
              </button>
              <button
                type="button"
                className="reka-vv-icon-btn"
                onClick={() => setSheetCollapsed(true)}
                aria-label="Küçült"
                title="3D Köyü Tam Ekran Gör"
              >
                <ChevronDown size={16} />
              </button>
            </div>
          </div>

          {/* Practice Quick Configuration Strip */}
          {isPractice && (
            <div className="reka-vv-practice-strip">
              <div className="reka-vv-chip-group">
                <span className="reka-vv-chip-label">Oyuncu:</span>
                {PRACTICE_COUNT_OPTIONS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    className={`reka-vv-pill-opt ${practicePlayerCount === cnt ? 'is-selected' : ''}`}
                    onClick={() => handlePracticeCountChange(cnt)}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
              <div className="reka-vv-chip-group">
                <span className="reka-vv-chip-label">Rol:</span>
                {(['random', 'vampire', 'doctor', 'detective', 'villager'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`reka-vv-pill-opt ${preferredRole === r ? 'is-selected' : ''}`}
                    onClick={() => setPreferredRole(r)}
                  >
                    {r === 'random'
                      ? 'Rastgele'
                      : r === 'vampire'
                        ? '🦇 Vampir'
                        : r === 'doctor'
                          ? '🩺 Doktor'
                          : r === 'detective'
                            ? '🔍 Dedektif'
                            : '🏘️ Köylü'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Circular Avatar Grid */}
          <div className="reka-vv-avatar-strip">
            {players.map((p) => (
              <div key={p.id} className={`reka-vv-seat-card ${p.isReady ? 'is-ready' : ''}`}>
                <div className="reka-vv-seat-avatar-wrap">
                  <RekaAvatar
                    src={p.avatarUrl}
                    displayName={p.displayName}
                    username={p.username}
                    size={42}
                    disableFrame
                    disablePhotoPreview
                  />
                  <span className="reka-vv-seat-num">{p.seatNumber}</span>
                  {p.isHost && (
                    <span className="reka-vv-host-crown" title="Oda Sahibi">
                      <Crown size={10} />
                    </span>
                  )}
                  {p.isReady && (
                    <span className="reka-vv-ready-tick" title="Hazır">
                      <Check size={10} />
                    </span>
                  )}
                </div>
                <span className="reka-vv-seat-name">{p.displayName}</span>
              </div>
            ))}
            {Array.from({ length: Math.max(0, Math.min(4, settings.maxPlayers - players.length)) }).map(
              (_, i) => (
                <button
                  key={`empty-${i}`}
                  type="button"
                  className="reka-vv-seat-card is-empty"
                  onClick={() => setInviteModalOpen(true)}
                >
                  <div className="reka-vv-seat-empty-circle">+</div>
                  <span className="reka-vv-seat-name">Davet Et</span>
                </button>
              )
            )}
          </div>

          <div className="reka-vv-lobby-cta-row">
            {!isHost && (
              <button
                type="button"
                className={me?.isReady ? 'reka-vv-btn-ready-on' : 'reka-vv-btn-primary'}
                disabled={busyAction}
                onClick={() => void handleToggleReady()}
              >
                <Check size={17} />
                <span>{me?.isReady ? 'Hazırım ✓' : 'Hazırım'}</span>
              </button>
            )}

            {isHost && (
              <button
                type="button"
                className="reka-vv-btn-primary"
                disabled={busyAction || players.length < VAMPIRE_MIN_PLAYERS}
                onClick={() => void handleStartGame()}
              >
                <Play size={17} />
                <span>
                  {players.length < VAMPIRE_MIN_PLAYERS
                    ? `En az ${VAMPIRE_MIN_PLAYERS} Oyuncu Gerekli (${players.length}/${VAMPIRE_MIN_PLAYERS})`
                    : 'Oyunu Başlat'}
                </span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* ═══ PHASE 2: ROLE REVEAL 3D CARD OVERLAY ═══ */}
      {showRoleCardOverlay && myRoleInfo && (
        <div
          className="reka-vv-role-overlay"
          onClick={() => {
            setRolePeekOpen(false);
            setRoleDismissedForDay(dayNumber);
          }}
        >
          <div
            className="reka-vv-role-card-3d"
            style={{
              background: `linear-gradient(160deg, ${myRoleInfo.cardPrimary} 0%, ${myRoleInfo.cardSecondary} 100%)`,
              borderColor: myRoleInfo.cardBorder,
              boxShadow: `0 22px 60px rgba(0,0,0,0.65), 0 0 38px ${myRoleInfo.cardGlow}`,
              color: myRoleInfo.textColor,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="reka-vv-role-kicker">ROLÜN</span>
            <div className="reka-vv-role-emblem">{myRoleInfo.badge}</div>
            <h2 className="reka-vv-role-title">{myRoleInfo.title}</h2>
            <p className="reka-vv-role-mission">{myRoleInfo.shortMission}</p>

            {myIsVampire && fellowVampires.length > 0 && (
              <div className="reka-vv-role-secret-box">
                <strong>🦇 Diğer Vampirler:</strong>
                <span>{fellowVampires.map((f) => `#${f.seatNumber} ${f.displayName}`).join(', ')}</span>
              </div>
            )}

            {myRole === 'detective' && myDetectiveReports.length > 0 && (
              <div className="reka-vv-role-secret-box">
                <strong>🔍 Araştırma Dosyan:</strong>
                {myDetectiveReports.map((rep, idx) => (
                  <div key={idx} className="reka-vv-report-line">
                    <span>
                      Gece {rep.nightNumber}: {rep.targetName}
                    </span>
                    <b className={rep.verdict === 'suspicious' ? 'is-sus' : 'is-clean'}>
                      {rep.verdict === 'suspicious' ? 'ŞÜPHELİ' : 'TEMİZ'}
                    </b>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              className="reka-vv-btn-role-ok"
              onClick={() => {
                setRolePeekOpen(false);
                setRoleDismissedForDay(dayNumber);
                if (isPractice && phase === 'role_reveal') {
                  void handleForceAdvancePhase();
                }
              }}
            >
              Anladım
            </button>
          </div>
        </div>
      )}

      {/* ═══ PHASE 3: NIGHT ACTION SHEET ═══ */}
      {phase === 'night' && !sheetCollapsed && (
        <section className="reka-vv-bottom-sheet is-night">
          <div className="reka-vv-sheet-head">
            <div>
              <div className="reka-vv-sheet-title">
                {myIsGhost ? (
                  <>
                    <Ghost size={17} color="#cbd5e1" />
                    <strong>Hayalet Gözlemi</strong>
                  </>
                ) : myRole === 'vampire' ? (
                  <>
                    <Swords size={17} color="#fb7185" />
                    <strong>Sen Vampirsin — Hedef Seç</strong>
                  </>
                ) : myRole === 'doctor' ? (
                  <>
                    <Shield size={17} color="#2dd4bf" />
                    <strong>Doktor — Bir Kişiyi Koru</strong>
                  </>
                ) : myRole === 'detective' ? (
                  <>
                    <Search size={17} color="#fcd34d" />
                    <strong>Dedektif — Bir Oyuncuyu Araştır</strong>
                  </>
                ) : (
                  <>
                    <Moon size={17} color="#93c5fd" />
                    <strong>Gece Nöbeti — Köylü</strong>
                  </>
                )}
              </div>
              <div className="reka-vv-dist-line">
                {myIsGhost
                  ? 'Köy uykuda. Hayalet olarak sokaklarda yürüyebilir ve hayalet sohbetini kullanabilirsin.'
                  : myRole === 'vampire'
                    ? settings.vampireKillRule === 'consensus'
                      ? 'Ortak Karar: Tüm yaşayan vampirler aynı hedefi seçmeli! (Eşitlikte kimse ölmez)'
                      : 'Oy Fazlalığı: En çok vampir oyu alan 1 kişi hedef olur (eşitlikte saldırı iptal!)'
                    : myRole === 'doctor'
                      ? 'Koruduğun kişi vampirlerin hedefiyse sabaha sağ çıkar!'
                      : myRole === 'detective'
                        ? 'Araştırma sonucun sabah yalnızca sana “Şüpheli” veya “Temiz” olarak gösterilir.'
                        : 'Gece özel yeteneğin yok. Sokak lambalarının altında şafağı bekle!'}
              </div>
            </div>
            <button
              type="button"
              className="reka-vv-icon-btn"
              onClick={() => setSheetCollapsed(true)}
              aria-label="Küçült"
            >
              <ChevronDown size={16} />
            </button>
          </div>

          {!myIsGhost && myIsVampire && fellowVampires.length > 0 && (
            <div className="reka-vv-vamp-allies">
              <span>🦇 Vampir Takımı:</span>
              {fellowVampires.map((f) => {
                const fVoteId = vampireVotes[f.id];
                const fTarget = fVoteId ? players.find((p) => p.id === fVoteId) : null;
                return (
                  <span key={f.id} className="reka-vv-ally-chip">
                    #{f.seatNumber} {f.displayName}
                    {fTarget ? ` → ${fTarget.displayName}` : ' (seçiyor...)'}
                  </span>
                );
              })}
            </div>
          )}

          {!myIsGhost && myRole && myRole !== 'villager' && (
            <>
              <div className="reka-vv-target-strip">
                {nightTargets.map((t) => {
                  const isSelfBlocked =
                    myRole === 'doctor' &&
                    t.id === myId &&
                    (!settings.allowDoctorSelfProtect || dayNumber - myLastSelfProtectNight <= 1);
                  const chosen = (selectedNightTarget ?? myNightTarget) === t.id;
                  const vampVotesOnThis = myIsVampire ? vampireVoteCountByTarget[t.id] ?? 0 : 0;

                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={isSelfBlocked}
                      className={`reka-vv-target-card ${chosen ? 'is-chosen' : ''} ${myRole === 'vampire' ? 'tone-vamp' : myRole === 'doctor' ? 'tone-doc' : 'tone-det'}`}
                      onClick={() => setSelectedNightTarget(t.id)}
                    >
                      <div className="reka-vv-seat-avatar-wrap">
                        <RekaAvatar
                          src={t.avatarUrl}
                          displayName={t.displayName}
                          username={t.username}
                          size={46}
                          disableFrame
                          disablePhotoPreview
                        />
                        <span className="reka-vv-seat-num">{t.seatNumber}</span>
                        {vampVotesOnThis > 0 && (
                          <span className="reka-vv-vamp-vote-badge">🦇 {vampVotesOnThis}</span>
                        )}
                      </div>
                      <span className="reka-vv-seat-name">
                        {t.id === myId ? 'Kendin' : t.displayName}
                      </span>
                      {isSelfBlocked && <small className="reka-vv-blocked-tag">Bekleme</small>}
                    </button>
                  );
                })}
              </div>

              <div className="reka-vv-night-cta-row">
                <button
                  type="button"
                  className={
                    myRole === 'vampire'
                      ? 'reka-vv-btn-crimson'
                      : myRole === 'doctor'
                        ? 'reka-vv-btn-teal'
                        : 'reka-vv-btn-gold'
                  }
                  disabled={!selectedNightTarget || busyAction}
                  onClick={() => void handleConfirmNightAction()}
                >
                  {myRole === 'vampire'
                    ? myNightTarget
                      ? '🦇 Saldırı Oyunu Güncelle'
                      : '🦇 Seçimi Onayla'
                    : myRole === 'doctor'
                      ? myNightTarget
                        ? '🩺 Korumayı Güncelle'
                        : '🩺 Koru'
                      : myNightTarget
                        ? '🔍 Araştırmayı Güncelle'
                        : '🔍 Araştır'}
                </button>
                {isPractice && (
                  <button
                    type="button"
                    className="reka-vv-btn-ghost"
                    onClick={() => void handleForceAdvancePhase()}
                  >
                    Şafağa Geç →
                  </button>
                )}
              </div>
            </>
          )}

          {(!myIsGhost && myRole === 'villager') || myIsGhost ? (
            <div className="reka-vv-night-cta-row">
              <button
                type="button"
                className="reka-vv-btn-ghost"
                onClick={() => setSheetCollapsed(true)}
              >
                3D Köyde Gez
              </button>
              {isPractice && (
                <button
                  type="button"
                  className="reka-vv-btn-primary"
                  onClick={() => void handleForceAdvancePhase()}
                >
                  Şafağa Geç →
                </button>
              )}
            </div>
          ) : null}
        </section>
      )}

      {/* ═══ PHASE 4: DAWN CINEMATIC BANNER ═══ */}
      {phase === 'dawn' && lastDawn && (
        <section className="reka-vv-cinematic-overlay">
          <div className="reka-vv-cinematic-card is-dawn">
            <div className="reka-vv-cine-badge">
              {lastDawn.victimId ? (
                <Skull size={26} color="#fb7185" />
              ) : lastDawn.savedByDoctor ? (
                <Shield size={26} color="#2dd4bf" />
              ) : (
                <Sun size={26} color="#fcd34d" />
              )}
            </div>
            <h2>{lastDawn.headline}</h2>
            <p>{lastDawn.subline}</p>

            {lastDawn.victimId && (
              <div className="reka-vv-victim-showcase">
                {(() => {
                  const v = players.find((p) => p.id === lastDawn.victimId);
                  return (
                    <>
                      <RekaAvatar
                        src={v?.avatarUrl}
                        displayName={lastDawn.victimName || 'Oyuncu'}
                        username={v?.username}
                        size={56}
                        disableFrame
                        disablePhotoPreview
                      />
                      <div>
                        <strong>{lastDawn.victimName}</strong>
                        <span>
                          {lastDawn.victimRole
                            ? `Rolü: ${VAMPIRE_ROLE_INFO[lastDawn.victimRole].badge} ${VAMPIRE_ROLE_INFO[lastDawn.victimRole].title}`
                            : 'Rolü gizli tutuldu'}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            {myRole === 'detective' &&
              latestDetectiveReport &&
              latestDetectiveReport.nightNumber === dayNumber && (
                <div className="reka-vv-detective-morning-box">
                  <Eye size={16} color="#fcd34d" />
                  <span>
                    Gizli Dedektif Raporun: <strong>{latestDetectiveReport.targetName}</strong> →{' '}
                    <b
                      className={
                        latestDetectiveReport.verdict === 'suspicious' ? 'is-sus' : 'is-clean'
                      }
                    >
                      {latestDetectiveReport.verdict === 'suspicious' ? 'ŞÜPHELİ' : 'TEMİZ'}
                    </b>
                  </span>
                </div>
              )}

            {(isPractice || isHost) && (
              <button
                type="button"
                className="reka-vv-btn-primary"
                style={{ marginTop: 12 }}
                onClick={() => void handleForceAdvancePhase()}
              >
                Tartışmaya Geç →
              </button>
            )}
          </div>
        </section>
      )}

      {/* ═══ PHASE 5: DISCUSSION CAMPFIRE SHEET ═══ */}
      {phase === 'discussion' && !sheetCollapsed && (
        <section className="reka-vv-bottom-sheet is-discussion">
          <div className="reka-vv-sheet-head">
            <div className="reka-vv-chat-tabs">
              <button
                type="button"
                className={`reka-vv-chat-tab ${chatChannel === 'all' ? 'is-active' : ''}`}
                onClick={() => setChatChannel('all')}
              >
                🔥 Meydan
              </button>
              {myIsVampire && !myIsGhost && (
                <button
                  type="button"
                  className={`reka-vv-chat-tab is-vamp ${chatChannel === 'vampire' ? 'is-active' : ''}`}
                  onClick={() => setChatChannel('vampire')}
                >
                  🦇 Vampir
                </button>
              )}
              {myIsGhost && (
                <button
                  type="button"
                  className={`reka-vv-chat-tab is-ghost ${chatChannel === 'ghost' ? 'is-active' : ''}`}
                  onClick={() => setChatChannel('ghost')}
                >
                  👻 Hayalet
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              {(isPractice || isHost) && (
                <button
                  type="button"
                  className="reka-vv-mini-btn is-vote-btn"
                  onClick={() => void handleForceAdvancePhase()}
                >
                  <Vote size={13} />
                  <span>Oylamaya Geç</span>
                </button>
              )}
              <button
                type="button"
                className="reka-vv-icon-btn"
                onClick={() => setSheetCollapsed(true)}
                aria-label="Küçült"
              >
                <ChevronDown size={15} />
              </button>
            </div>
          </div>

          {/* Speaking & Living Status Strip */}
          <div className="reka-vv-speak-strip">
            {players.map((p) => (
              <div
                key={p.id}
                className={`reka-vv-mini-avatar ${!p.alive ? 'is-dead' : ''} ${p.isSpeaking ? 'is-speaking' : ''}`}
              >
                <RekaAvatar
                  src={p.avatarUrl}
                  displayName={p.displayName}
                  username={p.username}
                  size={30}
                  disableFrame
                  disablePhotoPreview
                />
                <span>{p.seatNumber}</span>
              </div>
            ))}
          </div>

          {/* Live Social Discussion Chat */}
          <div className="reka-vv-chat-list is-compact" ref={chatScrollRef}>
            {filteredChannelMessages.length === 0 ? (
              <div className="reka-vv-chat-empty">
                Şüphelendiğin oyuncuları paylaş veya sesli sohbetle tartış!
              </div>
            ) : (
              filteredChannelMessages.map((m) => (
                <div key={m.id} className={`reka-vv-chat-line ch-${m.channel}`}>
                  <strong>
                    {m.senderSeat > 0 ? `#${m.senderSeat} ` : ''}
                    {m.senderName}:
                  </strong>{' '}
                  <span>{m.body}</span>
                </div>
              ))
            )}
          </div>

          <form
            className="reka-vv-chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendChat();
            }}
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={
                myIsGhost
                  ? 'Hayalet sohbetine yaz...'
                  : chatChannel === 'vampire'
                    ? 'Vampir takımına gizlice yaz...'
                    : 'Tartışmaya katıl...'
              }
              maxLength={240}
            />
            <button type="submit" aria-label="Gönder">
              <Send size={15} />
            </button>
          </form>
        </section>
      )}

      {/* ═══ PHASE 6: VOTING SHEET ═══ */}
      {phase === 'voting' && !sheetCollapsed && (
        <section className="reka-vv-bottom-sheet is-voting">
          <div className="reka-vv-sheet-head">
            <div>
              <div className="reka-vv-sheet-title">
                <Vote size={17} color="#c4b5fd" />
                <strong>
                  {runoffCandidates.length > 0
                    ? '2. Tur Eşitlik Oylaması'
                    : 'Oylama Zamanı — Kimi Eleyelim?'}
                </strong>
              </div>
              <div className="reka-vv-dist-line">
                Kullanılan Oy: {totalDayVotesCast}/{livingPlayers.length} ·{' '}
                {myIsGhost
                  ? 'Hayaletler oy kullanamaz.'
                  : 'En çok oyu alan oyuncu ışık portalıyla elenir.'}
              </div>
            </div>
            <button
              type="button"
              className="reka-vv-icon-btn"
              onClick={() => setSheetCollapsed(true)}
              aria-label="Küçült"
            >
              <ChevronDown size={15} />
            </button>
          </div>

          <div className="reka-vv-vote-grid">
            {votingCandidates.map((p) => {
              const votes = dayVoteCountByTarget[p.id] ?? 0;
              const isSelected = (selectedVoteTarget ?? myDayVote) === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={myIsGhost}
                  className={`reka-vv-vote-card ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => setSelectedVoteTarget(p.id)}
                >
                  <div className="reka-vv-seat-avatar-wrap">
                    <RekaAvatar
                      src={p.avatarUrl}
                      displayName={p.displayName}
                      username={p.username}
                      size={40}
                      disableFrame
                      disablePhotoPreview
                    />
                    <span className="reka-vv-seat-num">{p.seatNumber}</span>
                  </div>
                  <div className="reka-vv-vote-meta">
                    <strong>{p.displayName}</strong>
                    <span>{votes > 0 ? `${votes} Oy` : '0 Oy'}</span>
                  </div>
                  {p.isAfk && <span className="reka-vv-afk-pill">AFK</span>}
                </button>
              );
            })}
          </div>

          {!myIsGhost && (
            <div className="reka-vv-vote-cta-row">
              <button
                type="button"
                className={`reka-vv-btn-ghost ${myDayVote === 'skip' ? 'is-skip-selected' : ''}`}
                disabled={busyAction}
                onClick={() => void handleConfirmDayVote('skip')}
              >
                Oylamayı Geç ({dayVoteCountByTarget['skip'] ?? 0})
              </button>
              <button
                type="button"
                className="reka-vv-btn-primary"
                disabled={busyAction || !selectedVoteTarget || selectedVoteTarget === 'skip'}
                onClick={() => {
                  if (selectedVoteTarget) void handleConfirmDayVote(selectedVoteTarget);
                }}
              >
                <Check size={16} />
                <span>Oyunu Onayla ({totalDayVotesCast}/{livingPlayers.length})</span>
              </button>
            </div>
          )}

          {isPractice && (
            <button
              type="button"
              className="reka-vv-btn-subtle-full"
              onClick={() => void handleForceAdvancePhase()}
            >
              Oylamayı Sonuçlandır →
            </button>
          )}
        </section>
      )}

      {/* ═══ PHASE 7: NON-VIOLENT PORTAL ELIMINATION BANNER ═══ */}
      {phase === 'elimination' && lastElimination && (
        <section className="reka-vv-bottom-sheet is-portal">
          <div className="reka-vv-portal-row">
            <div className="reka-vv-portal-icon">
              <Sparkles size={24} color="#c4b5fd" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ display: 'block', color: '#f8fafc', fontSize: 15 }}>
                {lastElimination.eliminatedName
                  ? `${lastElimination.eliminatedName} · Işık Portalıyla Uğurlandı`
                  : lastElimination.wasTie
                    ? 'Eşitlik — Kimse Elenmedi'
                    : 'Oylama Geçildi'}
              </strong>
              <span style={{ fontSize: 12.5, color: '#cbd5e1' }}>
                {lastElimination.eliminatedRole
                  ? `Gerçek Rolü: ${VAMPIRE_ROLE_INFO[lastElimination.eliminatedRole].badge} ${VAMPIRE_ROLE_INFO[lastElimination.eliminatedRole].title} (${lastElimination.voteCount} oy)`
                  : lastElimination.headline}
              </span>
            </div>
            <div className="reka-vv-portal-next">
              <span>Geceye Geçiliyor ({remainingSec})</span>
              {isPractice && (
                <button
                  type="button"
                  className="reka-vv-mini-btn"
                  onClick={() => void handleForceAdvancePhase()}
                >
                  Hemen →
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ═══ PHASE 8: MATCH END FULL RESULT OVERLAY ═══ */}
      {phase === 'finished' && (
        <div className="reka-vv-end-overlay">
          <div className={`reka-vv-end-card side-${winnerSide || 'villagers'}`}>
            <div className="reka-vv-end-hero">
              <Trophy size={34} color={winnerSide === 'vampires' ? '#fb7185' : '#fcd34d'} />
              <h1>
                {winnerSide === 'vampires' ? 'VAMPİRLER KAZANDI' : 'KÖYLÜLER KAZANDI'}
              </h1>
              <p>{winReason || 'Köy meydanında büyük mücadele sona erdi!'}</p>
            </div>

            <div className="reka-vv-end-list">
              {players.map((p) => {
                const rInfo = p.role ? VAMPIRE_ROLE_INFO[p.role] : VAMPIRE_ROLE_INFO.villager;
                const won =
                  (winnerSide === 'vampires' && p.role === 'vampire') ||
                  (winnerSide === 'villagers' && p.role !== 'vampire');
                return (
                  <div key={p.id} className={`reka-vv-end-player ${won ? 'is-winner' : ''}`}>
                    <div className="reka-vv-end-p-main">
                      <RekaAvatar
                        src={p.avatarUrl}
                        displayName={p.displayName}
                        username={p.username}
                        size={38}
                        disableFrame
                        disablePhotoPreview
                      />
                      <div className="reka-vv-end-p-info">
                        <div className="reka-vv-end-p-name">
                          <strong>
                            #{p.seatNumber} {p.displayName}
                          </strong>
                          <span
                            className="reka-vv-end-role-tag"
                            style={{
                              borderColor: rInfo.cardBorder,
                              background: rInfo.cardPrimary,
                            }}
                          >
                            {rInfo.badge} {rInfo.title}
                          </span>
                          {!p.alive && <span className="reka-vv-dead-tag">👻</span>}
                        </div>
                        <div className="reka-vv-end-stats">
                          <span>✓ Doğru Oy: {p.stats.correctVotes}</span>
                          <span>✗ Yanlış: {p.stats.wrongVotes}</span>
                          <span>⏱ {formatDuration(p.stats.survivedSeconds)}</span>
                          {p.stats.successfulSaves > 0 && (
                            <span>🩺 Koruma: {p.stats.successfulSaves}</span>
                          )}
                          {p.stats.successfulInvestigations > 0 && (
                            <span>🔍 İpucu: {p.stats.successfulInvestigations}</span>
                          )}
                          {p.stats.vampireEliminations > 0 && (
                            <span>🦇 Eleme: {p.stats.vampireEliminations}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {!p.isBot && p.id !== myId && (
                      <div className="reka-vv-end-social">
                        <button
                          type="button"
                          className="reka-vv-mini-btn"
                          onClick={() => navigate(`/u/${p.username}`)}
                        >
                          Profil
                        </button>
                        <button
                          type="button"
                          className="reka-vv-mini-btn is-accent"
                          disabled={Boolean(addedFriendIds[p.id])}
                          onClick={() => void handleAddFriendFromEnd(p)}
                        >
                          <UserPlus size={12} />
                          <span>{addedFriendIds[p.id] || 'Arkadaş Ekle'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="reka-vv-end-actions">
              <button
                type="button"
                className="reka-vv-btn-primary"
                onClick={() => void handlePlayAgain()}
              >
                <RefreshCw size={16} />
                <span>Tekrar Oyna</span>
              </button>
              <button
                type="button"
                className="reka-vv-btn-ghost"
                onClick={() => navigate('/games')}
              >
                Lobiye Dön
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ PLAYERS ROSTER MODAL ═══ */}
      {playersModalOpen && (
        <div
          className="reka-vv-modal-backdrop"
          onClick={() => setPlayersModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="reka-vv-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-vv-modal-head">
              <h3>Oyuncular ({livingPlayers.length}/{players.length} Yaşayan)</h3>
              <button
                type="button"
                className="reka-vv-icon-btn"
                onClick={() => setPlayersModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="reka-vv-roster-modal-list">
              {players.map((p) => (
                <div key={p.id} className="reka-vv-roster-row">
                  <RekaAvatar
                    src={p.avatarUrl}
                    displayName={p.displayName}
                    username={p.username}
                    size={36}
                    disableFrame
                    disablePhotoPreview
                  />
                  <div style={{ flex: 1 }}>
                    <strong style={{ color: '#f8fafc', fontSize: 13.5 }}>
                      #{p.seatNumber} {p.displayName} {p.isHost ? '👑' : ''}
                    </strong>
                    <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                      {p.alive ? 'Yaşıyor' : '👻 Hayalet'}
                      {p.isAfk ? ' · AFK' : ''}
                      {phase === 'lobby' ? (p.isReady ? ' · Hazır ✓' : ' · Bekliyor') : ''}
                    </div>
                  </div>
                  {!p.isBot && p.id !== myId && (
                    <button
                      type="button"
                      className="reka-vv-mini-btn"
                      onClick={() => navigate(`/u/${p.username}`)}
                    >
                      Profil
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ═══ HOST ROOM SETTINGS MODAL ═══ */}
      {settingsOpen && (
        <div
          className="reka-vv-modal-backdrop"
          onClick={() => setSettingsOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="reka-vv-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-vv-modal-head">
              <h3>Oda Ayarları</h3>
              <button
                type="button"
                className="reka-vv-icon-btn"
                onClick={() => setSettingsOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="reka-vv-settings-form">
              <label className="reka-vv-setting-row">
                <span>Maksimum Oyuncu ({settingsDraft.maxPlayers})</span>
                <input
                  type="range"
                  min={VAMPIRE_MIN_PLAYERS}
                  max={VAMPIRE_MAX_PLAYERS}
                  value={settingsDraft.maxPlayers}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, maxPlayers: Number(e.target.value) }))
                  }
                />
              </label>

              <label className="reka-vv-setting-row">
                <span>Özel / Davetli Oda</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.isPrivate}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, isPrivate: e.target.checked }))
                  }
                />
              </label>

              <label className="reka-vv-setting-row">
                <span>Vampir Gece Saldırı Kuralı</span>
                <select
                  value={settingsDraft.vampireKillRule}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      vampireKillRule: e.target.value as 'majority' | 'consensus',
                    }))
                  }
                >
                  <option value="majority">Oy Fazlalığı</option>
                  <option value="consensus">Ortak Karar (Oy Birliği)</option>
                </select>
              </label>

              <label className="reka-vv-setting-row">
                <span>Rol Dağılımı</span>
                <select
                  value={settingsDraft.roleMode}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      roleMode: e.target.value as 'auto' | 'custom',
                    }))
                  }
                >
                  <option value="auto">Otomatik Dengeli</option>
                  <option value="custom">Özel Sayılar</option>
                </select>
              </label>

              {settingsDraft.roleMode === 'custom' && (
                <div className="reka-vv-custom-roles-grid">
                  <label>
                    <span>Vampir</span>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={settingsDraft.customRoles?.vampires ?? 2}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          customRoles: { ...s.customRoles, vampires: Number(e.target.value) },
                        }))
                      }
                    />
                  </label>
                  <label>
                    <span>Doktor</span>
                    <input
                      type="number"
                      min={0}
                      max={2}
                      value={settingsDraft.customRoles?.doctors ?? 1}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          customRoles: { ...s.customRoles, doctors: Number(e.target.value) },
                        }))
                      }
                    />
                  </label>
                  <label>
                    <span>Dedektif</span>
                    <input
                      type="number"
                      min={0}
                      max={2}
                      value={settingsDraft.customRoles?.detectives ?? 1}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          customRoles: { ...s.customRoles, detectives: Number(e.target.value) },
                        }))
                      }
                    />
                  </label>
                </div>
              )}

              <label className="reka-vv-setting-row">
                <span>Gece Süresi</span>
                <select
                  value={settingsDraft.nightSeconds}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, nightSeconds: Number(e.target.value) }))
                  }
                >
                  <option value={20}>20 saniye</option>
                  <option value={30}>30 saniye</option>
                  <option value={45}>45 saniye</option>
                </select>
              </label>

              <label className="reka-vv-setting-row">
                <span>Tartışma Süresi</span>
                <select
                  value={settingsDraft.discussionSeconds}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, discussionSeconds: Number(e.target.value) }))
                  }
                >
                  <option value={60}>01:00</option>
                  <option value={90}>01:30</option>
                  <option value={120}>02:00</option>
                </select>
              </label>

              <label className="reka-vv-setting-row">
                <span>Oylama Süresi</span>
                <select
                  value={settingsDraft.votingSeconds}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, votingSeconds: Number(e.target.value) }))
                  }
                >
                  <option value={20}>20 saniye</option>
                  <option value={30}>30 saniye</option>
                  <option value={45}>45 saniye</option>
                </select>
              </label>

              <label className="reka-vv-setting-row">
                <span>Oylama Eşitlik Kuralı</span>
                <select
                  value={settingsDraft.tieRule}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      tieRule: e.target.value as 'no_elimination' | 'runoff',
                    }))
                  }
                >
                  <option value="no_elimination">Kimse Elenmesin</option>
                  <option value="runoff">2. Tur Oylama</option>
                </select>
              </label>

              <label className="reka-vv-setting-row">
                <span>Elenenin Rolünü Açıkla</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.revealRoleOnDeath}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, revealRoleOnDeath: e.target.checked }))
                  }
                />
              </label>

              <label className="reka-vv-setting-row">
                <span>Doktor Kendini Koruyabilsin</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.allowDoctorSelfProtect}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, allowDoctorSelfProtect: e.target.checked }))
                  }
                />
              </label>

              <label className="reka-vv-setting-row">
                <span>Geceleri Mikrofonlar Kapansın</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.nightVoiceMuted}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, nightVoiceMuted: e.target.checked }))
                  }
                />
              </label>

              <label className="reka-vv-setting-row">
                <span>Yakınlık Ses Sistemi (3D)</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.proximityVoice}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, proximityVoice: e.target.checked }))
                  }
                />
              </label>

              <button
                type="button"
                className="reka-vv-btn-primary"
                disabled={busyAction}
                onClick={() => void handleSaveSettings()}
              >
                Ayarları Kaydet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ REKA FRIEND INVITE MODAL ═══ */}
      {inviteModalOpen && (
        <div
          className="reka-vv-modal-backdrop"
          onClick={() => setInviteModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="reka-vv-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-vv-modal-head">
              <h3>Arkadaşlarını Vampir Köylüye Davet Et</h3>
              <button
                type="button"
                className="reka-vv-icon-btn"
                onClick={() => setInviteModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <input
              type="text"
              className="reka-vv-search-input"
              placeholder="Reka kullanıcı adı ara..."
              value={inviteQuery}
              onChange={(e) => setInviteQuery(e.target.value)}
            />

            <div className="reka-vv-roster-modal-list">
              {inviteLoading ? (
                <div style={{ textAlign: 'center', padding: 18, color: '#94a3b8' }}>
                  Aranıyor...
                </div>
              ) : inviteResults.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 18, color: '#94a3b8', fontSize: 13 }}>
                  Davet etmek için arkadaşının adını yaz.
                </div>
              ) : (
                inviteResults.map((p) => (
                  <div key={p.id} className="reka-vv-roster-row">
                    <RekaAvatar
                      src={resolveAvatarUrl(p)}
                      displayName={p.display_name}
                      username={p.username}
                      size={36}
                      disableFrame
                      disablePhotoPreview
                    />
                    <div style={{ flex: 1 }}>
                      <strong style={{ color: '#f8fafc', fontSize: 13.5 }}>
                        {p.display_name || p.username}
                      </strong>
                      <div style={{ fontSize: 11.5, color: '#94a3b8' }}>@{p.username}</div>
                    </div>
                    <button
                      type="button"
                      className="reka-vv-mini-btn is-accent"
                      disabled={Boolean(invitedUserIds[p.id])}
                      onClick={() => void handleInviteFriend(p)}
                    >
                      {invitedUserIds[p.id] ? 'Gönderildi ✓' : 'Davet Et'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══ RULES MODAL ═══ */}
      <VampireRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
