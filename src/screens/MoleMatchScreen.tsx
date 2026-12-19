import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Crown,
  Eye,
  EyeOff,
  HelpCircle,
  LogOut,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { MoleRulesModal } from '../games/mole/MoleRulesModal';
import {
  beginPracticeClueRound,
  castPracticeVoteAndFinalize,
  clueContainsSecretWord,
  createPracticeMoleMatch,
  generateBotClue,
  getCategoryMeta,
  isDuplicateClue,
  resolvePracticeFinalGuess,
  startPracticeVoting,
  submitPracticeClue,
  type PracticeMoleMatch,
} from '../games/mole/moleEngine';
import { moleSoundEngine } from '../games/mole/moleSoundEngine';
import {
  MOLE_CLUE_SECONDS,
  MOLE_DISCUSSION_SECONDS,
  MOLE_EMOTES,
  MOLE_MAX_ROUNDS,
  MOLE_VOTING_SECONDS,
  type MoleChatMessage,
  type MoleEmoteEvent,
  type MoleGameMode,
  type MoleMyRoleRecord,
  type MoleRoomPlayerRecord,
  type MoleRoomRecord,
  type MoleRoomSettings,
} from '../games/mole/types';
import { MOLE_CATEGORIES } from '../games/mole/wordbank/manifest';
import {
  VampireProximityVoiceEngine,
  type VampireVoiceSignalPayload,
} from '../games/vampire/vampireVoiceEngine';
import {
  advanceMolePhase,
  castMoleVote,
  fetchMoleRoomSnapshot,
  heartbeatMoleRoom,
  invitePlayerToMoleRoom,
  joinMoleRoom,
  leaveMoleRoom,
  restartMoleMatch,
  sendMoleChat,
  setMoleReady,
  startMoleGame,
  submitMoleClue,
  submitMoleFinalGuess,
  subscribeToMoleRoom,
  updateMoleRoomSettings,
  type MoleRoomSubscriptionHandle,
} from '../services/moleService';
import { searchProfiles } from '../services/socialService';

type SearchableProfile = Awaited<ReturnType<typeof searchProfiles>>[number];
import { resolveAvatarUrl } from '../utils/socialUtils';

const DEFAULT_PRACTICE_SETTINGS: MoleRoomSettings = {
  maxPlayers: 5,
  moleCount: 1,
  gameMode: 'classic',
  visibility: 'private',
  categoryIds: ['genel', 'hayvanlar', 'yemekler', 'meslekler', 'teknoloji'],
  clueSeconds: 35,
  discussionSeconds: 60,
  votingSeconds: 35,
  maxRounds: 3,
};

function getPhaseLabel(phase: MoleRoomRecord['phase']): string {
  switch (phase) {
    case 'lobby':
      return 'Bekleme Salonu';
    case 'role_reveal':
      return 'Aşama 1 · Gizli Rol Dağıtımı';
    case 'clue':
      return 'Aşama 2 · Sırayla İpucu Verme';
    case 'discussion':
      return 'Aşama 3 · Tartışma';
    case 'voting':
      return 'Aşama 4 · Gizli Oylama';
    case 'runoff_voting':
      return 'Aşama 4 · İkinci Oylama (Eşitlik)';
    case 'mole_final_guess':
      return 'Köstebeğin Son Tahmin Hakkı!';
    case 'finished':
      return 'Aşama 5 · Oyun Sonu';
    default:
      return 'Köstebek Kim?';
  }
}

