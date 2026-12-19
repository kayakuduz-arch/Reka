import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Compass,
  Crown,
  Eye,
  Flag,
  Handshake,
  Home,
  Loader2,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Share2,
  SlidersHorizontal,
  Smile,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import {
  ChessCanvas3D,
  type ChessCanvas3DHandle,
  type ChessVisualMoveAnim,
} from '../games/chess/ChessCanvas3D';
import {
  applyChessMove,
  formatChessClockMs,
  formatChessEndReason,
  getLegalMovesForFen,
  getPositionKeyFromFen,
  INITIAL_CHESS_FEN,
  isKingInCheck,
  isPromotionMove,
  parseFen,
} from '../games/chess/chessEngine';
import {
  chessSound,
  loadChessSettings,
  saveChessSettings,
} from '../games/chess/chessSoundEngine';
import type {
  ChessChatBubbleEvent,
  ChessColor,
  ChessEndReason,
  ChessMatchRecord,
  ChessMoveRecord,
  ChessPromotionPiece,
  ChessSettings,
} from '../games/chess/types';
import {
  checkChessTimeoutServer,
  createChessClientMoveId,
  fetchChessMatch,
  fetchChessMoves,
  formatChessErrorMessage,
  makeChessMoveServer,
  offerOrRespondChessDraw,
  requestChessRematch,
  resignOrClaimChessDisconnect,
  respondChessInvite,
  sendChessHeartbeat,
  subscribeToChessMatch,
  type ChessMatchSubscription,
} from '../services/chessService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import { resolveAvatarUrl } from '../utils/socialUtils';

const QUICK_EMOJIS = ['👏', '🔥', '😮', '🤔', '🤝', '👑'];
const RECONNECT_GRACE_SEC = 45;

const PROMO_OPTIONS: Array<{ piece: ChessPromotionPiece; label: string; whiteGlyph: string; blackGlyph: string }> = [
  { piece: 'q', label: 'Vezir', whiteGlyph: '♕', blackGlyph: '♛' },
  { piece: 'r', label: 'Kale', whiteGlyph: '♖', blackGlyph: '♜' },
  { piece: 'b', label: 'Fil', whiteGlyph: '♗', blackGlyph: '♝' },
  { piece: 'n', label: 'At', whiteGlyph: '♘', blackGlyph: '♞' },
];

