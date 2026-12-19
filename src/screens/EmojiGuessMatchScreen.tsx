import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Crown,
  HelpCircle,
  LogOut,
  Play,
  RefreshCw,
  Send,
  Settings,
  Share2,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { EmojiGuessRulesModal } from '../games/emojiguess/EmojiGuessRulesModal';
import { EmojiPickerPanel } from '../games/emojiguess/EmojiPickerPanel';
import { emojiGuessSound } from '../games/emojiguess/emojiGuessSound';
import {
  EMOJI_TARGET_SCORES,
  EMOJI_TOTAL_ROUNDS,
  EMOJI_TURN_SECONDS,
  type EmojiGuessDifficultyFilter,
  type EmojiGuessMessageRecord,
  type EmojiGuessNarratorSecretRecord,
  type EmojiGuessRoomPlayerRecord,
  type EmojiGuessRoomRecord,
  type EmojiGuessRoomSettings,
} from '../games/emojiguess/types';
import {
  EMOJI_CATEGORIES_META,
  getEmojiCategoryMeta,
} from '../games/emojiguess/wordbank/manifest';
import {
  advanceEmojiGuessTurn,
  fetchEmojiGuessSnapshot,
  heartbeatEmojiGuessRoom,
  invitePlayerToEmojiGuessRoom,
  joinEmojiGuessRoom,
  leaveEmojiGuessRoom,
  restartEmojiGuessMatch,
  sendEmojiGuessCombo,
  setEmojiGuessReady,
  startEmojiGuessGame,
  submitEmojiGuessAnswer,
  subscribeToEmojiGuessRoom,
  updateEmojiGuessSettings,
} from '../services/emojiGuessService';
import { searchProfiles } from '../services/socialService';
import { resolveAvatarUrl } from '../utils/socialUtils';

type SearchableProfile = Awaited<ReturnType<typeof searchProfiles>>[number];