export function MoleMatchScreen({ mode: explicitMode }: { mode?: 'online' | 'practice' | 'join' } = {}) {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const location = useLocation();
  const mode: 'online' | 'practice' | 'join' =
    explicitMode ||
    (location.pathname.endsWith('/practice')
      ? 'practice'
      : roomCode
        ? 'join'
        : 'online');
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const myUserId = user?.id || 'local-human';
  const myDisplayName = profile?.display_name || profile?.username || 'Oyuncu';
  const myUsername = profile?.username || 'oyuncu';
  const myAvatarUrl = resolveAvatarUrl(profile);

  // Canlı oda durumu
  const [onlineRoom, setOnlineRoom] = useState<MoleRoomRecord | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<MoleRoomPlayerRecord[]>([]);
  const [onlineMyRole, setOnlineMyRole] = useState<MoleMyRoleRecord | null>(null);
  const [onlineMyVote, setOnlineMyVote] = useState<string | null>(null);
  const [onlineMessages, setOnlineMessages] = useState<MoleChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Pratik modu durumu
  const practiceSettingsFromState =
    (location.state as { settings?: MoleRoomSettings } | null)?.settings || DEFAULT_PRACTICE_SETTINGS;
  const [practiceMatch, setPracticeMatch] = useState<PracticeMoleMatch | null>(null);

  // UI durumları
  const [cardRevealed, setCardRevealed] = useState(false);
  const [peekWordOpen, setPeekWordOpen] = useState(false);
  const [clueInput, setClueInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [selectedVoteTarget, setSelectedVoteTarget] = useState<string | null>(null);
  const [finalGuessInput, setFinalGuessInput] = useState('');
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [muted, setMuted] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [floatingEmotes, setFloatingEmotes] = useState<MoleEmoteEvent[]>([]);

  // Lobi davet & ayar düzenleme modalları
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<SearchableProfile[]>([]);
  const [invitedIds, setInvitedIds] = useState<string[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Sesli sohbet (WebRTC)
  const voiceRef = useRef<VampireProximityVoiceEngine | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const subRef = useRef<MoleRoomSubscriptionHandle | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastPhaseRef = useRef<string>('');
  const advanceTriggeredRef = useRef<string>('');

  const isPractice = mode === 'practice';

  // Birleşik aktif durum (hem online hem pratik aynı UI'ı sürer)
  const room: MoleRoomRecord | null = isPractice ? practiceMatch?.room || null : onlineRoom;
  const players: MoleRoomPlayerRecord[] = isPractice
    ? practiceMatch?.players || []
    : onlinePlayers;
  const myRole: MoleMyRoleRecord | null = isPractice
    ? practiceMatch?.roles[myUserId] || null
    : onlineMyRole;
  const myVoteTargetId: string | null = isPractice
    ? practiceMatch?.votes[myUserId] || null
    : onlineMyVote;
  const messages: MoleChatMessage[] = isPractice ? practiceMatch?.messages || [] : onlineMessages;

  const joinedPlayers = useMemo(
    () => players.filter((p) => p.status === 'joined'),
    [players]
  );

  const mePlayer = useMemo(
    () => joinedPlayers.find((p) => p.user_id === myUserId) || null,
    [joinedPlayers, myUserId]
  );

  const isHost = Boolean(room && room.host_id === myUserId);
  const activeCat = getCategoryMeta(room?.active_category_id);

  const pushFloatingEmote = useCallback((ev: MoleEmoteEvent) => {
    setFloatingEmotes((prev) => [...prev.slice(-4), ev]);
    window.setTimeout(() => {
      setFloatingEmotes((prev) => prev.filter((item) => item.ts !== ev.ts));
    }, 3200);
  }, []);

  // 1) /games/mole/join/:roomCode yönlendirmesi
  useEffect(() => {
    if (mode !== 'join' || !roomCode) return;
    let active = true;
    setLoading(true);
    joinMoleRoom({ roomCode })
      .then((joined) => {
        if (active) navigate(`/games/mole/${joined.id}`, { replace: true });
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : 'Odaya katılınamadı.');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [mode, roomCode, navigate]);

  // 2) Pratik modu başlatma
  useEffect(() => {
    if (!isPractice) return;
    let active = true;
    setLoading(true);
    createPracticeMoleMatch(
      {
        id: myUserId,
        username: myUsername,
        display_name: myDisplayName,
        avatar_url: myAvatarUrl,
      },
      practiceSettingsFromState
    )
      .then((m) => {
        if (active) {
          setPracticeMatch(m);
          setCardRevealed(true);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : 'Pratik maçı başlatılamadı.');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [isPractice, myUserId, myUsername, myDisplayName, myAvatarUrl, practiceSettingsFromState]);

  // 3) Online oda yükleme & Realtime abonelik
  const reloadOnline = useCallback(async () => {
    if (!roomId || !user?.id) return;
    try {
      const snap = await fetchMoleRoomSnapshot(roomId, user.id);
      if (!snap) {
        setError('Oda bulunamadı veya kapatılmış.');
        setLoading(false);
        return;
      }
      setOnlineRoom(snap.room);
      setOnlinePlayers(snap.players);
      setOnlineMyRole(snap.myRole);
      setOnlineMyVote(snap.myVoteTargetId);
      setOnlineMessages(snap.messages);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Oda bilgileri alınamadı.');
    } finally {
      setLoading(false);
    }
  }, [roomId, user?.id]);

  useEffect(() => {
    if (mode !== 'online' || !roomId || !user?.id) return;
    setLoading(true);

    // Odaya katılımı / yeniden bağlanmayı garanti et
    void joinMoleRoom({ roomId })
      .catch(() => {})
      .finally(() => {
        void reloadOnline();
      });

    const handle = subscribeToMoleRoom(roomId, user.id, {
      onRoomOrPlayersChange: () => void reloadOnline(),
      onRoleChange: () => void reloadOnline(),
      onNewMessage: (msg) => {
        setOnlineMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      },
      onEmote: (ev) => pushFloatingEmote(ev),
      onVoiceSignal: (payload) => {
        if (voiceRef.current) {
          void voiceRef.current.handleIncomingSignal(payload as unknown as VampireVoiceSignalPayload);
        }
      },
    });
    subRef.current = handle;

    const hb = window.setInterval(() => {
      void heartbeatMoleRoom(roomId);
    }, 15000);

    return () => {
      window.clearInterval(hb);
      handle.unsubscribe();
      subRef.current = null;
    };
  }, [mode, roomId, user?.id, reloadOnline, pushFloatingEmote]);

  // WebRTC sesli sohbet yaşam döngüsü
  useEffect(() => {
    if (isPractice || !user?.id) return;
    const engine = new VampireProximityVoiceEngine();
    engine.configure({
      localId: user.id,
      onSignalOut: (sig) => {
        subRef.current?.sendVoiceSignal(sig as unknown as Record<string, unknown>);
      },
      onSpeakingChange: (speaking) => setIsSpeaking(speaking),
    });
    voiceRef.current = engine;

    return () => {
      engine.dispose();
      voiceRef.current = null;
      setMicOn(false);
      setIsSpeaking(false);
    };
  }, [isPractice, user?.id]);

  // Mikrofon açıkken diğer oyunculara WebRTC bağlantısı kur
  useEffect(() => {
    if (isPractice || !micOn || !voiceRef.current) return;
    for (const p of joinedPlayers) {
      if (p.user_id !== myUserId) {
        const initiator = myUserId < p.user_id;
        void voiceRef.current.connectToPeer(p.user_id, initiator);
      }
    }
  }, [isPractice, micOn, joinedPlayers, myUserId]);

  // Aşama geçiş sesleri ve sıfırlamalar
  useEffect(() => {
    if (!room) return;
    const key = `${room.phase}-${room.current_round}-${room.current_speaker_id || ''}`;
    if (lastPhaseRef.current === key) return;
    lastPhaseRef.current = key;

    if (room.phase === 'role_reveal') {
      setCardRevealed(false);
      if (myRole) moleSoundEngine.playRoleReveal(myRole.is_mole);
    } else if (room.phase === 'clue' && room.current_speaker_id === myUserId) {
      moleSoundEngine.playYourTurn();
    } else if (room.phase === 'voting' || room.phase === 'runoff_voting') {
      setSelectedVoteTarget(null);
    } else if (room.phase === 'mole_final_guess') {
      moleSoundEngine.playMoleCaught();
      setFinalGuessInput('');
    } else if (room.phase === 'finished') {
      const iAmMole = room.revealed_mole_ids.includes(myUserId);
      const didWin =
        (room.winner_team === 'mole' && iAmMole) ||
        (room.winner_team === 'civilians' && !iAmMole);
      moleSoundEngine.playVictory(didWin);
    }
  }, [room, myRole, myUserId]);

  // Sohbeti otomatik aşağı kaydır
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Pratik modu bot otomasyonu (İpucu verme + Yakalanan bot köstebeğin son tahmini)
  useEffect(() => {
    if (!isPractice || !practiceMatch) return;
    const { room: pr } = practiceMatch;

    if (pr.phase === 'clue' && pr.current_speaker_id && pr.current_speaker_id !== myUserId) {
      const botId = pr.current_speaker_id;
      const t = window.setTimeout(() => {
        setPracticeMatch((cur) => {
          if (!cur || cur.room.phase !== 'clue' || cur.room.current_speaker_id !== botId) {
            return cur;
          }
          const botClue = generateBotClue(cur, botId);
          moleSoundEngine.playClueSubmit();
          return submitPracticeClue(cur, botId, botClue);
        });
      }, 1300);
      return () => window.clearTimeout(t);
    }

    if (pr.phase === 'mole_final_guess' && pr.caught_mole_id && pr.caught_mole_id !== myUserId) {
      const t = window.setTimeout(() => {
        setPracticeMatch((cur) => {
          if (!cur || cur.room.phase !== 'mole_final_guess') return cur;
          // Bot köstebek %25 ihtimalle kelimeyi bilir, %75 yanlış tahmin yapar
          const guess = Math.random() < 0.25 ? cur.secretWord : cur.closeWord;
          return resolvePracticeFinalGuess(cur, guess);
        });
      }, 2400);
      return () => window.clearTimeout(t);
    }
  }, [isPractice, practiceMatch, myUserId]);

  // Canlı geri sayım & otomatik aşama geçişi
  useEffect(() => {
    if (!room || !room.phase_ends_at || room.phase === 'lobby' || room.phase === 'finished') {
      setSecondsLeft(0);
      return;
    }

    const updateTick = () => {
      const diff = Math.max(0, Math.ceil((new Date(room.phase_ends_at!).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);

      if (diff <= 5 && diff > 0) {
        moleSoundEngine.playTick();
      }

      if (diff === 0) {
        const triggerKey = `${room.id}-${room.phase}-${room.current_round}-${room.speaker_index}-${room.phase_ends_at}`;
        if (advanceTriggeredRef.current === triggerKey) return;
        advanceTriggeredRef.current = triggerKey;

        if (isPractice) {
          setPracticeMatch((cur) => {
            if (!cur) return cur;
            if (cur.room.phase === 'role_reveal') return beginPracticeClueRound(cur, 1);
            if (cur.room.phase === 'clue' && cur.room.current_speaker_id === myUserId) {
              return submitPracticeClue(cur, myUserId, '(Süre doldu - pas)');
            }
            if (cur.room.phase === 'discussion') return startPracticeVoting(cur);
            if (cur.room.phase === 'voting' || cur.room.phase === 'runoff_voting') {
              return castPracticeVoteAndFinalize(cur, selectedVoteTarget);
            }
            if (cur.room.phase === 'mole_final_guess') {
              return resolvePracticeFinalGuess(cur, '');
            }
            return cur;
          });
        } else if (roomId) {
          void advanceMolePhase(roomId, false).then(() => reloadOnline()).catch(() => {});
        }
      }
    };

    updateTick();
    const timer = window.setInterval(updateTick, 1000);
    return () => window.clearInterval(timer);
  }, [room, isPractice, myUserId, roomId, selectedVoteTarget, reloadOnline]);

  // Arkadaş arama (davet modalı)
  useEffect(() => {
    if (!inviteOpen) return;
    let active = true;
    const t = window.setTimeout(() => {
      searchProfiles(inviteQuery.trim() || 'a', myUserId)
        .then((res) => {
          if (active) {
            setInviteResults(res.filter((p) => p.id !== myUserId).slice(0, 12));
          }
        })
        .catch(() => {});
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [inviteOpen, inviteQuery, myUserId]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3500);
  };

  // Aksiyonlar
  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.room_code);
      showNotice(`Oda kodu kopyalandı: ${room.room_code}`);
    } catch {
      showNotice(`Oda Kodu: ${room.room_code}`);
    }
  };

  const handleShareLink = async () => {
    if (!room) return;
    const shareUrl = `${window.location.origin}/games/mole/join/${room.room_code}`;
    const shareText = `🕵️ Reka'da Köstebek Kim? oynuyoruz! Oda kodu: ${room.room_code} — Katılmak için tıkla: ${shareUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Reka – Köstebek Kim?', text: shareText, url: shareUrl });
        return;
      } catch {
        // fallback clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showNotice('Oda davet bağlantısı panoya kopyalandı!');
    } catch {
      showNotice(shareUrl);
    }
  };

  const handleToggleMic = async () => {
    if (isPractice) {
      showNotice('Sesli sohbet çevrimiçi arkadaş odalarında aktiftir.');
      return;
    }
    if (!voiceRef.current) return;
    const next = !micOn;
    const res = await voiceRef.current.setMicEnabled(next);
    if (!res.ok) {
      setError(res.error || 'Mikrofon açılamadı.');
      return;
    }
    setMicOn(next);
    showNotice(next ? '🎙️ Mikrofon açıldı! Odadaki oyuncular seni duyabilir.' : '🔇 Mikrofon kapatıldı.');
  };

  const handleSendEmote = async (emoji: string, label: string) => {
    const ev: MoleEmoteEvent = {
      userId: myUserId,
      displayName: myDisplayName,
      emoji,
      label,
      ts: Date.now(),
    };
    pushFloatingEmote(ev);
    if (isPractice) {
      setPracticeMatch((cur) =>
        cur
          ? {
              ...cur,
              messages: [
                ...cur.messages,
                {
                  id: `em-${Date.now()}`,
                  room_id: cur.room.id,
                  sender_id: myUserId,
                  sender_name: myDisplayName,
                  body: `${emoji} ${label}`,
                  kind: 'emote',
                  created_at: new Date().toISOString(),
                },
              ],
            }
          : cur
      );
      return;
    }
    subRef.current?.sendEmote(ev);
    if (roomId) {
      void sendMoleChat(roomId, `${emoji} ${label}`, myDisplayName, 'emote').catch(() => {});
    }
  };

  const handleSubmitClue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room) return;
    const clean = clueInput.trim();
    if (clean.length < 2) {
      setError('Lütfen en az 2 karakterli bir ipucu yazın.');
      return;
    }
    // İstemci tarafı anlık gizli kelime koruma (sunucuda da zorunlu doğrulanır!)
    if (myRole?.shown_word && clueContainsSecretWord(clean, myRole.shown_word)) {
      setError('Gizli kelimeyi doğrudan yazmak yasaktır! Başka bir ipucu seçin.');
      return;
    }
    setError(null);

    if (isPractice) {
      moleSoundEngine.playClueSubmit();
      setPracticeMatch((cur) => (cur ? submitPracticeClue(cur, myUserId, clean) : cur));
      setClueInput('');
      return;
    }

    if (!roomId) return;
    setBusy(true);
    try {
      await submitMoleClue(roomId, clean, myDisplayName, myAvatarUrl);
      moleSoundEngine.playClueSubmit();
      setClueInput('');
      await reloadOnline();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İpucu gönderilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room) return;
    const clean = chatInput.trim();
    if (!clean) return;
    if (room.status === 'playing' && myRole?.shown_word && clueContainsSecretWord(clean, myRole.shown_word)) {
      setError('Oyun bitmeden gizli kelimeyi sohbete yazamazsınız!');
      return;
    }
    setError(null);

    if (isPractice) {
      setPracticeMatch((cur) =>
        cur
          ? {
              ...cur,
              messages: [
                ...cur.messages,
                {
                  id: `chat-${Date.now()}`,
                  room_id: cur.room.id,
                  sender_id: myUserId,
                  sender_name: myDisplayName,
                  body: clean,
                  kind: 'chat',
                  created_at: new Date().toISOString(),
                },
              ],
            }
          : cur
      );
      setChatInput('');
      return;
    }

    if (!roomId) return;
    try {
      await sendMoleChat(roomId, clean, myDisplayName, 'chat');
      setChatInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mesaj gönderilemedi.');
    }
  };

  const handleConfirmVote = async () => {
    if (!room || !selectedVoteTarget) return;
    setError(null);
    moleSoundEngine.playVoteCast();

    if (isPractice) {
      setPracticeMatch((cur) => (cur ? castPracticeVoteAndFinalize(cur, selectedVoteTarget) : cur));
      setSelectedVoteTarget(null);
      return;
    }

    if (!roomId) return;
    setBusy(true);
    try {
      await castMoleVote(roomId, selectedVoteTarget);
      setOnlineMyVote(selectedVoteTarget);
      await reloadOnline();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Oy kullanılamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitFinalGuess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room) return;
    const clean = finalGuessInput.trim();
    if (!clean) return;
    setError(null);

    if (isPractice) {
      setPracticeMatch((cur) => (cur ? resolvePracticeFinalGuess(cur, clean) : cur));
      return;
    }

    if (!roomId) return;
    setBusy(true);
    try {
      await submitMoleFinalGuess(roomId, clean);
      await reloadOnline();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Son tahmin gönderilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handlePlayAgain = async () => {
    if (isPractice && practiceMatch) {
      const next = await createPracticeMoleMatch(
        {
          id: myUserId,
          username: myUsername,
          display_name: myDisplayName,
          avatar_url: myAvatarUrl,
        },
        practiceSettingsFromState,
        practiceMatch.room.used_word_ids
      );
      setPracticeMatch(next);
      setCardRevealed(true);
      return;
    }
    if (!roomId) return;
    setBusy(true);
    try {
      await restartMoleMatch(roomId);
      await reloadOnline();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yeni oyun başlatılamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!isPractice && roomId) {
      await leaveMoleRoom(roomId).catch(() => {});
    }
    navigate('/games');
  };

  const getPlayerName = (uid: string | null | undefined): string => {
    if (!uid) return 'Oyuncu';
    const found = players.find((p) => p.user_id === uid);
    return found?.profile?.display_name || found?.profile?.username || 'Oyuncu';
  };

  const getPlayerAvatar = (uid: string | null | undefined): string | null => {
    if (!uid) return null;
    return players.find((p) => p.user_id === uid)?.profile?.avatar_url || null;
  };

  if (loading) {
    return (
      <div className="mole-page">
        <div className="mole-shell">
          <div className="mole-card" style={{ padding: 36, textAlign: 'center' }}>
            <div style={{ fontSize: '2.2rem', marginBottom: 10 }}>🕵️</div>
            <h2 style={{ margin: 0 }}>Köstebek Kim? Odası Hazırlanıyor...</h2>
          </div>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="mole-page">
        <div className="mole-shell">
          <div className="mole-card" style={{ padding: 28, textAlign: 'center' }}>
            <h2>Odaya Erişilemedi</h2>
            <p className="mole-player-sub">{error || 'Oda kapanmış veya kod geçersiz olabilir.'}</p>
            <button type="button" className="mole-btn mole-btn-yellow" onClick={() => navigate('/games')}>
              <ArrowLeft size={16} />
              Oyunlar Merkezine Dön
            </button>
          </div>
        </div>
      </div>
    );
  }

  const clueWarnDuplicate = clueInput.trim().length >= 3 && isDuplicateClue(clueInput, room.clues_json);
  const voteCandidates =
    room.phase === 'runoff_voting'
      ? joinedPlayers.filter((p) => p.is_alive && room.runoff_candidate_ids.includes(p.user_id))
      : joinedPlayers.filter((p) => p.is_alive);

  return (
    <div className="mole-page">
      <div className="mole-shell">
        {/* Üst Gezinme & Kontroller */}
        <div className="mole-topbar">
          <button type="button" className="mole-btn mole-btn-sm" onClick={handleLeave}>
            <LogOut size={15} />
            Çıkış
          </button>

          <div className="mole-banner-title">
            <span style={{ fontSize: '1.35rem' }}>🕵️</span>
            <div>
              <h1>KÖSTEBEK KİM?</h1>
              <span className="mole-banner-sub">
                {room.game_mode === 'classic' ? 'Klasik Mod' : 'Yakın Kelimeli Mod'} · Oda:{' '}
                {room.room_code}
              </span>
            </div>
          </div>

          <div className="mole-topbar-actions">
            {room.status === 'playing' && myRole && (
              <button
                type="button"
                className="mole-btn mole-btn-sm mole-btn-yellow"
                onClick={() => setPeekWordOpen((v) => !v)}
              >
                {peekWordOpen ? <EyeOff size={15} /> : <Eye size={15} />}
                {peekWordOpen ? 'Kartı Gizle' : 'Kartıma Bak'}
              </button>
            )}

            {!isPractice && (
              <button
                type="button"
                className={`mole-btn mole-btn-sm ${micOn ? 'mole-btn-success' : 'mole-btn-soft'}`}
                onClick={handleToggleMic}
              >
                {micOn ? <Mic size={15} /> : <MicOff size={15} />}
                {micOn ? (isSpeaking ? 'Konuşuyor...' : 'Ses Açık') : 'Sesli Sohbet'}
              </button>
            )}

            <button
              type="button"
              className="mole-btn mole-btn-sm mole-btn-soft"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                moleSoundEngine.setMuted(next);
              }}
              aria-label="Ses efektleri"
            >
              {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>

            <button
              type="button"
              className="mole-btn mole-btn-sm mole-btn-soft"
              onClick={() => setRulesOpen(true)}
            >
              <HelpCircle size={15} />
            </button>
          </div>
        </div>

        {/* Hızlı Gizli Kart Göz Atma Bandı (Yalnızca oyuncunun kendi ekranı!) */}
        {peekWordOpen && myRole && room.status === 'playing' && (
          <div className="mole-alert mole-alert-info" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              {myRole.is_mole && room.game_mode === 'classic' ? (
                <strong>🕵️ SEN KÖSTEBEKSİN! Gizli kelimeyi bilmiyorsun — ipuçlarından çöz!</strong>
              ) : myRole.is_mole && room.game_mode === 'close_word' ? (
                <strong>
                  🕵️ YAKIN KELİMEN: <span style={{ fontSize: '1.1rem', textDecoration: 'underline' }}>{myRole.shown_word}</span> (Kategori: {activeCat.emoji} {activeCat.name})
                </strong>
              ) : (
                <strong>
                  🔑 GİZLİ KELİMEN: <span style={{ fontSize: '1.1rem', textDecoration: 'underline' }}>{myRole.shown_word}</span> (Kategori: {activeCat.emoji} {activeCat.name})
                </strong>
              )}
            </div>
            <button type="button" className="mole-btn mole-btn-sm" onClick={() => setPeekWordOpen(false)}>
              Gizle
            </button>
          </div>
        )}

        {error && <div className="mole-alert mole-alert-error">{error}</div>}
        {notice && <div className="mole-alert mole-alert-info">{notice}</div>}

        {/* Aşama & Süre Çubuğu */}
        <div className="mole-stage-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="mole-badge-pill">{getPhaseLabel(room.phase)}</span>
            {room.current_round > 0 && (
              <span className="mole-badge-pill mole-badge-blue">
                Tur {room.current_round} / {room.max_rounds}
              </span>
            )}
            {room.active_category_id && (
              <span className="mole-badge-pill mole-badge-green">
                {activeCat.emoji} {activeCat.name}
              </span>
            )}
          </div>

          {room.phase !== 'lobby' && room.phase !== 'finished' && (
            <div className={`mole-timer-pill ${secondsLeft <= 8 ? 'urgent' : ''}`}>
              <Clock size={16} />
              <span>{secondsLeft} sn</span>
            </div>
          )}
        </div>

        {/* ================================================================
            EKRAN 5: BEKLEME SALONU (LOBİ)
           ================================================================ */}
        {room.phase === 'lobby' ? (
          <div className="mole-create-grid">
            <div className="mole-card">
              <div className="mole-card-header">
                <h2>🔑 Oda Kodu & Davet</h2>
                <span className="mole-badge-pill">
                  {room.visibility === 'public' ? 'Herkese Açık' : 'Özel Oda'}
                </span>
              </div>
              <div className="mole-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="mole-code-box">
                  <div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#52658c' }}>ODA KODU</div>
                    <div className="mole-code-value">{room.room_code}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="mole-btn mole-btn-sm mole-btn-yellow" onClick={handleCopyCode}>
                      <Copy size={14} />
                      Kopyala
                    </button>
                    <button type="button" className="mole-btn mole-btn-sm mole-btn-blue" onClick={handleShareLink}>
                      <Share2 size={14} />
                      Paylaş
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="mole-btn mole-btn-blue"
                  onClick={() => setInviteOpen(true)}
                >
                  <UserPlus size={17} />
                  Reka Arkadaşı Davet Et
                </button>

                <div className="mole-rule-box">
                  <h4>📋 Oda Kuralları</h4>
                  <p>
                    • Mod: <strong>{room.game_mode === 'classic' ? 'Klasik Köstebek' : 'Yakın Kelimeli'}</strong>
                  </p>
                  <p>
                    • Kapasite: <strong>{joinedPlayers.length}/{room.max_players}</strong> · Köstebek:{' '}
                    <strong>{room.mole_count}</strong>
                  </p>
                  <p>
                    • Süreler: İpucu <strong>{room.clue_seconds}s</strong> · Tartışma{' '}
                    <strong>{room.discussion_seconds}s</strong> · Oylama <strong>{room.voting_seconds}s</strong>
                  </p>
                  <p>
                    • Seçili Kategori: <strong>{room.category_ids.length} konu</strong> · Maksimum{' '}
                    <strong>{room.max_rounds} tur</strong>
                  </p>
                </div>

                {isHost && (
                  <button
                    type="button"
                    className="mole-btn mole-btn-soft"
                    onClick={() => setSettingsOpen(true)}
                  >
                    <Settings size={16} />
                    Oda Ayarlarını Değiştir
                  </button>
                )}
              </div>
            </div>

            <div className="mole-card">
              <div className="mole-card-header">
                <h2>
                  <Users size={17} />
                  Bekleme Salonu ({joinedPlayers.length}/{room.max_players})
                </h2>
                <span className="mole-badge-pill">En az 3 oyuncu</span>
              </div>
              <div className="mole-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="mole-player-list">
                  {joinedPlayers.map((p) => (
                    <div key={p.user_id} className="mole-player-row">
                      <RekaAvatar
                        src={p.profile?.avatar_url}
                        displayName={p.profile?.display_name || 'Oyuncu'}
                        size={40}
                      />
                      <div className="mole-player-meta">
                        <div className="mole-player-name">
                          {p.profile?.display_name || 'Oyuncu'}
                          {p.user_id === room.host_id && <Crown size={14} color="#f59f00" />}
                          {p.user_id === myUserId && (
                            <span className="mole-badge-pill mole-badge-blue" style={{ padding: '1px 7px', fontSize: '0.68rem' }}>
                              Sen
                            </span>
                          )}
                        </div>
                        <div className="mole-player-sub">
                          @{p.profile?.username || 'oyuncu'} · {p.score} puan
                        </div>
                      </div>
                      <span
                        className={`mole-badge-pill ${
                          p.is_ready || p.user_id === room.host_id ? 'mole-badge-green' : ''
                        }`}
                      >
                        {p.user_id === room.host_id
                          ? 'Oda Sahibi'
                          : p.is_ready
                            ? '✓ Hazır'
                            : 'Bekleniyor'}
                      </span>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {!isHost && mePlayer && (
                    <button
                      type="button"
                      className={`mole-btn ${mePlayer.is_ready ? 'mole-btn-soft' : 'mole-btn-success'}`}
                      style={{ flex: 1 }}
                      onClick={async () => {
                        if (!roomId) return;
                        await setMoleReady(roomId, !mePlayer.is_ready);
                        await reloadOnline();
                      }}
                    >
                      <Check size={17} />
                      {mePlayer.is_ready ? 'Hazır İptal' : 'Hazırım!'}
                    </button>
                  )}

                  {isHost && (
                    <button
                      type="button"
                      className="mole-btn mole-btn-yellow"
                      style={{ flex: 1, padding: '13px 18px', fontSize: '1rem' }}
                      disabled={busy || joinedPlayers.length < 3}
                      onClick={async () => {
                        if (!roomId) return;
                        setBusy(true);
                        setError(null);
                        try {
                          await startMoleGame(roomId, room.category_ids, room.used_word_ids);
                          await reloadOnline();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Oyun başlatılamadı.');
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <Play size={18} />
                      {joinedPlayers.length < 3
                        ? `Başlatmak için ${3 - joinedPlayers.length} oyuncu daha gerekli`
                        : busy
                          ? 'Roller Dağıtılıyor...'
                          : 'Oyunu Başlat!'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ================================================================
             OYUN İÇİ 3 SÜTUNLU ALAN (OYUNCULAR · ANA SAHNE · SOHBET)
             ================================================================ */
          <div className="mole-match-layout">
            {/* Sol: Oyuncular */}
            <div className="mole-card">
              <div className="mole-card-header">
                <h3>👥 Oyuncular ({joinedPlayers.filter((p) => p.is_alive).length} Hayatta)</h3>
              </div>
              <div className="mole-card-body" style={{ padding: 12 }}>
                <div className="mole-player-list">
                  {joinedPlayers.map((p) => {
                    const isSpeaker = room.phase === 'clue' && room.current_speaker_id === p.user_id;
                    const isRevealedMole =
                      room.phase === 'finished' && room.revealed_mole_ids.includes(p.user_id);

                    return (
                      <div
                        key={p.user_id}
                        className={`mole-player-row ${isSpeaker ? 'active-speaker' : ''} ${
                          !p.is_alive ? 'eliminated' : ''
                        }`}
                      >
                        <RekaAvatar
                          src={p.profile?.avatar_url}
                          displayName={p.profile?.display_name || 'Oyuncu'}
                          size={36}
                        />
                        <div className="mole-player-meta">
                          <div className="mole-player-name">
                            {p.profile?.display_name || 'Oyuncu'}
                            {p.user_id === myUserId && ' (Sen)'}
                          </div>
                          <div className="mole-player-sub">
                            {!p.is_alive
                              ? `Elendi (${p.eliminated_round || '?'}. tur)`
                              : isSpeaker
                                ? '🗣️ İpucu veriyor...'
                                : (room.phase === 'voting' || room.phase === 'runoff_voting') && p.has_voted
                                  ? '✅ Oy kullandı'
                                  : `${p.score} puan`}
                          </div>
                        </div>
                        {isRevealedMole && (
                          <span className="mole-badge-pill mole-badge-red" style={{ fontSize: '0.7rem' }}>
                            🕵️ Köstebek
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Orta: Aşamaya Göre Dinamik Oyun Alanı */}
            <div className="mole-card">
              {/* EKRAN 6: GİZLİ ROL VE KELİME EKRANI */}
              {room.phase === 'role_reveal' && (
                <>
                  <div className="mole-card-header">
                    <h2>🎭 Gizli Rol ve Kelime Kartın</h2>
                    <span className="mole-badge-pill">Sadece Sen Görebilirsin</span>
                  </div>
                  <div className="mole-secret-stage">
                    <div
                      className={`mole-secret-card ${
                        !cardRevealed
                          ? 'concealed'
                          : myRole?.is_mole
                            ? room.game_mode === 'classic'
                              ? 'mole-classic'
                              : 'mole-close'
                            : 'civilian'
                      }`}
                      onClick={() => setCardRevealed((v) => !v)}
                    >
                      {!cardRevealed ? (
                        <>
                          <div style={{ fontSize: '3rem' }}>🔒</div>
                          <h3 style={{ margin: '8px 0 4px', fontSize: '1.3rem' }}>
                            Gizli Kartını Açmak İçin Dokun
                          </h3>
                          <p style={{ margin: 0, opacity: 0.88, fontSize: '0.88rem' }}>
                            Ekranına kimsenin bakmadığından emin ol!
                          </p>
                        </>
                      ) : myRole?.is_mole && room.game_mode === 'classic' ? (
                        <>
                          <span className="mole-badge-pill mole-badge-red">GİZLİ ROLÜN</span>
                          <div className="mole-secret-word-big">🕵️ KÖSTEBEK</div>
                          <p style={{ margin: 0, fontSize: '0.92rem', opacity: 0.94 }}>
                            Gizli kelimeyi bilmiyorsun! Diğer oyuncuların ipuçlarını dikkatle dinle,
                            kimliğini belli etmeden uyum sağla ve yakalanırsan kelimeyi bil!
                          </p>
                        </>
                      ) : myRole?.is_mole && room.game_mode === 'close_word' ? (
                        <>
                          <span className="mole-badge-pill">
                            {activeCat.emoji} {activeCat.name} · YAKIN KELİME
                          </span>
                          <div className="mole-secret-word-big">{myRole.shown_word}</div>
                          <p style={{ margin: 0, fontSize: '0.88rem', color: '#78350f', fontWeight: 700 }}>
                            Dikkat! Bu modda gizli bir kelime görüyorsun. İpuçlarını dikkatli dinle ve
                            diğerlerinden farklı olup olmadığını çöz!
                          </p>
                        </>
                      ) : (
                        <>
                          <span className="mole-badge-pill mole-badge-blue">
                            {activeCat.emoji} {activeCat.name} · GİZLİ KELİME
                          </span>
                          <div className="mole-secret-word-big">{myRole?.shown_word || '...'}</div>
                          <p style={{ margin: 0, fontSize: '0.88rem', color: '#334155', fontWeight: 700 }}>
                            Normal oyuncusun! Kelimeyi doğrudan söylemeden ipucu ver ve köstebeği yakala.
                          </p>
                        </>
                      )}
                    </div>

                    {(isPractice || isHost) && (
                      <button
                        type="button"
                        className="mole-btn mole-btn-yellow"
                        onClick={() => {
                          if (isPractice) {
                            setPracticeMatch((cur) => (cur ? beginPracticeClueRound(cur, 1) : cur));
                          } else if (roomId) {
                            void advanceMolePhase(roomId, true).then(() => reloadOnline());
                          }
                        }}
                      >
                        <Play size={16} />
                        İpucu Turuna Hemen Başla
                      </button>
                    )}
                  </div>
                </>
              )}

              {/* EKRAN 7: İPUCU VERME EKRANI */}
              {room.phase === 'clue' && (
                <>
                  <div className="mole-card-header">
                    <h2>🗣️ İpucu Verme Sırası</h2>
                    <span className="mole-badge-pill">
                      Sıra: {getPlayerName(room.current_speaker_id)}
                    </span>
                  </div>
                  <div className="mole-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {/* Konuşma Sırası Şeridi */}
                    <div className="mole-speaker-ribbon">
                      {room.speaker_order.map((uid, idx) => {
                        const isDone = idx < room.speaker_index;
                        const isCurrent = uid === room.current_speaker_id;
                        return (
                          <div
                            key={uid}
                            className={`mole-speaker-chip ${isCurrent ? 'speaking' : isDone ? 'done' : ''}`}
                          >
                            <span>{idx + 1}.</span>
                            <span>{getPlayerName(uid)}</span>
                            {isDone && <span>✓</span>}
                            {isCurrent && <span>🎙️</span>}
                          </div>
                        );
                      })}
                    </div>

                    {/* Verilen İpuçları Panosu */}
                    <div className="mole-clues-board">
                      {room.clues_json.length === 0 ? (
                        <div className="mole-alert mole-alert-info">
                          Henüz ipucu verilmedi. İlk konuşmacı başlıyor!
                        </div>
                      ) : (
                        room.clues_json.map((c, idx) => (
                          <div key={`${c.userId}-${c.round}-${idx}`} className="mole-clue-bubble">
                            <div className="mole-clue-bubble-head">
                              <span>{c.name}</span>
                              <span>{c.round}. Tur</span>
                            </div>
                            <div className="mole-clue-bubble-text">“{c.text}”</div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Kendi Sıram İse İpucu Formu */}
                    {room.current_speaker_id === myUserId ? (
                      <form onSubmit={handleSubmitClue} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div className="mole-alert mole-alert-warn">
                          ⚡ <strong>SENİN SIRAN!</strong> Gizli kelimeyi doğrudan söylemeden kısa bir ipucu yaz.
                        </div>
                        {clueWarnDuplicate && (
                          <div className="mole-alert mole-alert-warn">
                            ⚠️ Bu ipucu daha önce verilmiş görünüyor — farklı bir ipucu seçmen önerilir!
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: 8 }}>
                          <input
                            type="text"
                            className="mole-input"
                            placeholder="Örn: Genellikle sıcak yenir, ekmeği var..."
                            value={clueInput}
                            maxLength={120}
                            onChange={(e) => setClueInput(e.target.value)}
                          />
                          <button type="submit" className="mole-btn mole-btn-yellow" disabled={busy}>
                            <Send size={16} />
                            Gönder
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="mole-alert mole-alert-info">
                        ⏳ <strong>{getPlayerName(room.current_speaker_id)}</strong> ipucunu hazırlıyor...
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* EKRAN 8: TARTIŞMA EKRANI */}
              {room.phase === 'discussion' && (
                <>
                  <div className="mole-card-header">
                    <h2>💬 Tartışma Aşaması</h2>
                    {(isPractice || isHost) && (
                      <button
                        type="button"
                        className="mole-btn mole-btn-sm mole-btn-yellow"
                        onClick={() => {
                          if (isPractice) {
                            setPracticeMatch((cur) => (cur ? startPracticeVoting(cur) : cur));
                          } else if (roomId) {
                            void advanceMolePhase(roomId, true).then(() => reloadOnline());
                          }
                        }}
                      >
                        Oylamaya Geç →
                      </button>
                    )}
                  </div>
                  <div className="mole-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div className="mole-alert mole-alert-info">
                      🔍 İpuçlarını karşılaştırın! Sağdaki sohbetten veya <strong>Sesli Sohbet</strong> ile
                      şüphelendiğiniz kişiyi tartışın.
                    </div>

                    <div className="mole-clues-board">
                      {room.clues_json.map((c, idx) => (
                        <div key={`${c.userId}-${idx}`} className="mole-clue-bubble">
                          <div className="mole-clue-bubble-head">
                            <span>{c.name}</span>
                            <span>{c.round}. Tur</span>
                          </div>
                          <div className="mole-clue-bubble-text">“{c.text}”</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* EKRAN 9: OYLAMA & EŞİTLİK 2. OYLAMA EKRANI */}
              {(room.phase === 'voting' || room.phase === 'runoff_voting') && (
                <>
                  <div className="mole-card-header">
                    <h2>
                      🗳️ {room.phase === 'runoff_voting' ? 'İkinci Oylama (Eşitlik!)' : 'Gizli Oylama'}
                    </h2>
                    <span className="mole-badge-pill">Oylar Gizli & Değiştirilemez</span>
                  </div>
                  <div className="mole-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {room.phase === 'runoff_voting' && (
                      <div className="mole-alert mole-alert-warn">
                        ⚖️ İlk oylamada eşitlik çıktı! Sadece eşit oy alan aşağıdaki oyuncular arasında tekrar oy
                        kullanılıyor. Yeniden eşitlik olursa kimse elenmez.
                      </div>
                    )}

                    {!mePlayer?.is_alive ? (
                      <div className="mole-alert mole-alert-info">
                        Elendiğin için bu oylamayı izliyorsun. Hayatta kalan oyuncular oylarını kullanıyor...
                      </div>
                    ) : myVoteTargetId ? (
                      <div className="mole-alert mole-alert-info">
                        ✅ Gizli oyun kilitlendi (<strong>{getPlayerName(myVoteTargetId)}</strong>). Diğer oyuncular
                        oyunu tamamlayınca sonuç açıklanacak!
                      </div>
                    ) : (
                      <>
                        <div className="mole-vote-grid">
                          {voteCandidates.map((cand) => {
                            const isSelf = cand.user_id === myUserId;
                            const isSel = selectedVoteTarget === cand.user_id;
                            return (
                              <button
                                key={cand.user_id}
                                type="button"
                                disabled={isSelf}
                                className={`mole-vote-card ${isSel ? 'selected' : ''}`}
                                onClick={() => setSelectedVoteTarget(cand.user_id)}
                              >
                                <RekaAvatar
                                  src={cand.profile?.avatar_url}
                                  displayName={cand.profile?.display_name || 'Oyuncu'}
                                  size={50}
                                />
                                <strong>{cand.profile?.display_name || 'Oyuncu'}</strong>
                                <span className="mole-player-sub">
                                  {isSelf ? 'Kendine oy veremezsin' : isSel ? '🎯 Seçildi' : 'Şüpheli Seç'}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          className="mole-btn mole-btn-danger"
                          disabled={!selectedVoteTarget || busy}
                          onClick={handleConfirmVote}
                          style={{ width: '100%', padding: 13 }}
                        >
                          🗳️{' '}
                          {selectedVoteTarget
                            ? `${getPlayerName(selectedVoteTarget)} İçin Gizli Oyumu Onayla`
                            : 'Önce Şüphelendiğin Oyuncuyu Seç'}
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}

              {/* KÖSTEBELİĞİN SON TAHMİN HAKKI EKRANI */}
              {room.phase === 'mole_final_guess' && (
                <>
                  <div className="mole-card-header" style={{ background: 'linear-gradient(90deg, #dc2626, #ef4444)' }}>
                    <h2>
                      <ShieldAlert size={18} />
                      Köstebek Yakalandı — Son Tahmin Hakkı!
                    </h2>
                  </div>
                  <div className="mole-secret-stage">
                    <RekaAvatar
                      src={getPlayerAvatar(room.caught_mole_id)}
                      displayName={getPlayerName(room.caught_mole_id)}
                      size={74}
                    />
                    <h3 style={{ margin: 0, fontSize: '1.3rem' }}>
                      🕵️ <strong>{getPlayerName(room.caught_mole_id)}</strong> KÖSTEBEK ÇIKTI!
                    </h3>

                    {room.caught_mole_id === myUserId ? (
                      <form
                        onSubmit={handleSubmitFinalGuess}
                        style={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 10 }}
                      >
                        <p style={{ margin: 0, fontWeight: 700, color: '#334155' }}>
                          Son şansın! Verilen ipuçlarından gizli kelimeyi doğru tahmin edersen oyunu{' '}
                          <strong>SEN KAZANIRSIN!</strong>
                        </p>
                        <input
                          type="text"
                          className="mole-input"
                          placeholder="Gizli kelime tahminini yaz..."
                          value={finalGuessInput}
                          onChange={(e) => setFinalGuessInput(e.target.value)}
                          autoFocus
                        />
                        <button type="submit" className="mole-btn mole-btn-yellow" disabled={busy}>
                          🎯 Son Tahminimi Gönder!
                        </button>
                      </form>
                    ) : (
                      <div className="mole-alert mole-alert-warn" style={{ maxWidth: 420 }}>
                        ⏳ <strong>{getPlayerName(room.caught_mole_id)}</strong> gizli kelimeyi son bir kez tahmin
                        etmeye çalışıyor! Doğru bilirse köstebek kazanır, bilemezse siz kazanırsınız!
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* EKRAN 10: SONUÇ VE ROL AÇIKLAMA EKRANI */}
              {room.phase === 'finished' && (
                <>
                  <div className="mole-results-hero">
                    <span className="mole-badge-pill">
                      {room.winner_team === 'civilians' ? '🎉 NORMAL OYUNCULAR KAZANDI!' : '🕵️ KÖSTEBEK KAZANDI!'}
                    </span>
                    <h2 style={{ margin: '10px 0 4px', fontSize: '1.5rem', color: '#ffffff' }}>
                      {room.win_reason}
                    </h2>

                    <div className="mole-results-words">
                      <div className="mole-results-word-pill">
                        <small>GİZLİ KELİME ({activeCat.name})</small>
                        <strong>{room.revealed_secret_word}</strong>
                      </div>
                      {room.game_mode === 'close_word' && room.revealed_close_word && (
                        <div className="mole-results-word-pill">
                          <small>KÖSTEBEĞİN YAKIN KELİMESİ</small>
                          <strong>{room.revealed_close_word}</strong>
                        </div>
                      )}
                    </div>

                    {room.caught_mole_guess && (
                      <p style={{ margin: '12px 0 0', fontSize: '0.88rem', opacity: 0.92 }}>
                        Köstebeğin son tahmini: <strong>“{room.caught_mole_guess}”</strong> (
                        {room.caught_mole_guess_correct ? '✅ Doğru!' : '❌ Yanlış'})
                      </p>
                    )}
                  </div>

                  <div className="mole-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {/* Köstebek Kimdi? */}
                    <div className="mole-rule-box">
                      <h4>🕵️ Köstebek Kimdi?</h4>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
                        {room.revealed_mole_ids.map((mid) => (
                          <div
                            key={mid}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 8,
                              background: '#fee2e2',
                              border: '2px solid #dc2626',
                              borderRadius: 14,
                              padding: '6px 12px',
                              fontWeight: 900,
                              color: '#991b1b',
                            }}
                          >
                            <RekaAvatar src={getPlayerAvatar(mid)} displayName={getPlayerName(mid)} size={28} />
                            <span>{getPlayerName(mid)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Puan Tablosu */}
                    <div className="mole-rule-box">
                      <h4>🏆 Puan Tablosu</h4>
                      <div className="mole-player-list" style={{ marginTop: 6 }}>
                        {[...joinedPlayers]
                          .sort((a, b) => b.score - a.score)
                          .map((p, idx) => (
                            <div key={p.user_id} className="mole-player-row">
                              <strong style={{ width: 22 }}>{idx + 1}.</strong>
                              <RekaAvatar
                                src={p.profile?.avatar_url}
                                displayName={p.profile?.display_name || 'Oyuncu'}
                                size={32}
                              />
                              <div className="mole-player-meta">
                                <div className="mole-player-name">
                                  {p.profile?.display_name || 'Oyuncu'}
                                  {room.revealed_mole_ids.includes(p.user_id) && ' 🕵️'}
                                </div>
                              </div>
                              <strong>{p.score} puan</strong>
                              {p.last_delta > 0 && (
                                <span className="mole-badge-pill mole-badge-green">+{p.last_delta}</span>
                              )}
                            </div>
                          ))}
                      </div>
                    </div>

                    {/* Oylama Sonuçları Özeti */}
                    {room.vote_history_json.length > 0 && (
                      <div className="mole-rule-box">
                        <h4>🗳️ Oylama Dökümü</h4>
                        {room.vote_history_json.map((vh, i) => (
                          <p key={i}>
                            <strong>
                              {vh.round}. Tur ({vh.stage === 2 ? '2. Oylama' : 'Oylama'}):
                            </strong>{' '}
                            {vh.tally.map((t) => `${getPlayerName(t.targetId)} (${t.count})`).join(', ') ||
                              'Oy yok'}
                          </p>
                        ))}
                      </div>
                    )}

                    {/* Verilen İpuçları */}
                    {room.clues_json.length > 0 && (
                      <div className="mole-rule-box">
                        <h4>🗣️ Tüm İpuçları</h4>
                        {room.clues_json.map((c, i) => (
                          <p key={i}>
                            <strong>{c.name}:</strong> “{c.text}”
                          </p>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {(isPractice || isHost) && (
                        <button
                          type="button"
                          className="mole-btn mole-btn-yellow"
                          style={{ flex: 1 }}
                          disabled={busy}
                          onClick={handlePlayAgain}
                        >
                          <RefreshCw size={16} />
                          Tekrar Oyna
                        </button>
                      )}
                      <button type="button" className="mole-btn mole-btn-soft" onClick={handleLeave}>
                        Oyunlar Merkezine Dön
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Sağ: Canlı Sohbet & Emoji Tepkileri */}
            <div className="mole-card">
              <div className="mole-card-header">
                <h3>💬 Sohbet & Tepkiler</h3>
              </div>
              <div className="mole-chat-box">
                <div className="mole-chat-feed">
                  {messages.map((m) => (
                    <div key={m.id} className={`mole-chat-msg ${m.kind}`}>
                      {m.kind !== 'system' && (
                        <strong style={{ marginRight: 6, color: '#1e40af' }}>{m.sender_name}:</strong>
                      )}
                      <span>{m.body}</span>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>

                <div className="mole-emote-bar">
                  {MOLE_EMOTES.map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      className="mole-emote-btn"
                      title={em.label}
                      onClick={() => void handleSendEmote(em.emoji, em.label)}
                    >
                      {em.emoji}
                    </button>
                  ))}
                </div>

                <form className="mole-chat-form" onSubmit={handleSendChat}>
                  <input
                    type="text"
                    className="mole-input"
                    style={{ padding: '8px 11px', fontSize: '0.84rem' }}
                    placeholder="Tartışmaya mesaj yaz..."
                    value={chatInput}
                    maxLength={220}
                    onChange={(e) => setChatInput(e.target.value)}
                  />
                  <button type="submit" className="mole-btn mole-btn-sm mole-btn-blue">
                    <Send size={14} />
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Yüzen Emoji Tepkileri */}
      {floatingEmotes.length > 0 && (
        <div className="mole-floating-emotes">
          {floatingEmotes.map((ev) => (
            <div key={ev.ts} className="mole-floating-emote-pill">
              {ev.emoji} {ev.displayName}: {ev.label}
            </div>
          ))}
        </div>
      )}

      {/* Arkadaş Davet Modalı */}
      {inviteOpen && !isPractice && (
        <div className="mole-modal-backdrop" onClick={() => setInviteOpen(false)}>
          <div className="mole-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="mole-modal-header">
              <div>
                <span className="mole-badge-pill">REKA ARKADAŞ DAVETİ</span>
                <h3>Odaya Arkadaş Davet Et</h3>
              </div>
              <button type="button" className="mole-icon-close" onClick={() => setInviteOpen(false)}>
                ✕
              </button>
            </div>
            <div className="mole-modal-body">
              <input
                type="text"
                className="mole-input"
                placeholder="Reka kullanıcı adı veya isim ara..."
                value={inviteQuery}
                onChange={(e) => setInviteQuery(e.target.value)}
              />
              <div className="mole-player-list">
                {inviteResults.map((p) => {
                  const alreadySent = invitedIds.includes(p.id);
                  return (
                    <div key={p.id} className="mole-player-row">
                      <RekaAvatar
                        src={resolveAvatarUrl(p)}
                        displayName={p.display_name || p.username}
                        size={36}
                      />
                      <div className="mole-player-meta">
                        <div className="mole-player-name">{p.display_name || p.username}</div>
                        <div className="mole-player-sub">@{p.username}</div>
                      </div>
                      <button
                        type="button"
                        className={`mole-btn mole-btn-sm ${alreadySent ? 'mole-btn-soft' : 'mole-btn-yellow'}`}
                        disabled={alreadySent}
                        onClick={async () => {
                          if (!roomId) return;
                          await invitePlayerToMoleRoom(
                            roomId,
                            room.room_code,
                            p.id,
                            myUserId,
                            myDisplayName,
                            myUsername,
                            room.game_mode,
                            room.category_ids.length
                          );
                          setInvitedIds((prev) => [...prev, p.id]);
                          showNotice(`${p.display_name || p.username} odaya davet edildi!`);
                        }}
                      >
                        {alreadySent ? 'Davet Edildi' : 'Davet Et'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Oda Sahibi Canlı Ayar Düzenleme Modalı */}
      {settingsOpen && isHost && room.phase === 'lobby' && !isPractice && (
        <LobbySettingsModal
          room={room}
          onClose={() => setSettingsOpen(false)}
          onSave={async (partial) => {
            if (!roomId) return;
            await updateMoleRoomSettings(roomId, partial);
            await reloadOnline();
            setSettingsOpen(false);
            showNotice('Oda ayarları güncellendi!');
          }}
        />
      )}

      <MoleRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}

function LobbySettingsModal({
  room,
  onClose,
  onSave,
}: {
  room: MoleRoomRecord;
  onClose: () => void;
  onSave: (partial: Partial<MoleRoomSettings>) => Promise<void>;
}) {
  const [gameMode, setGameMode] = useState<MoleGameMode>(room.game_mode);
  const [moleCount, setMoleCount] = useState<1 | 2>(room.mole_count);
  const [clueSeconds, setClueSeconds] = useState<number>(room.clue_seconds);
  const [discussionSeconds, setDiscussionSeconds] = useState<number>(room.discussion_seconds);
  const [votingSeconds, setVotingSeconds] = useState<number>(room.voting_seconds);
  const [maxRounds, setMaxRounds] = useState<number>(room.max_rounds);
  const [selectedCats, setSelectedCats] = useState<string[]>(room.category_ids);
  const [saving, setSaving] = useState(false);

  return (
    <div className="mole-modal-backdrop" onClick={onClose}>
      <div className="mole-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="mole-modal-header">
          <div>
            <span className="mole-badge-pill">ODA SAHİBİ AYARLARI</span>
            <h3>Oda Ayarlarını Güncelle</h3>
          </div>
          <button type="button" className="mole-icon-close" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="mole-modal-body">
          <div className="mole-field" style={{ marginTop: 0 }}>
            <label>Oyun Modu</label>
            <div className="mole-chip-row">
              <button
                type="button"
                className={`mole-chip ${gameMode === 'classic' ? 'active' : ''}`}
                onClick={() => setGameMode('classic')}
              >
                Klasik Köstebek
              </button>
              <button
                type="button"
                className={`mole-chip ${gameMode === 'close_word' ? 'active' : ''}`}
                onClick={() => setGameMode('close_word')}
              >
                Yakın Kelimeli
              </button>
            </div>
          </div>

          <div className="mole-field">
            <label>Köstebek Sayısı</label>
            <div className="mole-chip-row">
              <button
                type="button"
                className={`mole-chip ${moleCount === 1 ? 'active' : ''}`}
                onClick={() => setMoleCount(1)}
              >
                1 Köstebek
              </button>
              <button
                type="button"
                className={`mole-chip ${moleCount === 2 ? 'active' : ''}`}
                onClick={() => setMoleCount(2)}
              >
                2 Köstebek
              </button>
            </div>
          </div>

          <div className="mole-field">
            <label>İpucu / Tartışma / Oylama / Tur</label>
            <div className="mole-chip-row">
              {MOLE_CLUE_SECONDS.map((s) => (
                <button
                  key={`c-${s}`}
                  type="button"
                  className={`mole-chip ${clueSeconds === s ? 'active' : ''}`}
                  onClick={() => setClueSeconds(s)}
                >
                  İpucu {s}s
                </button>
              ))}
            </div>
            <div className="mole-chip-row">
              {MOLE_DISCUSSION_SECONDS.map((s) => (
                <button
                  key={`d-${s}`}
                  type="button"
                  className={`mole-chip ${discussionSeconds === s ? 'active' : ''}`}
                  onClick={() => setDiscussionSeconds(s)}
                >
                  Tartışma {s}s
                </button>
              ))}
            </div>
            <div className="mole-chip-row">
              {MOLE_VOTING_SECONDS.map((s) => (
                <button
                  key={`v-${s}`}
                  type="button"
                  className={`mole-chip ${votingSeconds === s ? 'active' : ''}`}
                  onClick={() => setVotingSeconds(s)}
                >
                  Oy {s}s
                </button>
              ))}
              {MOLE_MAX_ROUNDS.map((r) => (
                <button
                  key={`r-${r}`}
                  type="button"
                  className={`mole-chip ${maxRounds === r ? 'active' : ''}`}
                  onClick={() => setMaxRounds(r)}
                >
                  {r} Tur
                </button>
              ))}
            </div>
          </div>

          <div className="mole-field">
            <label>Kategoriler ({selectedCats.length} seçili)</label>
            <div className="mole-chip-row" style={{ maxHeight: 160, overflowY: 'auto' }}>
              {MOLE_CATEGORIES.map((c) => {
                const active = selectedCats.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`mole-chip ${active ? 'active' : ''}`}
                    onClick={() =>
                      setSelectedCats((prev) =>
                        prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                      )
                    }
                  >
                    {c.emoji} {c.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mole-modal-footer">
          <button type="button" className="mole-btn mole-btn-sm" onClick={onClose}>
            İptal
          </button>
          <button
            type="button"
            className="mole-btn mole-btn-sm mole-btn-yellow"
            disabled={saving || selectedCats.length === 0}
            onClick={async () => {
              setSaving(true);
              try {
                await onSave({
                  gameMode,
                  moleCount,
                  clueSeconds: clueSeconds as MoleRoomSettings['clueSeconds'],
                  discussionSeconds: discussionSeconds as MoleRoomSettings['discussionSeconds'],
                  votingSeconds: votingSeconds as MoleRoomSettings['votingSeconds'],
                  maxRounds: maxRounds as MoleRoomSettings['maxRounds'],
                  categoryIds: selectedCats,
                });
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
          </button>
        </div>
      </div>
    </div>
  );
}