export function ChessMatchScreen() {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const isPractice = !matchId || matchId === 'practice';
  const canvasRef = useRef<ChessCanvas3DHandle | null>(null);
  const subRef = useRef<ChessMatchSubscription | null>(null);
  const serverOffsetMsRef = useRef(0);
  const timeoutCheckingRef = useRef(false);

  const [settings, setSettings] = useState<ChessSettings>(() => loadChessSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [sceneReady, setSceneReady] = useState(false);
  const [loadingMatch, setLoadingMatch] = useState(!isPractice);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);

  // Canlı 1v1 / İzleyici Durumu
  const [match, setMatch] = useState<ChessMatchRecord | null>(null);
  const [moves, setMoves] = useState<ChessMoveRecord[]>([]);
  const [submittingMove, setSubmittingMove] = useState(false);

  // Serbest Tahta / Antrenman Durumu
  const [practiceFenHistory, setPracticeFenHistory] = useState<string[]>([INITIAL_CHESS_FEN]);
  const [practiceSans, setPracticeSans] = useState<string[]>([]);
  const [practicePosCounts, setPracticePosCounts] = useState<Record<string, number>>({
    [getPositionKeyFromFen(INITIAL_CHESS_FEN)]: 1,
  });
  const [practiceLastFrom, setPracticeLastFrom] = useState<string | null>(null);
  const [practiceLastTo, setPracticeLastTo] = useState<string | null>(null);
  const [practicePerspective, setPracticePerspective] = useState<ChessColor>('w');
  const [practiceEnd, setPracticeEnd] = useState<{
    reason: ChessEndReason;
    winnerColor: ChessColor | null;
  } | null>(null);

  // Seçim, Terfi, Animasyon ve Replay (Tekrar İzleme)
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: string; to: string } | null>(null);
  const [lastAnimMove, setLastAnimMove] = useState<ChessVisualMoveAnim | null>(null);
  const [replayPly, setReplayPly] = useState<number | null>(null); // null -> canlı tahta
  const [movesDrawerOpen, setMovesDrawerOpen] = useState(false);

  // Canlı Saat & Bağlantı Takibi
  const [displayWhiteMs, setDisplayWhiteMs] = useState(300_000);
  const [displayBlackMs, setDisplayBlackMs] = useState(300_000);
  const [opponentOfflineSec, setOpponentOfflineSec] = useState(0);

  // Emoji & Kısa Sohbet
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatEvents, setChatEvents] = useState<ChessChatBubbleEvent[]>([]);
  const [floatingEmoji, setFloatingEmoji] = useState<{ id: string; emoji: string; who: string } | null>(null);

  // Onay & Maç Sonu Eylemleri
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [rematchBusy, setRematchBusy] = useState(false);
  const [sharingResult, setSharingResult] = useState(false);

  useEffect(() => {
    chessSound.configure(settings);
    saveChessSettings(settings);
  }, [settings]);

  const showToast = useCallback((msg: string, ms = 3000) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, ms);
  }, []);

  // Oyuncu rolü: Beyaz / Siyah / İzleyici
  const myId = user?.id || 'practice-me';
  const myRole: 'w' | 'b' | 'spectator' = isPractice
    ? practicePerspective
    : match
      ? match.white_player_id === myId
        ? 'w'
        : match.black_player_id === myId
          ? 'b'
          : 'spectator'
      : 'w';

  const isSpectator = !isPractice && myRole === 'spectator';
  const boardPerspective: ChessColor = isPractice
    ? practicePerspective
    : myRole === 'b'
      ? 'b'
      : 'w';

  const liveFen = isPractice
    ? practiceFenHistory[practiceFenHistory.length - 1] || INITIAL_CHESS_FEN
    : match?.fen || INITIAL_CHESS_FEN;

  const displayedFen = useMemo(() => {
    if (replayPly === null) return liveFen;
    if (isPractice) {
      return practiceFenHistory[Math.max(0, Math.min(practiceFenHistory.length - 1, replayPly))] || liveFen;
    }
    if (replayPly <= 0) return INITIAL_CHESS_FEN;
    return moves[replayPly - 1]?.fen_after || liveFen;
  }, [replayPly, liveFen, isPractice, practiceFenHistory, moves]);

  const parsedBoard = useMemo(() => parseFen(displayedFen), [displayedFen]);
  const checkedColor: ChessColor | null = useMemo(() => {
    if (isKingInCheck(parsedBoard.board, 'w')) return 'w';
    if (isKingInCheck(parsedBoard.board, 'b')) return 'b';
    return null;
  }, [parsedBoard]);

  const isMyTurn = isPractice
    ? !practiceEnd
    : Boolean(
        match &&
          match.status === 'active' &&
          !isSpectator &&
          match.current_turn_user_id === myId &&
          replayPly === null
      );

  const legalMovesForSelected = useMemo(() => {
    if (!selectedSquare || !isMyTurn || replayPly !== null) return [];
    return getLegalMovesForFen(displayedFen, selectedSquare);
  }, [selectedSquare, isMyTurn, replayPly, displayedFen]);

  // Canlı Maç ve Hamle Geçmişi Yükleme
  const loadMatchData = useCallback(async () => {
    if (isPractice || !matchId) return;
    setLoadingMatch(true);
    setFatalError(null);
    try {
      const [m, mvList] = await Promise.all([
        fetchChessMatch(matchId),
        fetchChessMoves(matchId),
      ]);
      if (!m) {
        setFatalError('Bu satranç maç odası bulunamadı veya sona erdi.');
        return;
      }
      setMatch(m);
      setMoves(mvList);
      setDisplayWhiteMs(m.white_time_ms);
      setDisplayBlackMs(m.black_time_ms);
      if (m.status === 'active' && m.time_control_seconds > 0) {
        void checkChessTimeoutServer(m.id)
          .then((res) => {
            serverOffsetMsRef.current = res.serverTimeMs - Date.now();
            setMatch(res.match);
          })
          .catch(() => {});
      }
    } catch (err) {
      setFatalError(formatChessErrorMessage(err));
    } finally {
      setLoadingMatch(false);
    }
  }, [isPractice, matchId]);

  useEffect(() => {
    void loadMatchData();
  }, [loadMatchData]);

  // Realtime Abonelik + Bağlantı Nabzı + Arka Plandan Dönüşte Süre/Tahta Senkronu
  useEffect(() => {
    if (isPractice || !matchId || !user) return;

    const sub = subscribeToChessMatch(matchId, {
      onConnectionStatus: (ok) => {
        setConnected(ok);
        if (ok) {
          void Promise.all([fetchChessMatch(matchId), fetchChessMoves(matchId)])
            .then(([fresh, mvList]) => {
              if (fresh) setMatch(fresh);
              setMoves(mvList);
            })
            .catch(() => {});
        }
      },
      onMatchUpdated: (updated) => {
        setMatch((prev) => {
          if (updated.rematch_match_id && updated.rematch_match_id !== matchId) {
            navigate(`/games/chess/${updated.rematch_match_id}`, { replace: true });
          }
          if (prev?.status !== 'finished' && updated.status === 'finished') {
            const res =
              updated.winner_id === null
                ? 'draw'
                : updated.winner_id === user.id
                  ? 'win'
                  : 'loss';
            chessSound.playGameEnd(res);
          }
          return updated;
        });
      },
      onMoveInserted: (mv) => {
        setMoves((prev) => {
          if (prev.some((x) => x.id === mv.id || x.ply === mv.ply)) return prev;
          return [...prev, mv].sort((a, b) => a.ply - b.ply);
        });
        const movedColor: ChessColor = mv.ply % 2 === 1 ? 'w' : 'b';
        const isCastleK = mv.san.startsWith('O-O') && !mv.san.startsWith('O-O-O');
        const isCastleQ = mv.san.startsWith('O-O-O');
        setLastAnimMove({
          key: mv.id,
          from: mv.from_square,
          to: mv.to_square,
          piece: mv.piece,
          color: movedColor,
          captured: mv.captured_piece,
          isCastleKingSide: isCastleK,
          isCastleQueenSide: isCastleQ,
        });
        if (mv.is_check) chessSound.playCheck();
        else if (isCastleK || isCastleQ) chessSound.playCastle();
        else if (mv.captured_piece) chessSound.playCapture();
        else chessSound.playMove();
      },
      onChatEvent: (ev) => {
        setChatEvents((prev) => [...prev.slice(-39), ev]);
        if (ev.kind === 'emoji') {
          setFloatingEmoji({ id: ev.id, emoji: ev.content, who: ev.username });
          window.setTimeout(() => {
            setFloatingEmoji((p) => (p?.id === ev.id ? null : p));
          }, 2200);
        }
      },
    });
    subRef.current = sub;

    // İlk nabız + sunucu saati ofseti
    void sendChessHeartbeat(matchId)
      .then((serverMs) => {
        serverOffsetMsRef.current = serverMs - Date.now();
      })
      .catch(() => {});

    const hbTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void sendChessHeartbeat(matchId)
          .then((serverMs) => {
            serverOffsetMsRef.current = serverMs - Date.now();
          })
          .catch(() => {});
      }
    }, 10_000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        // Arka plandan dönünce sunucu saatinden süre ve tahtayı anında yenile!
        void checkChessTimeoutServer(matchId)
          .then((res) => {
            serverOffsetMsRef.current = res.serverTimeMs - Date.now();
            setMatch(res.match);
          })
          .catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(hbTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      sub.unsubscribe();
      subRef.current = null;
    };
  }, [isPractice, matchId, user, navigate]);

  // Sunucu saatine kilitli canlı satranç saatleri + süre bitiminde otomatik sunucu teyidi
  useEffect(() => {
    if (isPractice || !match) return;
    if (match.status !== 'active') {
      setDisplayWhiteMs(match.white_time_ms);
      setDisplayBlackMs(match.black_time_ms);
      setOpponentOfflineSec(0);
      return;
    }

    const tick = () => {
      const estServerNow = Date.now() + serverOffsetMsRef.current;

      if (match.time_control_seconds > 0 && match.turn_started_at) {
        const startedMs = Date.parse(match.turn_started_at);
        const elapsed = Number.isFinite(startedMs) ? Math.max(0, estServerNow - startedMs) : 0;
        const wRem =
          match.turn_color === 'w'
            ? Math.max(0, match.white_time_ms - elapsed)
            : match.white_time_ms;
        const bRem =
          match.turn_color === 'b'
            ? Math.max(0, match.black_time_ms - elapsed)
            : match.black_time_ms;

        setDisplayWhiteMs(wRem);
        setDisplayBlackMs(bRem);

        // Süre 0'a düştüyse sunucuya doğrulat (cihaz saatine güvenmeden!)
        if ((wRem <= 0 || bRem <= 0) && !timeoutCheckingRef.current) {
          timeoutCheckingRef.current = true;
          void checkChessTimeoutServer(match.id)
            .then((res) => {
              serverOffsetMsRef.current = res.serverTimeMs - Date.now();
              setMatch(res.match);
            })
            .catch(() => {})
            .finally(() => {
              window.setTimeout(() => {
                timeoutCheckingRef.current = false;
              }, 1500);
            });
        }
      } else {
        setDisplayWhiteMs(match.white_time_ms);
        setDisplayBlackMs(match.black_time_ms);
      }

      if (!isSpectator) {
        const oppSeenRaw =
          myRole === 'w' ? match.black_last_seen_at : match.white_last_seen_at;
        if (oppSeenRaw) {
          const diff = Math.max(0, Math.floor((Date.now() - Date.parse(oppSeenRaw)) / 1000));
          setOpponentOfflineSec(diff > 20 ? diff : 0);
        }
      }
    };

    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [isPractice, match, isSpectator, myRole]);

  // Hamleyi yürüt (Antrenman yerel / Online %100 sunucu doğrulamalı)
  const commitMove = useCallback(
    async (fromSq: string, toSq: string, promotion?: ChessPromotionPiece | null) => {
      setSelectedSquare(null);
      setPendingPromo(null);

      if (isPractice) {
        const res = applyChessMove(liveFen, fromSq, toSq, promotion, practicePosCounts);
        if (!res.ok || !res.fen || !res.move) {
          showToast(res.error || 'Geçersiz hamle.');
          return;
        }
        setPracticeFenHistory((prev) => [...prev, res.fen!]);
        setPracticeSans((prev) => [...prev, res.san || `${fromSq}-${toSq}`]);
        setPracticeLastFrom(fromSq);
        setPracticeLastTo(toSq);
        if (res.positionKey) {
          setPracticePosCounts((prev) => ({
            ...prev,
            [res.positionKey!]: (prev[res.positionKey!] || 0) + 1,
          }));
        }
        setLastAnimMove({
          key: `pr-${Date.now()}`,
          from: fromSq,
          to: toSq,
          piece: res.move.piece,
          color: res.move.color,
          captured: res.move.captured,
          isCastleKingSide: res.move.isCastleKingSide,
          isCastleQueenSide: res.move.isCastleQueenSide,
        });
        if (res.isCheckmate) {
          chessSound.playGameEnd('win');
          setPracticeEnd({ reason: 'checkmate', winnerColor: res.winnerColor ?? null });
        } else if (res.endReason) {
          chessSound.playGameEnd('draw');
          setPracticeEnd({ reason: res.endReason, winnerColor: null });
        } else if (res.isCheck) {
          chessSound.playCheck();
          showToast('Şah!', 1500);
        } else if (res.move.isCastleKingSide || res.move.isCastleQueenSide) {
          chessSound.playCastle();
        } else if (res.move.captured) {
          chessSound.playCapture();
        } else {
          chessSound.playMove();
        }
        return;
      }

      if (!match || submittingMove) return;
      setSubmittingMove(true);
      try {
        const res = await makeChessMoveServer({
          matchId: match.id,
          fromSquare: fromSq,
          toSquare: toSq,
          promotion: promotion ?? null,
          clientMoveId: createChessClientMoveId(),
        });
        serverOffsetMsRef.current = res.serverTimeMs - Date.now();
        setMatch(res.match);
        if (res.move) {
          setMoves((prev) => {
            if (prev.some((x) => x.id === res.move!.id || x.ply === res.move!.ply)) return prev;
            return [...prev, res.move!].sort((a, b) => a.ply - b.ply);
          });
        }
        if (res.timeout) {
          showToast('Süre doldu! Maç sona erdi.', 3200);
        }
      } catch (err) {
        showToast(formatChessErrorMessage(err), 3400);
      } finally {
        setSubmittingMove(false);
      }
    },
    [isPractice, liveFen, practicePosCounts, match, submittingMove, showToast]
  );

  // 3D Kare / Taş Dokunma Yöneticisi
  const handleSquareTap = useCallback(
    (sq: string) => {
      if (replayPly !== null) {
        showToast('Tekrar izleme modundasın. Canlı tahtaya dönmek için >| tuşuna bas.', 2200);
        return;
      }
      if (isSpectator) return;
      if (!isPractice && (!match || match.status !== 'active')) return;
      if (!isMyTurn) {
        showToast('Şu an hamle sırası rakipte.', 1800);
        return;
      }
      if (submittingMove) return;

      const idx = parseFen(displayedFen);
      const tappedPiece = idx.board[
        (8 - Number(sq[1])) * 8 + (sq.charCodeAt(0) - 97)
      ];

      // Kendi taşına dokunduysa seç ve yasal kareleri vurgula
      if (tappedPiece && tappedPiece.color === idx.turn) {
        setSelectedSquare((prev) => (prev === sq ? null : sq));
        return;
      }

      if (!selectedSquare) return;

      // Hedef yasal mı kontrol et
      const legal = legalMovesForSelected.find((m) => m.to === sq);
      if (!legal) {
        const test = applyChessMove(displayedFen, selectedSquare, sq);
        showToast(test.error || 'Geçersiz hamle.', 2400);
        return;
      }

      // Piyon terfisi gerekiyorsa seçim penceresini aç
      if (isPromotionMove(displayedFen, selectedSquare, sq)) {
        setPendingPromo({ from: selectedSquare, to: sq });
        return;
      }

      void commitMove(selectedSquare, sq, null);
    },
    [
      replayPly,
      isSpectator,
      isPractice,
      match,
      isMyTurn,
      submittingMove,
      displayedFen,
      selectedSquare,
      legalMovesForSelected,
      commitMove,
      showToast,
    ]
  );

  // Emoji / Kısa Sohbet Gönder
  const sendChatOrEmoji = (kind: 'emoji' | 'text', content: string) => {
    const clean = content.trim();
    if (!clean || !user) return;
    const ev: ChessChatBubbleEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      userId: user.id,
      username: profile?.username || 'oyuncu',
      kind,
      content: clean.slice(0, 120),
      at: Date.now(),
    };
    setChatEvents((prev) => [...prev.slice(-39), ev]);
    if (kind === 'emoji') {
      setFloatingEmoji({ id: ev.id, emoji: ev.content, who: ev.username });
      window.setTimeout(() => {
        setFloatingEmoji((p) => (p?.id === ev.id ? null : p));
      }, 2200);
    } else {
      setChatInput('');
    }
    subRef.current?.sendChatEvent(ev);
  };

  // Maç Sonucunu DM'de Paylaş
  const handleShareChessResult = async () => {
    if (!match || !user || sharingResult) return;
    setSharingResult(true);
    try {
      const oppId = match.white_player_id === user.id ? match.black_player_id : match.white_player_id;
      const convId = match.conversation_id || (await createOrGetDirectConversation(oppId));
      const winnerName =
        match.winner_id === null
          ? 'Berabere'
          : match.winner_id === match.white_player_id
            ? match.white_player?.display_name || 'Beyaz'
            : match.black_player?.display_name || 'Siyah';
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `♟️ 3D Satranç Maç Sonucu · ${winnerName} (${formatChessEndReason(match.end_reason)})`,
        metadata: {
          reka_game_card: {
            kind: 'chess_result',
            matchId: match.id,
            winnerName,
            endReasonLabel: formatChessEndReason(match.end_reason),
            moveCount: match.move_count,
          },
        },
      });
      showToast('Maç sonucu sohbete paylaşıldı!');
      navigate(`/messages/${convId}`);
    } catch {
      showToast('Maç sonucu paylaşılamadı.');
    } finally {
      setSharingResult(false);
    }
  };

  // Hata Ekranı (Teknik hata metni yerine anlaşılır Türkçe + 3 aksiyon)
  if (fatalError) {
    return (
      <div className="reka-chess-screen reka-bil-state-shell">
        <div className="reka-bil-state-card">
          <div className="reka-bil-state-icon reka-bil-state-icon--warn">
            <AlertCircle size={30} />
          </div>
          <h2>Satranç Masası Açılamadı</h2>
          <p>{fatalError}</p>
          <div className="reka-bil-state-actions">
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--primary"
              onClick={() => {
                setFatalError(null);
                if (isPractice) window.location.reload();
                else void loadMatchData();
              }}
            >
              <RefreshCw size={16} />
              <span>Tekrar Dene</span>
            </button>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--secondary"
              onClick={() => navigate('/games')}
            >
              <ArrowLeft size={16} />
              <span>Maçtan Ayrıl</span>
            </button>
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--ghost"
              onClick={() => navigate('/home')}
            >
              <Home size={16} />
              <span>Ana Sayfaya Dön</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Bekleyen 1v1 Davet Ekranı
  if (!isPractice && match && match.status === 'pending') {
    const amInvitee = match.black_player_id === user?.id;
    const tcText =
      match.time_control_seconds === 0
        ? 'Süresiz'
        : `${Math.round(match.time_control_seconds / 60)} dakika`;
    return (
      <div className="reka-chess-screen reka-bil-state-shell">
        <div className="reka-bil-state-card">
          <div className="reka-bil-lobby-avatars">
            <RekaAvatar
              src={match.white_player?.avatar_url}
              displayName={match.white_player?.display_name || 'Beyaz'}
              username={match.white_player?.username || 'beyaz'}
              size={52}
            />
            <span className="reka-bil-vs-pill">{tcText}</span>
            <RekaAvatar
              src={match.black_player?.avatar_url}
              displayName={match.black_player?.display_name || 'Siyah'}
              username={match.black_player?.username || 'siyah'}
              size={52}
            />
          </div>
          <h2>{amInvitee ? '3D Satranç Daveti' : 'Rakip Bekleniyor...'}</h2>
          <p>
            {amInvitee
              ? `@${match.white_player?.username || 'arkadaşın'} seni canlı 1v1 3D Satranç maçına (${tcText}) davet etti.`
              : `@${match.black_player?.username || 'rakibin'} daveti kabul edince 3D tahta otomatik açılacak.`}
          </p>
          {amInvitee ? (
            <div className="reka-bil-state-actions">
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--primary"
                onClick={() => {
                  void respondChessInvite(match.id, 'accept')
                    .then(setMatch)
                    .catch((e) => showToast(formatChessErrorMessage(e)));
                }}
              >
                <Check size={16} />
                <span>Oyuna Gir</span>
              </button>
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--ghost"
                onClick={() => {
                  void respondChessInvite(match.id, 'decline')
                    .then(() => navigate('/games'))
                    .catch(() => navigate('/games'));
                }}
              >
                <X size={16} />
                <span>Reddet</span>
              </button>
            </div>
          ) : (
            <div className="reka-bil-state-actions">
              <div className="reka-bil-waiting-pulse">
                <Loader2 size={16} className="spin" />
                <span>Canlı davet aktif</span>
              </div>
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--ghost"
                onClick={() => {
                  void respondChessInvite(match.id, 'cancel')
                    .then(() => navigate('/games'))
                    .catch(() => navigate('/games'));
                }}
              >
                <X size={16} />
                <span>Daveti İptal Et</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!isPractice && match && (match.status === 'declined' || match.status === 'cancelled')) {
    return (
      <div className="reka-chess-screen reka-bil-state-shell">
        <div className="reka-bil-state-card">
          <div className="reka-bil-state-icon">
            <Crown size={26} />
          </div>
          <h2>{match.status === 'declined' ? 'Davet Reddedildi' : 'Davet İptal Edildi'}</h2>
          <p>Oyun Merkezi’nden yeni bir 3D Satranç maçı başlatabilir veya hızlı maça girebilirsin.</p>
          <div className="reka-bil-state-actions">
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--primary"
              onClick={() => navigate('/games')}
            >
              <span>Oyun Merkezine Dön</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const whiteInfo = isPractice
    ? {
        id: 'w',
        display_name: profile?.display_name || 'Beyaz',
        username: profile?.username || 'beyaz',
        avatar_url: resolveAvatarUrl(profile) ?? null,
      }
    : match?.white_player || { id: 'w', display_name: 'Beyaz', username: 'beyaz', avatar_url: null };

  const blackInfo = isPractice
    ? { id: 'b', display_name: 'Siyah (Serbest)', username: 'antrenman', avatar_url: null }
    : match?.black_player || { id: 'b', display_name: 'Siyah', username: 'siyah', avatar_url: null };

  const topPlayer = boardPerspective === 'w' ? blackInfo : whiteInfo;
  const bottomPlayer = boardPerspective === 'w' ? whiteInfo : blackInfo;
  const topColor: ChessColor = boardPerspective === 'w' ? 'b' : 'w';
  const bottomColor: ChessColor = boardPerspective === 'w' ? 'w' : 'b';
  const isUnlimited = isPractice || match?.time_control_seconds === 0;
  const topMs = topColor === 'w' ? displayWhiteMs : displayBlackMs;
  const bottomMs = bottomColor === 'w' ? displayWhiteMs : displayBlackMs;

  const isFinished = isPractice ? Boolean(practiceEnd) : match?.status === 'finished';
  const totalPlies = isPractice ? practiceFenHistory.length - 1 : moves.length;
  const currentLastFrom =
    replayPly !== null
      ? isPractice
        ? null
        : moves[replayPly - 1]?.from_square ?? null
      : isPractice
        ? practiceLastFrom
        : match?.last_move_from ?? null;
  const currentLastTo =
    replayPly !== null
      ? isPractice
        ? null
        : moves[replayPly - 1]?.to_square ?? null
      : isPractice
        ? practiceLastTo
        : match?.last_move_to ?? null;

  const incomingDrawOffer = Boolean(
    !isPractice &&
      !isSpectator &&
      match?.status === 'active' &&
      match.draw_offered_by &&
      match.draw_offered_by !== myId
  );

  return (
    <div className="reka-chess-screen">
      {/* Yükleme Ekranı */}
      {(!sceneReady || loadingMatch) && (
        <div className="reka-bil-loading-overlay" aria-busy="true">
          <div className="reka-bil-loading-card">
            <div className="reka-chess-load-crown">
              <Crown size={28} />
            </div>
            <strong>3D Satranç Masası Hazırlanıyor</strong>
            <span>Mermer tahta, taş modelleri ve kurallar yükleniyor...</span>
            <Loader2 size={18} className="spin" />
          </div>
        </div>
      )}

      {/* Üst Oyuncu & Maç Çubuğu */}
      <header className="reka-chess-topbar">
        <button
          type="button"
          className="reka-bil-icon-btn"
          onClick={() => {
            if (isPractice || isSpectator || isFinished) navigate('/games');
            else setConfirmExitOpen(true);
          }}
          aria-label="Çıkış"
        >
          <ArrowLeft size={18} />
        </button>

        <div
          className={`reka-chess-player-card ${
            parsedBoard.turn === topColor && !isFinished ? 'is-active-turn' : ''
          }`}
        >
          <RekaAvatar
            src={topPlayer.avatar_url}
            displayName={topPlayer.display_name}
            username={topPlayer.username}
            size={30}
            disablePhotoPreview
          />
          <div className="reka-chess-player-meta">
            <strong>
              <span className={`reka-chess-color-dot is-${topColor}`} />
              {topPlayer.display_name}
            </strong>
            <span>@{topPlayer.username}</span>
          </div>
          <span className={`reka-chess-clock ${!isUnlimited && topMs < 20_000 ? 'is-low' : ''}`}>
            <Clock size={11} />
            <span>{formatChessClockMs(topMs, isUnlimited)}</span>
          </span>
        </div>

        <div className="reka-chess-top-tools">
          {isSpectator && (
            <span className="reka-chess-spec-badge">
              <Eye size={12} />
              <span>İzleyici</span>
            </span>
          )}
          {!isPractice && (
            <span className={`reka-bil-conn-dot ${connected ? 'is-online' : 'is-offline'}`}>
              {connected ? <Wifi size={12} /> : <WifiOff size={12} />}
            </span>
          )}
          <button
            type="button"
            className="reka-bil-icon-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label="Ayarlar"
          >
            <Settings size={17} />
          </button>
        </div>
      </header>

      {/* 3D SATRANÇ SAHNESİ */}
      <div className="reka-chess-stage">
        <ChessCanvas3D
          ref={canvasRef}
          fen={displayedFen}
          perspective={boardPerspective}
          selectedSquare={selectedSquare}
          legalMovesForSelected={legalMovesForSelected}
          lastMoveFrom={currentLastFrom}
          lastMoveTo={currentLastTo}
          checkedColor={checkedColor}
          lastAnimMove={lastAnimMove}
          showCoordinates={settings.showCoordinates}
          onSquareTap={handleSquareTap}
          onReady={() => setSceneReady(true)}
          onWebGLError={(m) => setFatalError(m)}
        />

        {/* Yüzen Durum / Şah / Beraberlik / Bağlantı Afişleri */}
        <div className="reka-bil-floating-banners">
          {!connected && !isPractice && (
            <div className="reka-bil-toast reka-bil-toast--warn">
              <WifiOff size={14} />
              <span>Bağlantı koptu · Tahta korunuyor, yeniden bağlanılıyor...</span>
            </div>
          )}

          {!isPractice && !isSpectator && match?.status === 'active' && opponentOfflineSec >= 20 && (
            <div className="reka-bil-toast reka-bil-toast--warn">
              <span>
                Rakibin bağlantısı kesildi ({Math.max(0, RECONNECT_GRACE_SEC - opponentOfflineSec)}s bekleme)
              </span>
              {opponentOfflineSec >= RECONNECT_GRACE_SEC && (
                <button
                  type="button"
                  className="reka-bil-toast-action"
                  onClick={() => {
                    void resignOrClaimChessDisconnect(match.id, true)
                      .then(setMatch)
                      .catch((e) => showToast(formatChessErrorMessage(e)));
                  }}
                >
                  Hükmen Bitir
                </button>
              )}
            </div>
          )}

          {incomingDrawOffer && match && (
            <div className="reka-chess-draw-banner">
              <Handshake size={15} />
              <span>Rakip beraberlik teklif etti</span>
              <button
                type="button"
                className="reka-bil-mini-accept"
                onClick={() =>
                  void offerOrRespondChessDraw(match.id, 'accept')
                    .then(setMatch)
                    .catch((e) => showToast(formatChessErrorMessage(e)))
                }
              >
                Kabul Et
              </button>
              <button
                type="button"
                className="reka-bil-mini-decline"
                onClick={() =>
                  void offerOrRespondChessDraw(match.id, 'decline')
                    .then(setMatch)
                    .catch(() => {})
                }
              >
                <X size={13} />
              </button>
            </div>
          )}

          {checkedColor && !isFinished && (
            <div className="reka-chess-check-pill">
              <Crown size={13} />
              <span>Şah! ({checkedColor === 'w' ? 'Beyaz' : 'Siyah'} şah tehdit altında)</span>
            </div>
          )}

          {toast && <div className="reka-bil-toast">{toast}</div>}
        </div>

        {/* Yüzen Emoji Tepkisi */}
        {floatingEmoji && (
          <div className="reka-chess-emoji-burst" aria-live="polite">
            <span>{floatingEmoji.emoji}</span>
            <small>@{floatingEmoji.who}</small>
          </div>
        )}

        {/* Sol Kamera Araçları */}
        <div className="reka-bil-camera-tools">
          <button
            type="button"
            className="reka-bil-tool-btn"
            onClick={() => canvasRef.current?.resetCamera()}
            title="Kamerayı sıfırla"
          >
            <Compass size={15} />
          </button>
          <button
            type="button"
            className="reka-bil-tool-btn"
            onClick={() => canvasRef.current?.zoomBy(-0.35)}
            aria-label="Yakınlaştır"
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            className="reka-bil-tool-btn"
            onClick={() => canvasRef.current?.zoomBy(0.35)}
            aria-label="Uzaklaştır"
          >
            <ZoomOut size={15} />
          </button>
          {isPractice && (
            <button
              type="button"
              className="reka-bil-tool-btn"
              onClick={() => setPracticePerspective((p) => (p === 'w' ? 'b' : 'w'))}
              title="Tahtayı çevir"
            >
              <RotateCcw size={15} />
            </button>
          )}
        </div>

        {/* Sağ Hızlı Tepki & Hamle Geçmişi Araçları */}
        <div className="reka-chess-right-tools">
          {!isPractice && (
            <button
              type="button"
              className={`reka-bil-tool-btn ${chatOpen ? 'is-active' : ''}`}
              onClick={() => setChatOpen((v) => !v)}
              title="Emoji ve kısa sohbet"
            >
              <MessageCircle size={15} />
            </button>
          )}
          <button
            type="button"
            className={`reka-bil-tool-btn ${movesDrawerOpen ? 'is-active' : ''}`}
            onClick={() => setMovesDrawerOpen((v) => !v)}
            title="Hamle listesi ve tekrar izle"
          >
            <SlidersHorizontal size={15} />
            <span>{totalPlies}</span>
          </button>
        </div>

        {/* Hamle Geçmişi & Tekrar İzleme Çekmecesi */}
        {movesDrawerOpen && (
          <div className="reka-chess-drawer">
            <div className="reka-bil-modal-head">
              <strong>Hamle Geçmişi ({totalPlies})</strong>
              <button
                type="button"
                className="reka-bil-icon-btn"
                onClick={() => setMovesDrawerOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="reka-chess-moves-list">
              {(isPractice ? practiceSans : moves.map((m) => m.san)).length === 0 ? (
                <span className="reka-games-empty">Henüz hamle yapılmadı.</span>
              ) : (
                (isPractice ? practiceSans : moves.map((m) => m.san)).map((san, idx) => {
                  const ply = idx + 1;
                  const active = (replayPly ?? totalPlies) === ply;
                  return (
                    <button
                      key={`mv-${ply}`}
                      type="button"
                      className={`reka-chess-move-chip ${active ? 'is-active' : ''}`}
                      onClick={() => setReplayPly(ply === totalPlies ? null : ply)}
                    >
                      {ply % 2 === 1 ? `${Math.ceil(ply / 2)}. ` : ''}
                      {san}
                    </button>
                  );
                })
              )}
            </div>
            <div className="reka-chess-replay-bar">
              <button type="button" onClick={() => setReplayPly(0)} aria-label="Başlangıç">
                <ChevronsLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => setReplayPly(Math.max(0, (replayPly ?? totalPlies) - 1))}
                aria-label="Önceki hamle"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = (replayPly ?? totalPlies) + 1;
                  setReplayPly(next >= totalPlies ? null : next);
                }}
                aria-label="Sonraki hamle"
              >
                <ChevronRight size={16} />
              </button>
              <button type="button" onClick={() => setReplayPly(null)} aria-label="Canlı tahta">
                <ChevronsRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* Emoji Tepkileri & Kısa Maç Sohbeti */}
        {chatOpen && !isPractice && (
          <div className="reka-chess-drawer reka-chess-chat-drawer">
            <div className="reka-bil-modal-head">
              <strong>
                <Smile size={15} />
                <span>Tepkiler &amp; Kısa Sohbet</span>
              </strong>
              <button
                type="button"
                className="reka-bil-icon-btn"
                onClick={() => setChatOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="reka-chess-emoji-row">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => sendChatOrEmoji('emoji', em)}
                >
                  {em}
                </button>
              ))}
            </div>
            <div className="reka-chess-chat-feed">
              {chatEvents.length === 0 ? (
                <small>Kısa mesaj yaz veya hızlı emoji gönder.</small>
              ) : (
                chatEvents.map((ev) => (
                  <div key={ev.id} className="reka-chess-chat-msg">
                    <strong>@{ev.username}:</strong> <span>{ev.content}</span>
                  </div>
                ))
              )}
            </div>
            <form
              className="reka-chess-chat-form"
              onSubmit={(e) => {
                e.preventDefault();
                sendChatOrEmoji('text', chatInput);
              }}
            >
              <input
                type="text"
                maxLength={120}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Kısa mesaj yaz..."
              />
              <button type="submit" aria-label="Gönder">
                <Send size={14} />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Alt Oyuncu & Oyun Aksiyonları Barı */}
      <footer className="reka-chess-bottombar">
        <div
          className={`reka-chess-player-card ${
            parsedBoard.turn === bottomColor && !isFinished ? 'is-active-turn' : ''
          }`}
        >
          <RekaAvatar
            src={bottomPlayer.avatar_url}
            displayName={bottomPlayer.display_name}
            username={bottomPlayer.username}
            size={30}
            disablePhotoPreview
          />
          <div className="reka-chess-player-meta">
            <strong>
              <span className={`reka-chess-color-dot is-${bottomColor}`} />
              {bottomPlayer.display_name}
            </strong>
            <span>
              {parsedBoard.turn === bottomColor && !isFinished
                ? isMyTurn
                  ? 'Sıra sende'
                  : 'Hamle sırası'
                : `@${bottomPlayer.username}`}
            </span>
          </div>
          <span className={`reka-chess-clock ${!isUnlimited && bottomMs < 20_000 ? 'is-low' : ''}`}>
            <Clock size={11} />
            <span>{formatChessClockMs(bottomMs, isUnlimited)}</span>
          </span>
        </div>

        <div className="reka-chess-bottom-actions">
          {isPractice ? (
            <>
              <button
                type="button"
                className="reka-bil-mini-chip"
                disabled={practiceFenHistory.length <= 1}
                onClick={() => {
                  if (practiceFenHistory.length <= 1) return;
                  setPracticeFenHistory((prev) => prev.slice(0, -1));
                  setPracticeSans((prev) => prev.slice(0, -1));
                  setPracticeEnd(null);
                  setSelectedSquare(null);
                }}
              >
                <Undo2 size={13} />
                <span>Geri Al</span>
              </button>
              <button
                type="button"
                className="reka-bil-mini-chip"
                onClick={() => {
                  setPracticeFenHistory([INITIAL_CHESS_FEN]);
                  setPracticeSans([]);
                  setPracticePosCounts({ [getPositionKeyFromFen(INITIAL_CHESS_FEN)]: 1 });
                  setPracticeLastFrom(null);
                  setPracticeLastTo(null);
                  setPracticeEnd(null);
                  setSelectedSquare(null);
                }}
              >
                <RefreshCw size={13} />
                <span>Sıfırla</span>
              </button>
            </>
          ) : !isSpectator && match?.status === 'active' ? (
            <>
              <button
                type="button"
                className="reka-bil-mini-chip"
                disabled={match.draw_offered_by === myId}
                onClick={() => {
                  void offerOrRespondChessDraw(match.id, 'offer')
                    .then((updated) => {
                      setMatch(updated);
                      showToast('Beraberlik teklifi gönderildi.');
                    })
                    .catch((e) => showToast(formatChessErrorMessage(e)));
                }}
              >
                <Handshake size={13} />
                <span>{match.draw_offered_by === myId ? 'Teklif Edildi' : 'Beraberlik'}</span>
              </button>
              <button
                type="button"
                className="reka-bil-surrender-chip"
                onClick={() => setConfirmExitOpen(true)}
                title="Teslim ol"
              >
                <Flag size={14} />
              </button>
            </>
          ) : null}
        </div>
      </footer>

      {/* Piyon Terfisi Seçim Modalı */}
      {pendingPromo && (
        <div className="reka-bil-modal-backdrop" onClick={() => setPendingPromo(null)}>
          <div className="reka-bil-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>Piyon Terfisi Seç</h3>
            <p className="reka-bil-modal-desc">Piyonun hangi taşa dönüşsün?</p>
            <div className="reka-chess-promo-grid">
              {PROMO_OPTIONS.map((opt) => (
                <button
                  key={opt.piece}
                  type="button"
                  className="reka-chess-promo-btn"
                  onClick={() => void commitMove(pendingPromo.from, pendingPromo.to, opt.piece)}
                >
                  <span className="reka-chess-promo-glyph">
                    {parsedBoard.turn === 'w' ? opt.whiteGlyph : opt.blackGlyph}
                  </span>
                  <strong>{opt.label}</strong>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Ayarlar Modalı */}
      {settingsOpen && (
        <div className="reka-bil-modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="reka-bil-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-bil-modal-head">
              <h3>
                <Settings size={17} />
                <span>Satranç Ayarları</span>
              </h3>
              <button
                type="button"
                className="reka-bil-icon-btn"
                onClick={() => setSettingsOpen(false)}
              >
                <X size={17} />
              </button>
            </div>
            <label className="reka-bil-setting-row">
              <div>
                <strong>Tahta Koordinatları (a–h / 1–8)</strong>
                <span>Kenar taşlarında koordinat harflerini göster</span>
              </div>
              <input
                type="checkbox"
                checked={settings.showCoordinates}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, showCoordinates: e.target.checked }))
                }
              />
            </label>
            <label className="reka-bil-setting-row">
              <div>
                <strong>Ses Efektleri</strong>
                <span>Taş hareketi, alma, şah ve oyun sonu sesleri</span>
              </div>
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, soundEnabled: e.target.checked }))
                }
              />
            </label>
            {settings.soundEnabled && (
              <div className="reka-bil-vol-row">
                {settings.soundVolume > 0 ? <Volume2 size={16} /> : <VolumeX size={16} />}
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={settings.soundVolume}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, soundVolume: Number(e.target.value) }))
                  }
                />
                <span>{Math.round(settings.soundVolume * 100)}%</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Teslim Ol / Çıkış Onayı */}
      {confirmExitOpen && match && (
        <div className="reka-bil-modal-backdrop" onClick={() => setConfirmExitOpen(false)}>
          <div className="reka-bil-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>Teslim Ol veya Maçtan Ayrıl</h3>
            <p className="reka-bil-modal-desc">
              Teslim olursan rakip kazanır. Masayı açık bırakıp çıkarsan 45 saniye içinde geri bağlanabilirsin.
            </p>
            <div className="reka-bil-state-actions">
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--danger"
                onClick={() => {
                  setConfirmExitOpen(false);
                  void resignOrClaimChessDisconnect(match.id, false)
                    .then(setMatch)
                    .catch((e) => showToast(formatChessErrorMessage(e)));
                }}
              >
                <Flag size={15} />
                <span>Teslim Ol</span>
              </button>
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--ghost"
                onClick={() => navigate('/games')}
              >
                <span>Masayı Açık Bırakıp Çık</span>
              </button>
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--primary"
                onClick={() => setConfirmExitOpen(false)}
              >
                <span>Maça Devam Et</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Maç Sonu Ekranı (Kazanan, Bitiş Nedeni, Hamle Sayısı, Tekrar İzle, Rövanş, Paylaş) */}
      {isFinished && replayPly === null && (
        <div className="reka-bil-modal-backdrop">
          <div className="reka-bil-modal-card reka-bil-gameover-card">
            <div className="reka-bil-trophy-badge">
              <Trophy size={30} />
            </div>
            <h2>
              {isPractice
                ? practiceEnd?.winnerColor
                  ? `${practiceEnd.winnerColor === 'w' ? 'Beyaz' : 'Siyah'} Kazandı!`
                  : 'Berabere!'
                : match?.winner_id === null
                  ? 'Maç Berabere!'
                  : match?.winner_id === myId
                    ? 'Tebrikler, Kazandın!'
                    : isSpectator
                      ? `${
                          match?.winner_id === match?.white_player_id
                            ? whiteInfo.display_name
                            : blackInfo.display_name
                        } Kazandı!`
                      : 'Maç Sona Erdi'}
            </h2>
            <p className="reka-bil-win-reason">
              {formatChessEndReason(isPractice ? practiceEnd?.reason ?? null : match?.end_reason ?? null)} ·{' '}
              {totalPlies} hamle
            </p>

            {!isPractice && match && (
              <div className="reka-bil-final-scorebox">
                <div className="reka-bil-final-player">
                  <RekaAvatar
                    src={whiteInfo.avatar_url}
                    displayName={whiteInfo.display_name}
                    username={whiteInfo.username}
                    size={40}
                  />
                  <span>{whiteInfo.display_name}</span>
                  <small>{formatChessClockMs(match.white_time_ms, isUnlimited)}</small>
                </div>
                <div className="reka-bil-final-mid">
                  <span>{match.winner_id === match.white_player_id ? '1 - 0' : match.winner_id === match.black_player_id ? '0 - 1' : '½ - ½'}</span>
                </div>
                <div className="reka-bil-final-player">
                  <RekaAvatar
                    src={blackInfo.avatar_url}
                    displayName={blackInfo.display_name}
                    username={blackInfo.username}
                    size={40}
                  />
                  <span>{blackInfo.display_name}</span>
                  <small>{formatChessClockMs(match.black_time_ms, isUnlimited)}</small>
                </div>
              </div>
            )}

            <div className="reka-bil-gameover-actions">
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--secondary"
                onClick={() => {
                  setReplayPly(0);
                  setMovesDrawerOpen(true);
                }}
              >
                <Eye size={15} />
                <span>Maçı Tekrar İzle ({totalPlies} hamle)</span>
              </button>

              {isPractice ? (
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  onClick={() => {
                    setPracticeFenHistory([INITIAL_CHESS_FEN]);
                    setPracticeSans([]);
                    setPracticePosCounts({ [getPositionKeyFromFen(INITIAL_CHESS_FEN)]: 1 });
                    setPracticeLastFrom(null);
                    setPracticeLastTo(null);
                    setPracticeEnd(null);
                  }}
                >
                  <RefreshCw size={15} />
                  <span>Yeni Antrenman</span>
                </button>
              ) : !isSpectator && match ? (
                <>
                  <button
                    type="button"
                    className="reka-bil-btn reka-bil-btn--primary"
                    disabled={rematchBusy}
                    onClick={async () => {
                      setRematchBusy(true);
                      try {
                        const res = await requestChessRematch(match.id);
                        if (res.id !== match.id) {
                          navigate(`/games/chess/${res.id}`, { replace: true });
                        } else {
                          setMatch(res);
                          showToast('Rövanş isteği gönderildi!');
                        }
                      } catch (e) {
                        showToast(formatChessErrorMessage(e));
                      } finally {
                        setRematchBusy(false);
                      }
                    }}
                  >
                    <RefreshCw size={15} />
                    <span>
                      {match.rematch_requested_by && match.rematch_requested_by !== myId
                        ? 'Rövanşı Kabul Et'
                        : match.rematch_requested_by === myId
                          ? 'Rövanş Bekleniyor...'
                          : 'Rövanş İste'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="reka-bil-btn reka-bil-btn--secondary"
                    disabled={sharingResult}
                    onClick={() => void handleShareChessResult()}
                  >
                    <Share2 size={15} />
                    <span>Maç Paylaş</span>
                  </button>
                </>
              ) : null}

              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--ghost"
                onClick={() => navigate('/games')}
              >
                <Home size={15} />
                <span>Ana Menüye Dön</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