export function EmojiGuessMatchScreen() {
  const { roomId, roomCode } = useParams<{ roomId?: string; roomCode?: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const myUserId = user?.id || '';
  const myDisplayName = profile?.display_name || profile?.username || 'Oyuncu';
  const myUsername = profile?.username || 'oyuncu';

  const [room, setRoom] = useState<EmojiGuessRoomRecord | null>(null);
  const [players, setPlayers] = useState<EmojiGuessRoomPlayerRecord[]>([]);
  const [narratorSecret, setNarratorSecret] = useState<EmojiGuessNarratorSecretRecord | null>(null);
  const [messages, setMessages] = useState<EmojiGuessMessageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Anlatıcı & Tahminci state
  const [draftEmojis, setDraftEmojis] = useState<string[]>([]);
  const [guessInput, setGuessInput] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [muted, setMuted] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  // Lobi davet & ayar düzenleme
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteResults, setInviteResults] = useState<SearchableProfile[]>([]);
  const [invitedIds, setInvitedIds] = useState<string[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastTurnKeyRef = useRef<string>('');
  const advanceGuardRef = useRef<string>('');

  const joinedPlayers = useMemo(
    () => players.filter((p) => p.status === 'joined'),
    [players]
  );

  const mePlayer = useMemo(
    () => joinedPlayers.find((p) => p.user_id === myUserId) || null,
    [joinedPlayers, myUserId]
  );

  const isHost = Boolean(room && room.host_id === myUserId);
  const isNarrator = Boolean(room && room.phase === 'narrating' && room.current_narrator_id === myUserId);
  const alreadyGuessed = Boolean(room && room.correct_guesser_ids.includes(myUserId));
  const activeCat = getEmojiCategoryMeta(room?.active_category_id);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  // /games/emojiguess/join/:roomCode -> otomatik katılım ve yönlendirme
  useEffect(() => {
    if (!roomCode || roomId) return;
    let active = true;
    setLoading(true);
    joinEmojiGuessRoom({ roomCode })
      .then((joined) => {
        if (active) navigate(`/games/emojiguess/${joined.id}`, { replace: true });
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
  }, [roomCode, roomId, navigate]);

  const reloadRoom = useCallback(async () => {
    if (!roomId || !myUserId) return;
    try {
      const snap = await fetchEmojiGuessSnapshot(roomId, myUserId);
      if (!snap) {
        setError('Oda bulunamadı veya kapatılmış.');
        setLoading(false);
        return;
      }
      setRoom(snap.room);
      setPlayers(snap.players);
      setNarratorSecret(snap.narratorSecret);
      setMessages(snap.messages);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Oda verileri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [roomId, myUserId]);

  // Realtime abonelik & yeniden bağlanma
  useEffect(() => {
    if (!roomId || !myUserId) return;
    setLoading(true);

    void joinEmojiGuessRoom({ roomId })
      .catch(() => {})
      .finally(() => {
        void reloadRoom();
      });

    const unsub = subscribeToEmojiGuessRoom(roomId, myUserId, {
      onStateChange: () => void reloadRoom(),
      onNewMessage: (msg) => {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (msg.kind === 'correct') {
          emojiGuessSound.playCorrect();
        }
      },
    });

    const hb = window.setInterval(() => {
      void heartbeatEmojiGuessRoom(roomId);
    }, 15000);

    return () => {
      window.clearInterval(hb);
      unsub();
    };
  }, [roomId, myUserId, reloadRoom]);

  // Yeni anlatım turunda emoji taslağını sıfırla & ses çal
  useEffect(() => {
    if (!room) return;
    const key = `${room.phase}-${room.current_round}-${room.turn_index}-${room.current_narrator_id || ''}`;
    if (lastTurnKeyRef.current === key) return;
    lastTurnKeyRef.current = key;

    if (room.phase === 'narrating') {
      setDraftEmojis(room.current_emojis || []);
      setGuessInput('');
    } else if (room.phase === 'turn_reveal') {
      emojiGuessSound.playTurnReveal();
    } else if (room.phase === 'finished') {
      emojiGuessSound.playVictory();
    }
  }, [room]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Canlı geri sayım & otomatik tur ilerletme
  useEffect(() => {
    if (!room || !room.turn_ends_at || room.phase === 'lobby' || room.phase === 'finished') {
      setSecondsLeft(0);
      return;
    }

    const tick = () => {
      const diff = Math.max(0, Math.ceil((new Date(room.turn_ends_at!).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);

      if (diff <= 5 && diff > 0 && room.phase === 'narrating') {
        emojiGuessSound.playTick();
      }

      if (diff === 0 && roomId) {
        const gKey = `${room.id}-${room.phase}-${room.current_round}-${room.turn_index}-${room.turn_ends_at}`;
        if (advanceGuardRef.current === gKey) return;
        advanceGuardRef.current = gKey;

        void advanceEmojiGuessTurn(
          roomId,
          room.category_ids,
          room.difficulty,
          room.used_word_ids,
          false
        )
          .then(() => reloadRoom())
          .catch(() => {});
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [room, roomId, reloadRoom]);

  // Arkadaş arama (davet modalı)
  useEffect(() => {
    if (!inviteOpen || !myUserId) return;
    let active = true;
    const t = window.setTimeout(() => {
      searchProfiles(inviteQuery.trim() || 'a', myUserId)
        .then((res) => {
          if (active) setInviteResults(res.filter((p) => p.id !== myUserId).slice(0, 12));
        })
        .catch(() => {});
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [inviteOpen, inviteQuery, myUserId]);

  const getPlayerName = (uid: string | null | undefined): string => {
    if (!uid) return 'Oyuncu';
    const found = players.find((p) => p.user_id === uid);
    return found?.profile?.display_name || found?.profile?.username || 'Oyuncu';
  };

  const getPlayerAvatar = (uid: string | null | undefined): string | null => {
    if (!uid) return null;
    return players.find((p) => p.user_id === uid)?.profile?.avatar_url || null;
  };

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
    const shareUrl = `${window.location.origin}/games/emojiguess/join/${room.room_code}`;
    const text = `😎 Reka'da Emoji Anlat ve Tahmin Et oynuyoruz! Oda kodu: ${room.room_code} — Katıl: ${shareUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Reka – Emoji Anlat & Tahmin', text, url: shareUrl });
        return;
      } catch {
        // fallback clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showNotice('Davet bağlantısı panoya kopyalandı!');
    } catch {
      showNotice(shareUrl);
    }
  };

  const handleSendEmojis = async () => {
    if (!roomId || draftEmojis.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await sendEmojiGuessCombo(roomId, draftEmojis);
      emojiGuessSound.playSendEmojis();
      showNotice('Emojilerin tüm oyunculara gönderildi!');
      await reloadRoom();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Emojiler gönderilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitGuess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId || !guessInput.trim()) return;
    setError(null);
    const text = guessInput.trim();
    setGuessInput('');
    try {
      const res = await submitEmojiGuessAnswer(roomId, text, myDisplayName);
      if (res.status === 'correct') {
        emojiGuessSound.playCorrect();
        showNotice(`🎉 Doğru bildin! (${res.rank}. sıradan +${res.points} puan)`);
        await reloadRoom();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tahmin gönderilemedi.');
    }
  };

  const handleLeave = async () => {
    if (roomId) {
      await leaveEmojiGuessRoom(roomId).catch(() => {});
    }
    navigate('/games');
  };

  if (loading) {
    return (
      <div className="eg-page">
        <div className="eg-shell">
          <div className="eg-card" style={{ padding: 36, textAlign: 'center' }}>
            <div style={{ fontSize: '2.4rem', marginBottom: 8 }}>😎</div>
            <h2 style={{ margin: 0 }}>Emoji Anlat Odası Yükleniyor...</h2>
          </div>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="eg-page">
        <div className="eg-shell">
          <div className="eg-card" style={{ padding: 28, textAlign: 'center' }}>
            <h2>Odaya Erişilemedi</h2>
            <p className="eg-player-sub">{error || 'Oda kapatılmış veya oda kodu geçersiz.'}</p>
            <button type="button" className="eg-btn eg-btn-yellow" onClick={() => navigate('/games')}>
              <ArrowLeft size={16} />
              Oyunlar Merkezine Dön
            </button>
          </div>
        </div>
      </div>
    );
  }

  const sortedPlayers = [...joinedPlayers].sort(
    (a, b) => b.score - a.score || b.correct_guesses - a.correct_guesses || a.seat_index - b.seat_index
  );

  return (
    <div className="eg-page">
      <div className="eg-shell">
        {/* Üst Çubuk */}
        <div className="eg-topbar">
          <button type="button" className="eg-btn eg-btn-sm" onClick={handleLeave}>
            <LogOut size={15} />
            Çıkış
          </button>

          <div className="eg-banner-title">
            <span style={{ fontSize: '1.35rem' }}>😎</span>
            <div>
              <h1>EMOJİ ANLAT & TAHMİN ET</h1>
              <span className="eg-banner-sub">
                Oda Kodu: {room.room_code} · {joinedPlayers.length}/{room.max_players} Gerçek Oyuncu
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="eg-btn eg-btn-sm eg-btn-soft"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                emojiGuessSound.setMuted(next);
              }}
            >
              {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
            <button
              type="button"
              className="eg-btn eg-btn-sm eg-btn-soft"
              onClick={() => setRulesOpen(true)}
            >
              <HelpCircle size={15} />
            </button>
          </div>
        </div>

        {error && <div className="eg-alert eg-alert-error">{error}</div>}
        {notice && <div className="eg-alert eg-alert-success">{notice}</div>}

        {/* Aşama & Süre Göstergesi */}
        <div className="eg-stage-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="eg-badge-pill">
              {room.phase === 'lobby'
                ? 'Bekleme Salonu'
                : room.phase === 'narrating'
                  ? `😎 Anlatıyor: ${getPlayerName(room.current_narrator_id)}`
                  : room.phase === 'turn_reveal'
                    ? '🔔 Tur Özeti'
                    : '🏆 Oyun Sonu'}
            </span>
            {room.current_round > 0 && (
              <span className="eg-badge-pill eg-badge-blue">
                Tur {room.current_round} / {room.total_rounds}
              </span>
            )}
            {room.active_category_id && room.phase !== 'lobby' && (
              <span className="eg-badge-pill eg-badge-green">
                {activeCat.emoji} {activeCat.name}
              </span>
            )}
          </div>

          {room.phase !== 'lobby' && room.phase !== 'finished' && (
            <div className={`eg-timer-pill ${secondsLeft <= 8 ? 'urgent' : ''}`}>
              <Clock size={16} />
              <span>{secondsLeft} sn</span>
            </div>
          )}
        </div>

        {/* ================================================================
            BEKLEME SALONU (LOBİ)
           ================================================================ */}
        {room.phase === 'lobby' ? (
          <div className="eg-create-grid">
            <div className="eg-card">
              <div className="eg-card-header">
                <h2>🔑 Oda Kodu & Davet</h2>
                <span className="eg-badge-pill">
                  {room.visibility === 'public' ? 'Herkese Açık' : 'Özel Oda'}
                </span>
              </div>
              <div className="eg-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="eg-code-box">
                  <div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#52658c' }}>ODA KODU</div>
                    <div className="eg-code-value">{room.room_code}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="eg-btn eg-btn-sm eg-btn-yellow" onClick={handleCopyCode}>
                      <Copy size={14} />
                      Kopyala
                    </button>
                    <button type="button" className="eg-btn eg-btn-sm eg-btn-blue" onClick={handleShareLink}>
                      <Share2 size={14} />
                      Paylaş
                    </button>
                  </div>
                </div>

                <button type="button" className="eg-btn eg-btn-blue" onClick={() => setInviteOpen(true)}>
                  <UserPlus size={16} />
                  Reka Arkadaşı Davet Et
                </button>

                <div className="eg-rule-box">
                  <h4>⚙️ Oda Ayarları</h4>
                  <p>• Kapasite: <strong>{joinedPlayers.length}/{room.max_players}</strong> gerçek oyuncu</p>
                  <p>• Anlatım Süresi: <strong>{room.turn_seconds} sn</strong> · Tur: <strong>{room.total_rounds}</strong></p>
                  <p>
                    • Zorluk: <strong>
                      {room.difficulty === 'all'
                        ? 'Karışık (%50/%35/%15)'
                        : room.difficulty === 'easy'
                          ? 'Kolay'
                          : room.difficulty === 'medium'
                            ? 'Orta'
                            : 'Zor'}
                    </strong>
                    {room.target_score > 0 ? ` · Hedef: ${room.target_score} puan` : ''}
                  </p>
                  <p>• Seçili Kategoriler: <strong>{room.category_ids.length} konu</strong></p>
                </div>

                {isHost && (
                  <button type="button" className="eg-btn eg-btn-soft" onClick={() => setSettingsOpen(true)}>
                    <Settings size={16} />
                    Oda Ayarlarını Düzenle
                  </button>
                )}
              </div>
            </div>

            <div className="eg-card">
              <div className="eg-card-header">
                <h2>
                  <Users size={17} />
                  Anlatım Sırası & Oyuncular ({joinedPlayers.length}/{room.max_players})
                </h2>
                <span className="eg-badge-pill">En az 2 gerçek oyuncu</span>
              </div>
              <div className="eg-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="eg-alert eg-alert-info">
                  🎭 Oyuncular aşağıdaki sırayla gerçek anlatıcı olacak: her oyuncu gizli kelimeyi kendi
                  seçtiği emojilerle anlatır, diğerleri tahmin eder!
                </div>

                <div className="eg-player-list">
                  {joinedPlayers.map((p, idx) => (
                    <div key={p.user_id} className="eg-player-row">
                      <span className="eg-badge-pill eg-badge-blue" style={{ padding: '2px 8px' }}>
                        {idx + 1}. Sıra
                      </span>
                      <RekaAvatar
                        src={p.profile?.avatar_url}
                        displayName={p.profile?.display_name || 'Oyuncu'}
                        size={38}
                      />
                      <div className="eg-player-meta">
                        <div className="eg-player-name">
                          {p.profile?.display_name || 'Oyuncu'}
                          {p.user_id === room.host_id && <Crown size={14} color="#f59f00" />}
                          {p.user_id === myUserId && ' (Sen)'}
                        </div>
                        <div className="eg-player-sub">@{p.profile?.username || 'oyuncu'}</div>
                      </div>
                      <span
                        className={`eg-badge-pill ${
                          p.is_ready || p.user_id === room.host_id ? 'eg-badge-green' : ''
                        }`}
                      >
                        {p.user_id === room.host_id ? 'Oda Sahibi' : p.is_ready ? '✓ Hazır' : 'Bekliyor'}
                      </span>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {!isHost && mePlayer && (
                    <button
                      type="button"
                      className={`eg-btn ${mePlayer.is_ready ? 'eg-btn-soft' : 'eg-btn-success'}`}
                      style={{ flex: 1 }}
                      onClick={async () => {
                        if (!roomId) return;
                        await setEmojiGuessReady(roomId, !mePlayer.is_ready);
                        await reloadRoom();
                      }}
                    >
                      <Check size={16} />
                      {mePlayer.is_ready ? 'Hazır İptal' : 'Hazırım!'}
                    </button>
                  )}

                  {isHost && (
                    <button
                      type="button"
                      className="eg-btn eg-btn-yellow"
                      style={{ flex: 1, padding: '13px 16px', fontSize: '1rem' }}
                      disabled={busy || joinedPlayers.length < 2}
                      onClick={async () => {
                        if (!roomId) return;
                        setBusy(true);
                        setError(null);
                        try {
                          await startEmojiGuessGame(
                            roomId,
                            room.category_ids,
                            room.difficulty,
                            room.used_word_ids
                          );
                          await reloadRoom();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Oyun başlatılamadı.');
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <Play size={18} />
                      {joinedPlayers.length < 2
                        ? 'Başlatmak için en az 1 arkadaş daha katılmalı'
                        : busy
                          ? 'Oyun Başlatılıyor...'
                          : 'Oyunu Başlat!'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : room.phase === 'finished' ? (
          /* ================================================================
             OYUN SONU PODYUMU & İSTATİSTİKLER
             ================================================================ */
          <div className="eg-card">
            <div
              style={{
                background: 'linear-gradient(135deg, #0f2454 0%, #1d6df2 100%)',
                color: '#ffffff',
                padding: '24px 18px',
                textAlign: 'center',
                borderBottom: '3px solid #0f2454',
              }}
            >
              <span className="eg-badge-pill">🏆 OYUN TAMAMLANDI!</span>
              <h2 style={{ margin: '10px 0 4px', color: '#ffffff', fontSize: '1.5rem' }}>
                Şampiyonlar Podyumu
              </h2>

              <div className="eg-podium-grid">
                {sortedPlayers.slice(0, 3).map((p, idx) => (
                  <div key={p.user_id} className={`eg-podium-card ${idx === 0 ? 'first' : ''}`}>
                    <span style={{ fontSize: '1.7rem' }}>
                      {idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}
                    </span>
                    <RekaAvatar
                      src={p.profile?.avatar_url}
                      displayName={p.profile?.display_name || 'Oyuncu'}
                      size={54}
                    />
                    <strong style={{ fontSize: '1rem' }}>{p.profile?.display_name || 'Oyuncu'}</strong>
                    <span className="eg-badge-pill eg-badge-blue">{p.score} Puan</span>
                    <span className="eg-player-sub">
                      ✅ {p.correct_guesses} doğru · 😎 {p.narrated_count} anlatım
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="eg-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Tüm Oyuncu İstatistikleri */}
              <div className="eg-rule-box">
                <h4>📊 Tüm Sıralama & Başarı İstatistikleri</h4>
                <div className="eg-player-list" style={{ marginTop: 8 }}>
                  {sortedPlayers.map((p, idx) => (
                    <div key={p.user_id} className="eg-player-row">
                      <strong style={{ width: 24 }}>{idx + 1}.</strong>
                      <RekaAvatar
                        src={p.profile?.avatar_url}
                        displayName={p.profile?.display_name || 'Oyuncu'}
                        size={34}
                      />
                      <div className="eg-player-meta">
                        <div className="eg-player-name">{p.profile?.display_name || 'Oyuncu'}</div>
                        <div className="eg-player-sub">
                          ✅ {p.correct_guesses} doğru tahmin · 😎 {p.narrated_count} kez anlattı
                        </div>
                      </div>
                      <strong>{p.score} puan</strong>
                    </div>
                  ))}
                </div>
              </div>

              {/* Anlatılan Kelimeler & Emoji Kombinasyonları */}
              {room.turn_history_json.length > 0 && (
                <div className="eg-rule-box">
                  <h4>😎 Anlatılan Tüm Kelimeler</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8, marginTop: 8 }}>
                    {room.turn_history_json.map((item, i) => (
                      <div
                        key={i}
                        style={{
                          background: '#ffffff',
                          border: '2px solid #bfdbfe',
                          borderRadius: 13,
                          padding: 10,
                        }}
                      >
                        <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#52658c' }}>
                          {item.round}. Tur · {item.narratorName}
                        </div>
                        <div style={{ fontSize: '1.35rem', margin: '4px 0' }}>
                          {item.emojis?.length ? item.emojis.join(' ') : '—'}
                        </div>
                        <strong style={{ fontSize: '0.92rem', color: '#0f2454' }}>{item.word}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {isHost && (
                  <button
                    type="button"
                    className="eg-btn eg-btn-yellow"
                    style={{ flex: 1 }}
                    disabled={busy}
                    onClick={async () => {
                      if (!roomId) return;
                      setBusy(true);
                      try {
                        await restartEmojiGuessMatch(roomId);
                        await reloadRoom();
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <RefreshCw size={16} />
                    Tekrar Oyna
                  </button>
                )}
                <button type="button" className="eg-btn eg-btn-soft" onClick={handleLeave}>
                  Oyunlar Merkezine Dön
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ================================================================
             OYUN İÇİ 3 SÜTUNLU ALAN (OYUNCULAR · EMOJİ SAHNESİ · TAHMİN SOHBETİ)
             ================================================================ */
          <div className="eg-match-layout">
            {/* Sol: Oyuncular & Puanlar */}
            <div className="eg-card">
              <div className="eg-card-header">
                <h3>🏆 Oyuncular</h3>
              </div>
              <div className="eg-card-body" style={{ padding: 11 }}>
                <div className="eg-player-list">
                  {sortedPlayers.map((p) => {
                    const pIsNarrator = p.user_id === room.current_narrator_id;
                    const pIsCorrect = room.correct_guesser_ids.includes(p.user_id);
                    return (
                      <div
                        key={p.user_id}
                        className={`eg-player-row ${
                          pIsNarrator ? 'is-narrator' : pIsCorrect ? 'is-correct' : ''
                        }`}
                      >
                        <RekaAvatar
                          src={p.profile?.avatar_url}
                          displayName={p.profile?.display_name || 'Oyuncu'}
                          size={35}
                        />
                        <div className="eg-player-meta">
                          <div className="eg-player-name">
                            {p.profile?.display_name || 'Oyuncu'}
                            {p.user_id === myUserId && ' (Sen)'}
                          </div>
                          <div className="eg-player-sub">
                            {pIsNarrator
                              ? '😎 Emojilerle anlatıyor'
                              : pIsCorrect
                                ? '✅ Doğru bildi!'
                                : `${p.correct_guesses} doğru`}
                          </div>
                        </div>
                        <strong>{p.score}</strong>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Orta: Anlatıcı Ekranı VEYA Tahminci Büyük Emoji Ekranı VEYA Tur Özeti */}
            <div className="eg-card">
              {room.phase === 'turn_reveal' && room.last_turn_summary ? (
                <>
                  <div className="eg-card-header">
                    <h2>🔔 Tur Bitti — Cevap Açıklandı!</h2>
                    {isHost && (
                      <button
                        type="button"
                        className="eg-btn eg-btn-sm eg-btn-yellow"
                        onClick={async () => {
                          if (!roomId) return;
                          await advanceEmojiGuessTurn(
                            roomId,
                            room.category_ids,
                            room.difficulty,
                            room.used_word_ids,
                            true
                          );
                          await reloadRoom();
                        }}
                      >
                        Sonraki Sıra →
                      </button>
                    )}
                  </div>
                  <div className="eg-card-body" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div className="eg-secret-word-box" style={{ marginBottom: 0 }}>
                      <span className="eg-badge-pill">GİZLİ KELİME</span>
                      <div className="eg-secret-word-value">{room.last_turn_summary.word}</div>
                      <div style={{ fontSize: '2rem', marginTop: 8 }}>
                        {room.last_turn_summary.emojis?.length
                          ? room.last_turn_summary.emojis.join(' ')
                          : 'Emoji gönderilmedi'}
                      </div>
                    </div>

                    <div className="eg-rule-box" style={{ textAlign: 'left' }}>
                      <h4>✅ Doğru Tahmin Edenler</h4>
                      {room.last_turn_summary.correctGuessers.length === 0 ? (
                        <p>Kimse doğru tahmin edemedi — anlatıcı 0 puan aldı.</p>
                      ) : (
                        <ul>
                          {room.last_turn_summary.correctGuessers.map((g) => (
                            <li key={g.userId}>
                              <strong>{g.rank}. {g.name}:</strong> +{g.points} puan
                            </li>
                          ))}
                        </ul>
                      )}
                      <p style={{ marginTop: 8 }}>
                        <strong>Anlatıcı ({room.last_turn_summary.narratorName}):</strong>{' '}
                        +{room.last_turn_summary.narratorPoints} puan
                      </p>
                    </div>
                  </div>
                </>
              ) : isNarrator ? (
                /* ANLATICI EKRANI (Gizli Kelime + 12 Kategorili Emoji Seçme Paneli) */
                <>
                  <div className="eg-card-header">
                    <h2>😎 SENİN SIRAN! Emojilerle Anlat</h2>
                    <span className="eg-badge-pill">Yazı Yasak · Sadece Emoji</span>
                  </div>
                  <div className="eg-card-body">
                    <div className="eg-secret-word-box">
                      <span className="eg-badge-pill">
                        {activeCat.emoji} {activeCat.name} · GİZLİ KELİMEN
                      </span>
                      <div className="eg-secret-word-value">
                        {narratorSecret?.secret_word || 'Yükleniyor...'}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#dbeafe', fontWeight: 700 }}>
                        Bu kelimeyi sadece sen görebilirsin! Aşağıdan emojileri seç, sırala ve gönder.
                      </div>
                    </div>

                    <EmojiPickerPanel
                      selectedEmojis={draftEmojis}
                      onChange={setDraftEmojis}
                      onSend={handleSendEmojis}
                      sending={busy}
                      hasSentBefore={room.current_emojis.length > 0}
                    />
                  </div>
                </>
              ) : (
                /* TAHMİN EDENLERİN EKRANI (Büyük Merkezi Emoji Kombinasyonu) */
                <>
                  <div className="eg-card-header">
                    <h2>🔍 Emojilerden Kelimeyi Tahmin Et!</h2>
                    <span className="eg-badge-pill">
                      {room.correct_guesser_ids.length} kişi bildi
                    </span>
                  </div>
                  <div className="eg-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <RekaAvatar
                        src={getPlayerAvatar(room.current_narrator_id)}
                        displayName={getPlayerName(room.current_narrator_id)}
                        size={44}
                      />
                      <div>
                        <strong style={{ fontSize: '0.96rem', display: 'block' }}>
                          {getPlayerName(room.current_narrator_id)} anlatıyor
                        </strong>
                        <span className="eg-player-sub">
                          Kategori: {activeCat.emoji} {activeCat.name}
                        </span>
                      </div>
                    </div>

                    <div className="eg-combo-stage">
                      {room.current_emojis.length === 0 ? (
                        <>
                          <div style={{ fontSize: '2.6rem' }}>⏳</div>
                          <strong style={{ fontSize: '1.05rem' }}>
                            {getPlayerName(room.current_narrator_id)} emojilerini seçiyor...
                          </strong>
                          <span className="eg-player-sub">
                            Anlatıcı emojilerini gönderdiği anda burada kocaman görünecek!
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="eg-badge-pill eg-badge-blue">
                            EMOJİ İPUCU ({room.current_emojis.length} Emoji)
                          </span>
                          <div className="eg-combo-emojis">
                            {room.current_emojis.map((em, idx) => (
                              <span key={`${em}-${idx}`} className="eg-combo-emoji-tile">
                                {em}
                              </span>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    {alreadyGuessed ? (
                      <div className="eg-alert eg-alert-success">
                        🎉 Tebrikler, doğru bildin! Diğer oyuncuların tahmin etmesini beklerken cevabı
                        sızdırma.
                      </div>
                    ) : (
                      <form onSubmit={handleSubmitGuess} style={{ display: 'flex', gap: 8 }}>
                        <input
                          type="text"
                          className="eg-input"
                          placeholder="Tahminini buraya yaz ve Enter'a bas..."
                          value={guessInput}
                          maxLength={120}
                          onChange={(e) => setGuessInput(e.target.value)}
                          autoFocus
                        />
                        <button type="submit" className="eg-btn eg-btn-yellow">
                          <Send size={16} />
                          Tahmin Et
                        </button>
                      </form>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Sağ: Gerçek Zamanlı Tahmin & Sohbet Akışı */}
            <div className="eg-card">
              <div className="eg-card-header">
                <h3>💬 Tahminler & Bildirimler</h3>
              </div>
              <div className="eg-chat-box">
                <div className="eg-chat-feed">
                  {messages.map((m) => (
                    <div key={m.id} className={`eg-chat-msg ${m.kind}`}>
                      {m.kind !== 'system' && m.kind !== 'correct' && (
                        <strong style={{ marginRight: 6, color: '#1e40af' }}>{m.sender_name}:</strong>
                      )}
                      <span>{m.body}</span>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>

                {isNarrator ? (
                  <div
                    style={{
                      padding: 11,
                      borderTop: '2px solid #dbeafe',
                      background: '#eff6ff',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      color: '#1e40af',
                      textAlign: 'center',
                    }}
                  >
                    🤫 Anlatıcı yazı yazamaz — yalnızca soldaki emoji panelini kullan!
                  </div>
                ) : (
                  <form className="eg-chat-form" onSubmit={handleSubmitGuess}>
                    <input
                      type="text"
                      className="eg-input"
                      style={{ padding: '8px 11px', fontSize: '0.84rem' }}
                      placeholder={
                        alreadyGuessed
                          ? 'Sohbet et (cevabı yazma)...'
                          : 'Tahminini yaz...'
                      }
                      value={guessInput}
                      maxLength={120}
                      onChange={(e) => setGuessInput(e.target.value)}
                    />
                    <button type="submit" className="eg-btn eg-btn-sm eg-btn-blue">
                      <Send size={14} />
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Arkadaş Davet Modalı */}
      {inviteOpen && (
        <div className="eg-modal-backdrop" onClick={() => setInviteOpen(false)}>
          <div className="eg-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="eg-modal-header">
              <div>
                <span className="eg-badge-pill">REKA ARKADAŞ DAVETİ</span>
                <h3>Odaya Arkadaş Davet Et</h3>
              </div>
              <button type="button" className="eg-icon-close" onClick={() => setInviteOpen(false)}>
                ✕
              </button>
            </div>
            <div className="eg-modal-body">
              <input
                type="text"
                className="eg-input"
                placeholder="Reka kullanıcı adı veya isim ara..."
                value={inviteQuery}
                onChange={(e) => setInviteQuery(e.target.value)}
              />
              <div className="eg-player-list">
                {inviteResults.map((p) => {
                  const sent = invitedIds.includes(p.id);
                  return (
                    <div key={p.id} className="eg-player-row">
                      <RekaAvatar
                        src={resolveAvatarUrl(p)}
                        displayName={p.display_name || p.username}
                        size={36}
                      />
                      <div className="eg-player-meta">
                        <div className="eg-player-name">{p.display_name || p.username}</div>
                        <div className="eg-player-sub">@{p.username}</div>
                      </div>
                      <button
                        type="button"
                        className={`eg-btn eg-btn-sm ${sent ? 'eg-btn-soft' : 'eg-btn-yellow'}`}
                        disabled={sent}
                        onClick={async () => {
                          if (!roomId) return;
                          await invitePlayerToEmojiGuessRoom(
                            roomId,
                            room.room_code,
                            p.id,
                            myUserId,
                            myDisplayName,
                            myUsername,
                            room.category_ids.length,
                            room.max_players
                          );
                          setInvitedIds((prev) => [...prev, p.id]);
                          showNotice(`${p.display_name || p.username} odaya davet edildi!`);
                        }}
                      >
                        {sent ? 'Davet Edildi' : 'Davet Et'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Oda Sahibi Canlı Ayar Modalı */}
      {settingsOpen && isHost && room.phase === 'lobby' && (
        <EmojiLobbySettingsModal
          room={room}
          onClose={() => setSettingsOpen(false)}
          onSave={async (partial) => {
            if (!roomId) return;
            await updateEmojiGuessSettings(roomId, partial);
            await reloadRoom();
            setSettingsOpen(false);
            showNotice('Oda ayarları güncellendi!');
          }}
        />
      )}

      <EmojiGuessRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}

function EmojiLobbySettingsModal({
  room,
  onClose,
  onSave,
}: {
  room: EmojiGuessRoomRecord;
  onClose: () => void;
  onSave: (partial: Partial<EmojiGuessRoomSettings>) => Promise<void>;
}) {
  const [turnSeconds, setTurnSeconds] = useState<number>(room.turn_seconds);
  const [totalRounds, setTotalRounds] = useState<number>(room.total_rounds);
  const [difficulty, setDifficulty] = useState<EmojiGuessDifficultyFilter>(room.difficulty);
  const [targetScore, setTargetScore] = useState<number>(room.target_score);
  const [selectedCats, setSelectedCats] = useState<string[]>(room.category_ids);
  const [saving, setSaving] = useState(false);

  return (
    <div className="eg-modal-backdrop" onClick={onClose}>
      <div className="eg-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="eg-modal-header">
          <div>
            <span className="eg-badge-pill">ODA SAHİBİ AYARLARI</span>
            <h3>Oda Ayarlarını Güncelle</h3>
          </div>
          <button type="button" className="eg-icon-close" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="eg-modal-body">
          <div className="eg-field" style={{ marginTop: 0 }}>
            <label>Anlatım Süresi</label>
            <div className="eg-chip-row">
              {EMOJI_TURN_SECONDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`eg-chip ${turnSeconds === s ? 'active' : ''}`}
                  onClick={() => setTurnSeconds(s)}
                >
                  {s} sn
                </button>
              ))}
            </div>
          </div>

          <div className="eg-field">
            <label>Tur Sayısı & Hedef Puan</label>
            <div className="eg-chip-row">
              {EMOJI_TOTAL_ROUNDS.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`eg-chip ${totalRounds === r ? 'active' : ''}`}
                  onClick={() => setTotalRounds(r)}
                >
                  {r} Tur
                </button>
              ))}
            </div>
            <div className="eg-chip-row">
              {EMOJI_TARGET_SCORES.map((sc) => (
                <button
                  key={sc}
                  type="button"
                  className={`eg-chip ${targetScore === sc ? 'active' : ''}`}
                  onClick={() => setTargetScore(sc)}
                >
                  {sc === 0 ? 'Sınırsız' : `${sc} Puan`}
                </button>
              ))}
            </div>
          </div>

          <div className="eg-field">
            <label>Zorluk</label>
            <div className="eg-chip-row">
              {(
                [
                  ['all', 'Karışık'],
                  ['easy', 'Kolay'],
                  ['medium', 'Orta'],
                  ['hard', 'Zor'],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  className={`eg-chip ${difficulty === val ? 'active' : ''}`}
                  onClick={() => setDifficulty(val)}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="eg-field">
            <label>
              <span>Kategoriler ({selectedCats.length} seçili)</span>
              <span style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="eg-chip"
                  onClick={() => setSelectedCats(EMOJI_CATEGORIES_META.map((c) => c.id))}
                >
                  Tümü
                </button>
                <button type="button" className="eg-chip" onClick={() => setSelectedCats([])}>
                  Temizle
                </button>
              </span>
            </label>
            <div className="eg-chip-row" style={{ maxHeight: 160, overflowY: 'auto' }}>
              {EMOJI_CATEGORIES_META.map((c) => {
                const active = selectedCats.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`eg-chip ${active ? 'active' : ''}`}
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
        <div className="eg-modal-footer">
          <button type="button" className="eg-btn eg-btn-sm" onClick={onClose}>
            İptal
          </button>
          <button
            type="button"
            className="eg-btn eg-btn-sm eg-btn-yellow"
            disabled={saving || selectedCats.length === 0}
            onClick={async () => {
              setSaving(true);
              try {
                await onSave({
                  turnSeconds: turnSeconds as EmojiGuessRoomSettings['turnSeconds'],
                  totalRounds: totalRounds as EmojiGuessRoomSettings['totalRounds'],
                  difficulty,
                  targetScore: targetScore as EmojiGuessRoomSettings['targetScore'],
                  categoryIds: selectedCats,
                });
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </div>
      </div>
    </div>
  );
}
