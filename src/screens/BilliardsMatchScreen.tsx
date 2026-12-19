import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  Clock,
  Compass,
  Crosshair,
  Eye,
  Flag,
  Hand,
  Home,
  Loader2,
  Maximize2,
  Move,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Settings,
  Share2,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { RekaAvatar } from '../components/social/RekaAvatar';
import { getBallHexColor } from '../games/billiards/ballTextures';
import {
  BilliardsCanvas3D,
  type BilliardsCanvas3DHandle,
  type CameraPreset,
} from '../games/billiards/BilliardsCanvas3D';
import {
  BALL_RADIUS,
  clamp,
  cloneBalls,
  createInitialRack,
  findSafeCueBallSpot,
  isCueBallPlacementValid,
  MIN_SHOT_POWER,
  POCKETS,
  resolveCueBallDragPosition,
} from '../games/billiards/physicsEngine';
import {
  evaluateShotOutcome,
  formatGroupLabel,
  formatWinReasonLabel,
  isPlayerOnEightBall,
} from '../games/billiards/rulesEngine';
import {
  billiardsSound,
  loadBilliardsSettings,
  saveBilliardsSettings,
} from '../games/billiards/soundEngine';
import type {
  BilliardsBallState,
  BilliardsMatchRecord,
  BilliardsRulesState,
  BilliardsSettings,
  BilliardsShotRecord,
  BilliardsShotSimulationSummary,
} from '../games/billiards/types';
import {
  createClientShotId,
  fetchLatestUnresolvedShot,
  formatBilliardsErrorMessage,
  getBilliardsClientId,
  subscribeToBilliardsMatch,
  supabaseBilliardsTransport,
  type BilliardsAimBroadcastPayload,
  type MatchRealtimeSubscription,
} from '../services/billiardsService';
import { createOrGetDirectConversation, sendChatMessage } from '../services/messagingService';
import {
  lockLandscapeOrientation,
  restoreDefaultOrientation,
} from '../utils/screenOrientation';
import { resolveAvatarUrl } from '../utils/socialUtils';

const RECONNECT_GRACE_SECONDS = 45;

function getSpinLabel(spinX: number, spinY: number): string {
  const parts: string[] = [];
  if (spinY > 0.25) parts.push('Üst Falso');
  else if (spinY < -0.25) parts.push('Alt Falso');
  if (spinX > 0.25) parts.push('Sağ Falso');
  else if (spinX < -0.25) parts.push('Sol Falso');
  return parts.length > 0 ? parts.join(' + ') : 'Merkez (Düz)';
}

function formatDurationClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function prepareBallInHandBalls(
  sourceBalls: readonly BilliardsBallState[],
  behindHeadString: boolean
): { balls: BilliardsBallState[]; cuePos: { x: number; z: number } } {
  const cloned = cloneBalls(sourceBalls);
  const cue = cloned.find((b) => b.id === 0);
  if (!cue) {
    const safe = findSafeCueBallSpot(cloned, behindHeadString);
    return { balls: cloned, cuePos: safe };
  }

  const currentValid =
    !cue.pocketed && isCueBallPlacementValid(cue.x, cue.z, cloned, behindHeadString);
  const spot = currentValid
    ? { x: cue.x, z: cue.z }
    : findSafeCueBallSpot(cloned, behindHeadString);

  cue.x = spot.x;
  cue.z = spot.z;
  cue.y = BALL_RADIUS;
  cue.vx = 0;
  cue.vz = 0;
  cue.wx = 0;
  cue.wy = 0;
  cue.wz = 0;
  cue.qx = 0;
  cue.qy = 0;
  cue.qz = 0;
  cue.qw = 1;
  cue.pocketed = false;
  cue.pocketId = null;

  return { balls: cloned, cuePos: spot };
}

export function BilliardsMatchScreen() {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const isPractice = !matchId || matchId === 'practice';

  const canvasRef = useRef<BilliardsCanvas3DHandle | null>(null);
  const subRef = useRef<MatchRealtimeSubscription | null>(null);
  const activeShotRef = useRef<BilliardsShotRecord | null>(null);
  const ballsBeforeShotRef = useRef<BilliardsBallState[]>(createInitialRack());
  const pendingCalledPocketRef = useRef<number | null>(null);
  const lastAimBroadcastAtRef = useRef(0);
  const spaceChargeRef = useRef<{ active: boolean; dir: number; val: number; raf: number }>({
    active: false,
    dir: 1,
    val: 0,
    raf: 0,
  });

  // Ayarlar
  const [settings, setSettings] = useState<BilliardsSettings>(() => loadBilliardsSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Yükleme & Hata & WebGL
  const [sceneReady, setSceneReady] = useState(false);
  const [loadingMatch, setLoadingMatch] = useState(!isPractice);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);

  // Canlı 1v1 Maç Durumu
  const [match, setMatch] = useState<BilliardsMatchRecord | null>(null);
  const [balls, setBalls] = useState<BilliardsBallState[]>(() => createInitialRack());
  const [isShootingLocal, setIsShootingLocal] = useState(false);

  // Antrenman Modu Durumu
  const [practiceRules, setPracticeRules] = useState<BilliardsRulesState>(() => ({
    mode: 'practice',
    player1Id: user?.id || 'practice-me',
    player2Id: 'practice-table',
    currentTurnUserId: user?.id || 'practice-me',
    turnNumber: 1,
    turnPhase: 'aiming',
    tableOpen: true,
    player1Group: null,
    player2Group: null,
    isBreakShot: true,
    calledPocket: null,
    player1Score: 0,
    player2Score: 0,
    player1Fouls: 0,
    player2Fouls: 0,
    winnerId: null,
    winReason: null,
  }));

  // Vuruş & Istaka Kontrolleri
  const [aimAngle, setAimAngle] = useState(0);
  const [pullPower, setPullPower] = useState(0);
  const [isPullingPower, setIsPullingPower] = useState(false);
  const [spinX, setSpinX] = useState(0);
  const [spinY, setSpinY] = useState(0);
  const [spinPickerOpen, setSpinPickerOpen] = useState(false);
  const [cameraOrbitMode, setCameraOrbitMode] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('diagonal');
  const [calledPocket, setCalledPocket] = useState<number | null>(null);
  const [cuePlaceValid, setCuePlaceValid] = useState(true);
  const [placedCuePos, setPlacedCuePos] = useState<{ x: number; z: number } | null>(null);
  const [bihConfirmedTurn, setBihConfirmedTurn] = useState<number | null>(null);
  const matchRef = useRef<BilliardsMatchRecord | null>(null);
  matchRef.current = match;

  // Rakip canlı önizlemesi & bağlantı süresi & maç sayacı
  const [opponentAim, setOpponentAim] = useState<BilliardsAimBroadcastPayload | null>(null);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState(45);
  const [opponentOfflineSec, setOpponentOfflineSec] = useState(0);
  const [matchElapsedSec, setMatchElapsedSec] = useState(0);

  // Maç sonu / Çıkış / Paylaşım
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [sharingResult, setSharingResult] = useState(false);
  const [rematchBusy, setRematchBusy] = useState(false);

  // Bilardo maç ekranı açılınca telefonu otomatik yatay (landscape) moda al, çıkınca normale döndür
  useEffect(() => {
    void lockLandscapeOrientation();
    return () => {
      void restoreDefaultOrientation();
    };
  }, []);

  // Ses motorunu ayarlara senkronla
  useEffect(() => {
    billiardsSound.configure(settings);
    saveBilliardsSettings(settings);
  }, [settings]);

  const flashBanner = useCallback((msg: string, ms = 3200) => {
    setBannerMsg(msg);
    window.setTimeout(() => {
      setBannerMsg((prev) => (prev === msg ? null : prev));
    }, ms);
  }, []);

  // Türetilmiş oyun değişkenleri
  const myId = user?.id || 'practice-me';
  const amPlayer1 = isPractice || match?.player1_id === myId;
  const isMyTurn = isPractice
    ? true
    : Boolean(match && match.status === 'active' && match.current_turn_user_id === myId);

  const activeTurnPhase = isPractice
    ? practiceRules.turnPhase
    : match?.turn_phase || 'aiming';

  const currentTurnNumber = isPractice ? practiceRules.turnNumber : match?.turn_number ?? 0;
  const isServerBallInHand = activeTurnPhase === 'ball_in_hand';
  const ballInHandActive =
    isMyTurn &&
    isServerBallInHand &&
    bihConfirmedTurn !== currentTurnNumber &&
    !isShootingLocal;
  const canRepositionCueBall =
    isMyTurn &&
    isServerBallInHand &&
    bihConfirmedTurn === currentTurnNumber &&
    !isShootingLocal;
  const ballInHandBehindHeadString = isPractice ? false : Boolean(match?.is_break_shot);

  // Elde top (ball_in_hand) açıldığında kamera inceleme modunu otomatik kapat ki oyuncu beyaz topu hemen sürükleyebilsin
  useEffect(() => {
    if (ballInHandActive) {
      setCameraOrbitMode(false);
    }
  }, [ballInHandActive]);

  const rulesSnapshot: BilliardsRulesState = useMemo(() => {
    if (isPractice) return practiceRules;
    return {
      mode: 'online',
      player1Id: match?.player1_id || myId,
      player2Id: match?.player2_id || 'opponent',
      currentTurnUserId: match?.current_turn_user_id || myId,
      turnNumber: match?.turn_number || 1,
      turnPhase: match?.turn_phase || 'aiming',
      tableOpen: match?.table_open ?? true,
      player1Group: match?.player1_group ?? null,
      player2Group: match?.player2_group ?? null,
      isBreakShot: match?.is_break_shot ?? true,
      calledPocket: match?.called_pocket ?? null,
      player1Score: match?.player1_score ?? 0,
      player2Score: match?.player2_score ?? 0,
      player1Fouls: match?.player1_fouls ?? 0,
      player2Fouls: match?.player2_fouls ?? 0,
      winnerId: match?.winner_id ?? null,
      winReason: match?.win_reason ?? null,
    };
  }, [isPractice, practiceRules, match, myId]);

  const needCalledPocket =
    !isPractice &&
    isMyTurn &&
    !isShootingLocal &&
    !ballInHandActive &&
    isPlayerOnEightBall(balls, rulesSnapshot, myId);

  const canShootNow =
    (isPractice || match?.status === 'active') &&
    isMyTurn &&
    !isShootingLocal &&
    !ballInHandActive &&
    activeTurnPhase !== 'shooting';

  // Online maç yükleme & Realtime + Heartbeat aboneliği
  const loadMatch = useCallback(async () => {
    if (isPractice || !matchId) return;
    setLoadingMatch(true);
    setFatalError(null);
    try {
      const m = await supabaseBilliardsTransport.fetchMatch(matchId);
      if (!m) {
        setFatalError('Bu bilardo maç odası bulunamadı veya sona erdi.');
        return;
      }
      setMatch(m);
      matchRef.current = m;
      setBihConfirmedTurn(null);

      if (m.status === 'active' && m.turn_phase === 'ball_in_hand' && m.current_turn_user_id === user?.id) {
        const { balls: safeBalls, cuePos } = prepareBallInHandBalls(
          m.balls_json,
          Boolean(m.is_break_shot)
        );
        setBalls(safeBalls);
        setPlacedCuePos(cuePos);
        setCuePlaceValid(true);
      } else {
        setBalls(cloneBalls(m.balls_json));
        setPlacedCuePos(null);
      }

      // Yeniden bağlanan kullanıcı devam eden atışı kaçırdıysa güvenli yakala
      if (m.status === 'active' && m.turn_phase === 'shooting') {
        const pendingShot = await fetchLatestUnresolvedShot(m.id);
        if (pendingShot && pendingShot.status === 'fired') {
          activeShotRef.current = pendingShot;
          ballsBeforeShotRef.current = cloneBalls(m.balls_json);
          setIsShootingLocal(true);
          canvasRef.current?.executeShot({
            angle: pendingShot.angle,
            power: pendingShot.power,
            spinX: pendingShot.spin_x,
            spinY: pendingShot.spin_y,
            cueX: pendingShot.cue_ball_placed_x,
            cueZ: pendingShot.cue_ball_placed_z,
          });
        }
      }
    } catch (err) {
      setFatalError(formatBilliardsErrorMessage(err));
    } finally {
      setLoadingMatch(false);
    }
  }, [isPractice, matchId, user?.id]);

  useEffect(() => {
    void loadMatch();
  }, [loadMatch]);

  // Realtime abonelik
  useEffect(() => {
    if (isPractice || !matchId || !user) return;

    const sub = subscribeToBilliardsMatch(matchId, {
      onConnectionStatus: (isConn) => {
        setConnected(isConn);
        if (isConn) {
          // Bağlantı geri geldiğinde güncel masa durumunu sunucudan eksiksiz yenile
          void supabaseBilliardsTransport
            .fetchMatch(matchId)
            .then((fresh) => {
              if (!fresh) return;
              const prev = matchRef.current;
              const isStateTransition =
                !prev ||
                fresh.turn_number !== prev.turn_number ||
                fresh.status !== prev.status ||
                fresh.current_turn_user_id !== prev.current_turn_user_id ||
                (prev.turn_phase === 'shooting' && fresh.turn_phase !== 'shooting') ||
                (prev.turn_phase !== 'ball_in_hand' && fresh.turn_phase === 'ball_in_hand');

              setMatch(fresh);
              matchRef.current = fresh;
              if (fresh.turn_phase !== 'shooting' && isStateTransition) {
                setIsShootingLocal(false);
                setBihConfirmedTurn(null);
                if (fresh.turn_phase === 'ball_in_hand' && fresh.current_turn_user_id === user.id) {
                  const { balls: safeBalls, cuePos } = prepareBallInHandBalls(
                    fresh.balls_json,
                    Boolean(fresh.is_break_shot)
                  );
                  setBalls(safeBalls);
                  setPlacedCuePos(cuePos);
                  setCuePlaceValid(true);
                } else {
                  setBalls(cloneBalls(fresh.balls_json));
                  setPlacedCuePos(null);
                }
              }
            })
            .catch(() => {});
        }
      },
      onMatchUpdated: (updated) => {
        const prev = matchRef.current;
        const isStateTransition =
          !prev ||
          updated.turn_number !== prev.turn_number ||
          updated.status !== prev.status ||
          updated.current_turn_user_id !== prev.current_turn_user_id ||
          (prev.turn_phase === 'shooting' && updated.turn_phase !== 'shooting') ||
          (prev.turn_phase !== 'ball_in_hand' && updated.turn_phase === 'ball_in_hand');

        setMatch(updated);
        matchRef.current = updated;

        // Rövanş açıldıysa iki oyuncuyu da yeni odaya geçir
        if (updated.rematch_match_id && updated.rematch_match_id !== matchId) {
          navigate(`/games/billiards/${updated.rematch_match_id}`, { replace: true });
          return;
        }

        if (updated.status === 'finished') {
          setIsShootingLocal(false);
          setBihConfirmedTurn(null);
          setPlacedCuePos(null);
          setBalls(cloneBalls(updated.balls_json));
          billiardsSound.playMatchEnd(updated.winner_id === user.id);
          return;
        }

        // Yalnızca gerçek tur/faz geçişlerinde masayı ve elde-top konumunu sıfırla.
        // Heartbeat (last_seen_at) güncellemeleri oyuncunun beyaz top yerleştirme/nişanını ASLA bozmaz!
        if (updated.turn_phase !== 'shooting' && isStateTransition) {
          setIsShootingLocal(false);
          activeShotRef.current = null;
          setOpponentAim(null);
          setBihConfirmedTurn(null);

          if (updated.turn_phase === 'ball_in_hand' && updated.current_turn_user_id === user.id) {
            const { balls: safeBalls, cuePos } = prepareBallInHandBalls(
              updated.balls_json,
              Boolean(updated.is_break_shot)
            );
            setBalls(safeBalls);
            setPlacedCuePos(cuePos);
            setCuePlaceValid(true);
            flashBanner('Rakip faul yaptı! Beyaz topu sürükleyip Yerleştir’e bas.', 4000);
          } else {
            setBalls(cloneBalls(updated.balls_json));
            setPlacedCuePos(null);
          }
        }
      },
      onShotInserted: (shot) => {
        // Kendi atışımız zaten yerel olarak tetiklendi; rakibin atışını 3D sahnede birebir oynat!
        if (shot.shooter_id === user.id) {
          activeShotRef.current = shot;
          return;
        }
        activeShotRef.current = shot;
        setOpponentAim(null);
        setIsShootingLocal(true);
        setMatch((prev) => {
          if (prev) {
            const before = cloneBalls(prev.balls_json);
            if (
              typeof shot.cue_ball_placed_x === 'number' &&
              typeof shot.cue_ball_placed_z === 'number'
            ) {
              const cue = before.find((b) => b.id === 0);
              if (cue) {
                cue.x = shot.cue_ball_placed_x;
                cue.z = shot.cue_ball_placed_z;
                cue.y = BALL_RADIUS;
                cue.vx = 0;
                cue.vz = 0;
                cue.wx = 0;
                cue.wy = 0;
                cue.wz = 0;
                cue.pocketed = false;
                cue.pocketId = null;
              }
            }
            ballsBeforeShotRef.current = before;
          }
          return prev;
        });
        canvasRef.current?.executeShot({
          angle: shot.angle,
          power: shot.power,
          spinX: shot.spin_x,
          spinY: shot.spin_y,
          cueX: shot.cue_ball_placed_x,
          cueZ: shot.cue_ball_placed_z,
        });
      },
      onOpponentAim: (aim) => {
        if (aim.userId !== user.id) {
          setOpponentAim(aim);
          if (
            typeof aim.cueX === 'number' &&
            typeof aim.cueZ === 'number' &&
            matchRef.current?.turn_phase === 'ball_in_hand' &&
            matchRef.current?.current_turn_user_id !== user.id
          ) {
            const cx = aim.cueX;
            const cz = aim.cueZ;
            setBalls((prev) =>
              prev.map((b) =>
                b.id === 0
                  ? {
                      ...b,
                      x: cx,
                      z: cz,
                      y: BALL_RADIUS,
                      vx: 0,
                      vz: 0,
                      wx: 0,
                      wy: 0,
                      wz: 0,
                      pocketed: false,
                      pocketId: null,
                    }
                  : b
              )
            );
          }
        }
      },
    });

    subRef.current = sub;

    // 10 saniyede bir bağlantı nabzı gönder (yeniden bağlanma penceresi için)
    void supabaseBilliardsTransport.sendHeartbeat(matchId).catch(() => {});
    const hbTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void supabaseBilliardsTransport.sendHeartbeat(matchId).catch(() => {});
      }
    }, 10_000);

    return () => {
      window.clearInterval(hbTimer);
      sub.unsubscribe();
      subRef.current = null;
    };
  }, [isPractice, matchId, user, navigate, flashBanner]);

  // Canlı süre sayacı + rakip çevrimdışı takip sayacı
  useEffect(() => {
    if (isPractice || !match || match.status !== 'active') return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      if (match.started_at) {
        setMatchElapsedSec(Math.max(0, Math.floor((now - new Date(match.started_at).getTime()) / 1000)));
      }
      if (match.shot_deadline_at) {
        const left = Math.max(0, Math.ceil((new Date(match.shot_deadline_at).getTime() - now) / 1000));
        setTurnSecondsLeft(left);
      }
      const oppSeenRaw = amPlayer1 ? match.player2_last_seen_at : match.player1_last_seen_at;
      if (oppSeenRaw) {
        const diffSec = Math.max(0, Math.floor((now - new Date(oppSeenRaw).getTime()) / 1000));
        setOpponentOfflineSec(diffSec > 20 ? diffSec : 0);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isPractice, match, amPlayer1]);

  // Nişan açısını ve elde-top hareketini rakibe düşük gecikmeli yayınla (maks ~12 Hz)
  const broadcastAimThrottled = useCallback(
    (
      angle: number,
      pull: number,
      sx: number,
      sy: number,
      pocket: number | null,
      cueX?: number,
      cueZ?: number
    ) => {
      if (isPractice || !isMyTurn || !user || !subRef.current) return;
      const now = performance.now();
      if (now - lastAimBroadcastAtRef.current < 80) return;
      lastAimBroadcastAtRef.current = now;
      subRef.current.broadcastAim({
        userId: user.id,
        angle,
        pullPower: pull,
        spinX: sx,
        spinY: sy,
        calledPocket: pocket,
        cueX,
        cueZ,
      });
    },
    [isPractice, isMyTurn, user]
  );

  const handleAimAngleChange = useCallback(
    (nextAngle: number) => {
      setAimAngle(nextAngle);
      broadcastAimThrottled(nextAngle, pullPower, spinX, spinY, calledPocket);
    },
    [broadcastAimThrottled, pullPower, spinX, spinY, calledPocket]
  );

  // Vuruşu ateşle! (Online: önce sunucu sırasını & hile sınırlarını doğrular, sonra fizik oynar)
  const fireShot = useCallback(
    async (powerToFire: number) => {
      const clampedPower = clamp(powerToFire, 0, 1);
      setPullPower(0);
      setIsPullingPower(false);

      if (clampedPower < MIN_SHOT_POWER) {
        flashBanner('Vuruş iptal edildi (çok düşük güç).', 1800);
        return;
      }
      if (!canShootNow) return;

      if (needCalledPocket && calledPocket === null) {
        flashBanner('8-Top için önce masadan hedef cebi seç!', 2800);
        return;
      }

      // Elde top (ball_in_hand) atışında beyaz topun son doğrulanmış koordinatını kilitli şekilde uygula
      let finalCuePos: { x: number; z: number } | null = null;
      const shotStartBalls = cloneBalls(balls);
      if (isServerBallInHand || placedCuePos) {
        const currentCue = shotStartBalls.find((b) => b.id === 0);
        const rawX = placedCuePos?.x ?? currentCue?.x ?? 0;
        const rawZ = placedCuePos?.z ?? currentCue?.z ?? 0;
        if (isCueBallPlacementValid(rawX, rawZ, shotStartBalls, ballInHandBehindHeadString)) {
          finalCuePos = { x: rawX, z: rawZ };
        } else {
          const resolved = resolveCueBallDragPosition(
            rawX,
            rawZ,
            shotStartBalls,
            ballInHandBehindHeadString
          );
          finalCuePos = resolved.valid
            ? { x: resolved.x, z: resolved.z }
            : findSafeCueBallSpot(shotStartBalls, ballInHandBehindHeadString);
        }
        if (currentCue && finalCuePos) {
          currentCue.x = finalCuePos.x;
          currentCue.z = finalCuePos.z;
          currentCue.y = BALL_RADIUS;
          currentCue.vx = 0;
          currentCue.vz = 0;
          currentCue.wx = 0;
          currentCue.wy = 0;
          currentCue.wz = 0;
          currentCue.pocketed = false;
          currentCue.pocketId = null;
        }
      }

      ballsBeforeShotRef.current = shotStartBalls;
      pendingCalledPocketRef.current = needCalledPocket ? calledPocket : null;

      if (isPractice) {
        setIsShootingLocal(true);
        setBihConfirmedTurn(null);
        setPlacedCuePos(null);
        canvasRef.current?.executeShot({
          angle: aimAngle,
          power: clampedPower,
          spinX,
          spinY,
          cueX: finalCuePos?.x ?? null,
          cueZ: finalCuePos?.z ?? null,
        });
        return;
      }

      if (!match || !user) return;
      setIsShootingLocal(true);

      try {
        const shotRecord = await supabaseBilliardsTransport.submitShot(match.id, {
          angle: aimAngle,
          power: clampedPower,
          spinX,
          spinY,
          calledPocket: needCalledPocket ? calledPocket : null,
          cueBallX: isServerBallInHand ? (finalCuePos?.x ?? null) : null,
          cueBallZ: isServerBallInHand ? (finalCuePos?.z ?? null) : null,
          clientShotId: createClientShotId(),
          clientId: getBilliardsClientId(),
          firedAt: new Date().toISOString(),
        });
        activeShotRef.current = shotRecord;
        canvasRef.current?.executeShot({
          angle: shotRecord.angle,
          power: shotRecord.power,
          spinX: shotRecord.spin_x,
          spinY: shotRecord.spin_y,
          cueX: shotRecord.cue_ball_placed_x ?? finalCuePos?.x ?? null,
          cueZ: shotRecord.cue_ball_placed_z ?? finalCuePos?.z ?? null,
        });
      } catch (err) {
        setIsShootingLocal(false);
        flashBanner(formatBilliardsErrorMessage(err), 3400);
      }
    },
    [
      canShootNow,
      needCalledPocket,
      calledPocket,
      balls,
      isServerBallInHand,
      ballInHandBehindHeadString,
      isPractice,
      aimAngle,
      spinX,
      spinY,
      match,
      user,
      placedCuePos,
      flashBanner,
    ]
  );

  // Fizik tamamen durduğunda 8-top kurallarını işlet ve sonucu sunucuya mühürle
  const handleShotPhysicsComplete = useCallback(
    async (summary: BilliardsShotSimulationSummary) => {
      if (isPractice) {
        const evalRes = evaluateShotOutcome(
          practiceRules,
          ballsBeforeShotRef.current,
          summary,
          myId,
          null
        );
        setPracticeRules(evalRes.nextState);
        if (evalRes.ballInHand) {
          const { balls: safeBalls, cuePos } = prepareBallInHandBalls(evalRes.updatedBalls, false);
          setBalls(safeBalls);
          setPlacedCuePos(cuePos);
          setCuePlaceValid(true);
          setBihConfirmedTurn(null);
        } else {
          setBalls(evalRes.updatedBalls);
          setPlacedCuePos(null);
          setBihConfirmedTurn(null);
        }
        setIsShootingLocal(false);
        setSpinX(0);
        setSpinY(0);
        flashBanner(evalRes.summaryText, 2800);
        if (evalRes.matchFinished) {
          billiardsSound.playMatchEnd(true);
        }
        return;
      }

      const shot = activeShotRef.current;
      if (!match || !shot || !user) {
        setIsShootingLocal(false);
        return;
      }

      const evalRes = evaluateShotOutcome(
        rulesSnapshot,
        ballsBeforeShotRef.current,
        summary,
        shot.shooter_id,
        shot.called_pocket ?? pendingCalledPocketRef.current
      );

      if (evalRes.isFoul) {
        billiardsSound.playFoul();
      }
      flashBanner(evalRes.summaryText, 3200);

      // Yalnızca atışı yapan oyuncu sonucu sunucuya yazar (diğer oyuncu Realtime güncellemesini alır)
      if (shot.shooter_id === user.id) {
        try {
          const updated = await supabaseBilliardsTransport.resolveShot({
            matchId: match.id,
            shotId: shot.id,
            resultBalls: evalRes.updatedBalls,
            pocketedBalls: summary.pocketedOrder.map((p) => p.ballId),
            firstContactBallId: summary.firstContactBallId,
            isFoul: evalRes.isFoul,
            foulReason: evalRes.foulReason,
            nextTurnUserId: evalRes.nextState.currentTurnUserId,
            ballInHand: evalRes.ballInHand,
            tableOpen: evalRes.nextState.tableOpen,
            player1Group: evalRes.nextState.player1Group,
            player2Group: evalRes.nextState.player2Group,
            player1Score: evalRes.nextState.player1Score,
            player2Score: evalRes.nextState.player2Score,
            winnerId: evalRes.nextState.winnerId,
            winReason: evalRes.nextState.winReason,
          });
          setMatch(updated);
          matchRef.current = updated;
          setBalls(cloneBalls(updated.balls_json));
          setSpinX(0);
          setSpinY(0);
          setCalledPocket(null);
          setPlacedCuePos(null);
          setBihConfirmedTurn(null);
          activeShotRef.current = null;
          setIsShootingLocal(false);
        } catch (err) {
          setIsShootingLocal(false);
          flashBanner(formatBilliardsErrorMessage(err), 3500);
          void loadMatch();
        }
      } else {
        // Rakibin atışı bittiğinde kendi ekranımızda da son durumu hemen göster (sunucu onayı milisaniyeler içinde gelir)
        setBalls(evalRes.updatedBalls);
        setIsShootingLocal(false);
      }
    },
    [isPractice, practiceRules, myId, match, user, rulesSnapshot, flashBanner, loadMatch]
  );

  // Klavye kontrolleri (← → açı, Shift hassas, W/A/S/D falso, Space basılı tutup bırak vuruş, C kamera)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (settingsOpen || confirmExitOpen) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const step = e.shiftKey ? 0.008 : 0.032;
      if (e.key === 'ArrowLeft' && canShootNow) {
        e.preventDefault();
        handleAimAngleChange(aimAngle - step);
      } else if (e.key === 'ArrowRight' && canShootNow) {
        e.preventDefault();
        handleAimAngleChange(aimAngle + step);
      } else if ((e.key === 'w' || e.key === 'W') && canShootNow) {
        setSpinY((v) => clamp(Number((v + 0.25).toFixed(2)), -1, 1));
      } else if ((e.key === 's' || e.key === 'S') && canShootNow) {
        setSpinY((v) => clamp(Number((v - 0.25).toFixed(2)), -1, 1));
      } else if ((e.key === 'a' || e.key === 'A') && canShootNow) {
        setSpinX((v) => clamp(Number((v - 0.25).toFixed(2)), -1, 1));
      } else if ((e.key === 'd' || e.key === 'D') && canShootNow) {
        setSpinX((v) => clamp(Number((v + 0.25).toFixed(2)), -1, 1));
      } else if ((e.key === 'c' || e.key === 'C')) {
        const order: CameraPreset[] = ['diagonal', 'top', 'low'];
        const next = order[(order.indexOf(cameraPreset) + 1) % order.length];
        setCameraPreset(next);
        canvasRef.current?.setCameraPreset(next);
      } else if (e.code === 'Space' && canShootNow && !e.repeat) {
        e.preventDefault();
        const sc = spaceChargeRef.current;
        if (!sc.active) {
          sc.active = true;
          sc.dir = 1;
          sc.val = 0.08;
          setIsPullingPower(true);
          const tick = () => {
            if (!sc.active) return;
            sc.val += sc.dir * 0.016;
            if (sc.val >= 1) {
              sc.val = 1;
              sc.dir = -1;
            } else if (sc.val <= 0.08) {
              sc.val = 0.08;
              sc.dir = 1;
            }
            setPullPower(sc.val);
            sc.raf = window.requestAnimationFrame(tick);
          };
          sc.raf = window.requestAnimationFrame(tick);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && spaceChargeRef.current.active) {
        e.preventDefault();
        const sc = spaceChargeRef.current;
        sc.active = false;
        window.cancelAnimationFrame(sc.raf);
        void fireShot(sc.val);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.cancelAnimationFrame(spaceChargeRef.current.raf);
    };
  }, [aimAngle, canShootNow, cameraPreset, confirmExitOpen, fireShot, handleAimAngleChange, settingsOpen]);

  // Geri çekme (Pull-Back) güç çubuğu dokunmatik/fare etkileşimi
  const pullTrackRef = useRef<HTMLDivElement | null>(null);
  const pullStartYRef = useRef(0);
  const pullValueRef = useRef(0);

  const handlePullStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canShootNow) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pullStartYRef.current = e.clientY;
    pullValueRef.current = 0;
    setIsPullingPower(true);
    setPullPower(0);
  };

  const handlePullMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isPullingPower) return;
    const trackH = pullTrackRef.current?.clientHeight || 168;
    const delta = e.clientY - pullStartYRef.current;
    const nextPower = clamp(delta / (trackH * 0.78), 0, 1);
    pullValueRef.current = nextPower;
    setPullPower(nextPower);
    broadcastAimThrottled(aimAngle, nextPower, spinX, spinY, calledPocket);
  };

  const handlePullEnd = () => {
    if (!isPullingPower) return;
    const finalPower = pullValueRef.current;
    pullValueRef.current = 0;
    void fireShot(finalPower);
  };

  // Falso (Beyaz Top Üzerinde Hedef Noktası) dokunmatik/fare etkileşimi
  const spinBallRef = useRef<HTMLDivElement | null>(null);
  const updateSpinFromPointer = (clientX: number, clientY: number) => {
    const el = spinBallRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    let dx = (clientX - cx) / maxR;
    let dy = -(clientY - cy) / maxR; // yukarı = üst falso (+1), aşağı = alt falso (-1)
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    const nx = Number(dx.toFixed(2));
    const ny = Number(dy.toFixed(2));
    setSpinX(nx);
    setSpinY(ny);
    broadcastAimThrottled(aimAngle, pullPower, nx, ny, calledPocket);
  };

  // Ball-in-Hand yerleşimini onayla (topu geçerli koordinata kilitle ve nişan aşamasına geç)
  const handleConfirmCuePlacement = () => {
    const currentCue = balls.find((b) => b.id === 0);
    const rawX = placedCuePos?.x ?? currentCue?.x ?? 0;
    const rawZ = placedCuePos?.z ?? currentCue?.z ?? 0;

    const resolved = isCueBallPlacementValid(rawX, rawZ, balls, ballInHandBehindHeadString)
      ? { x: rawX, z: rawZ, valid: true }
      : resolveCueBallDragPosition(rawX, rawZ, balls, ballInHandBehindHeadString);

    if (!resolved.valid || !isCueBallPlacementValid(resolved.x, resolved.z, balls, ballInHandBehindHeadString)) {
      setCuePlaceValid(false);
      flashBanner('Beyaz top diğer toplardan ve deliklerden uzak geçerli bir noktada olmalı.', 2600);
      return;
    }

    setBalls((prev) =>
      prev.map((b) =>
        b.id === 0
          ? {
              ...b,
              x: resolved.x,
              z: resolved.z,
              y: BALL_RADIUS,
              vx: 0,
              vz: 0,
              wx: 0,
              wy: 0,
              wz: 0,
              pocketed: false,
              pocketId: null,
            }
          : b
      )
    );
    setPlacedCuePos({ x: resolved.x, z: resolved.z });
    setCuePlaceValid(true);
    setBihConfirmedTurn(currentTurnNumber);
    broadcastAimThrottled(aimAngle, 0, spinX, spinY, calledPocket, resolved.x, resolved.z);
    flashBanner('Beyaz top yerleştirildi · Şimdi vuruş açını ayarla.', 2200);
  };

  // Antrenman masasını sıfırla
  const handleResetPractice = () => {
    const fresh = createInitialRack();
    setBalls(fresh);
    setAimAngle(0);
    setSpinX(0);
    setSpinY(0);
    setPullPower(0);
    setPlacedCuePos(null);
    setCuePlaceValid(true);
    setBihConfirmedTurn(null);
    setIsShootingLocal(false);
    setPracticeRules((prev) => ({
      ...prev,
      turnNumber: 1,
      turnPhase: 'aiming',
      isBreakShot: true,
      player1Score: 0,
      winnerId: null,
      winReason: null,
    }));
    flashBanner('Antrenman masası yenilendi.', 1800);
  };

  // Maç sonucunu sohbete paylaş
  const handleShareMatchResult = async () => {
    if (!match || !user || sharingResult) return;
    setSharingResult(true);
    try {
      const oppId = match.player1_id === user.id ? match.player2_id : match.player1_id;
      const convId = match.conversation_id || (await createOrGetDirectConversation(oppId));
      const winnerName =
        match.winner_id === match.player1_id
          ? match.player1?.display_name || 'Oyuncu 1'
          : match.player2?.display_name || 'Oyuncu 2';
      await sendChatMessage({
        conversationId: convId,
        senderId: user.id,
        messageType: 'text',
        body: `🎱 3D Bilardo Maç Sonucu · Kazanan: ${winnerName} (${match.player1_score} - ${match.player2_score})`,
        metadata: {
          reka_game_card: {
            kind: 'billiards_result',
            matchId: match.id,
            player1Name: match.player1?.display_name || 'Oyuncu 1',
            player2Name: match.player2?.display_name || 'Oyuncu 2',
            player1Score: match.player1_score,
            player2Score: match.player2_score,
            winnerId: match.winner_id,
            winnerName,
            winReasonLabel: formatWinReasonLabel(match.win_reason),
            durationSeconds: matchElapsedSec,
          },
        },
      });
      flashBanner('Maç sonucu sohbete paylaşıldı!', 2600);
      navigate(`/messages/${convId}`);
    } catch {
      flashBanner('Maç sonucu paylaşılamadı.', 2600);
    } finally {
      setSharingResult(false);
    }
  };

  // Rövanş iste / kabul et
  const handleRematch = async () => {
    if (!match || rematchBusy) return;
    setRematchBusy(true);
    try {
      const res = await supabaseBilliardsTransport.requestRematch(match.id);
      if (res.id !== match.id) {
        navigate(`/games/billiards/${res.id}`, { replace: true });
      } else {
        setMatch(res);
        flashBanner('Rövanş isteği gönderildi! Rakibin onayı bekleniyor.', 3200);
      }
    } catch (err) {
      flashBanner(formatBilliardsErrorMessage(err), 3000);
    } finally {
      setRematchBusy(false);
    }
  };

  // Teslim ol / Ayrıl
  const handleSurrender = async () => {
    setConfirmExitOpen(false);
    if (isPractice) {
      navigate('/games');
      return;
    }
    if (!match) {
      navigate('/games');
      return;
    }
    try {
      if (match.status === 'pending') {
        await supabaseBilliardsTransport.cancelInvite(match.id);
        navigate('/games');
      } else if (match.status === 'active') {
        const fin = await supabaseBilliardsTransport.surrenderMatch(match.id, false);
        setMatch(fin);
      } else {
        navigate('/games');
      }
    } catch (err) {
      flashBanner(formatBilliardsErrorMessage(err), 3000);
    }
  };

  // Görüntülenecek oyuncular
  const p1Display = isPractice
    ? {
        id: myId,
        display_name: profile?.display_name || 'Sen',
        username: profile?.username || 'oyuncu',
        avatar_url: resolveAvatarUrl(profile) ?? null,
      }
    : match?.player1 || {
        id: match?.player1_id || 'p1',
        display_name: 'Oyuncu 1',
        username: 'oyuncu1',
        avatar_url: null,
      };

  const p2Display = isPractice
    ? {
        id: 'practice',
        display_name: 'Serbest Masa',
        username: 'antrenman',
        avatar_url: null,
      }
    : match?.player2 || {
        id: match?.player2_id || 'p2',
        display_name: 'Rakip',
        username: 'rakip',
        avatar_url: null,
      };

  // Hata ekranı (uygulama asla çökmez)
  if (fatalError) {
    return (
      <div className="reka-bil-screen reka-bil-state-shell">
        <div className="reka-bil-state-card">
          <div className="reka-bil-state-icon reka-bil-state-icon--warn">
            <AlertCircle size={30} />
          </div>
          <h2>Bilardo Masası Açılamadı</h2>
          <p>{fatalError}</p>
          <div className="reka-bil-state-actions">
            <button
              type="button"
              className="reka-bil-btn reka-bil-btn--primary"
              onClick={() => {
                setFatalError(null);
                if (isPractice) window.location.reload();
                else void loadMatch();
              }}
            >
              <RefreshCw size={16} />
              <span>Tekrar Dene</span>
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

  // Bekleyen davet ekranı (davet eden bekliyor veya davet edilen kabul edecek)
  if (!isPractice && match && match.status === 'pending') {
    const amInvitee = match.player2_id === user?.id;
    return (
      <div className="reka-bil-screen reka-bil-state-shell">
        <div className="reka-bil-state-card">
          <div className="reka-bil-lobby-avatars">
            <RekaAvatar
              src={p1Display.avatar_url}
              displayName={p1Display.display_name}
              username={p1Display.username}
              size={54}
            />
            <span className="reka-bil-vs-pill">1v1</span>
            <RekaAvatar
              src={p2Display.avatar_url}
              displayName={p2Display.display_name}
              username={p2Display.username}
              size={54}
            />
          </div>
          <h2>{amInvitee ? '3D Bilardo Daveti' : 'Rakip Bekleniyor...'}</h2>
          <p>
            {amInvitee
              ? `@${p1Display.username} seni canlı 1v1 8-Top Bilardo maçına davet etti.`
              : `@${p2Display.username} daveti kabul ettiğinde 3D masa otomatik açılacak.`}
          </p>

          {amInvitee ? (
            <div className="reka-bil-state-actions">
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--primary"
                onClick={() => {
                  void supabaseBilliardsTransport
                    .respondInvite(match.id, 'accept')
                    .then((m) => {
                      setMatch(m);
                      setBalls(cloneBalls(m.balls_json));
                    })
                    .catch((e) => flashBanner(formatBilliardsErrorMessage(e)));
                }}
              >
                <Check size={16} />
                <span>Oyuna Gir</span>
              </button>
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--ghost"
                onClick={() => {
                  void supabaseBilliardsTransport
                    .respondInvite(match.id, 'decline')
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
                onClick={() => void handleSurrender()}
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

  // İptal / reddedildi durumu
  if (!isPractice && match && (match.status === 'declined' || match.status === 'cancelled')) {
    return (
      <div className="reka-bil-screen reka-bil-state-shell">
        <div className="reka-bil-state-card">
          <div className="reka-bil-state-icon">🎱</div>
          <h2>{match.status === 'declined' ? 'Davet Reddedildi' : 'Davet İptal Edildi'}</h2>
          <p>İstersen Oyun Merkezi’nden yeni bir 1v1 maç başlatabilir veya antrenman yapabilirsin.</p>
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

  const isMatchFinished = isPractice
    ? Boolean(practiceRules.winnerId)
    : match?.status === 'finished';

  const effectiveAimAngle = isMyTurn ? aimAngle : opponentAim?.angle ?? aimAngle;
  const effectivePullPower = isMyTurn ? pullPower : opponentAim?.pullPower ?? 0;
  const showCueOnTable =
    !isMatchFinished &&
    !isShootingLocal &&
    !ballInHandActive &&
    (isMyTurn || Boolean(opponentAim));

  const opponentDisconnectedWarning = !isPractice && match?.status === 'active' && opponentOfflineSec >= 20;
  const canClaimDisconnectWin = opponentOfflineSec >= RECONNECT_GRACE_SECONDS;

  return (
    <div className="reka-bil-screen">
      {/* Kaliteli 3D Yükleme Ekranı */}
      {(!sceneReady || loadingMatch) && (
        <div className="reka-bil-loading-overlay" aria-busy="true">
          <div className="reka-bil-loading-card">
            <div className="reka-bil-loading-ball">8</div>
            <strong>3D Bilardo Salonu Hazırlanıyor</strong>
            <span>Çuha, toplar ve fizik motoru yükleniyor...</span>
            <Loader2 size={18} className="spin" />
          </div>
        </div>
      )}

      {/* Üst HUD Çubuğu (Reka Renk Paleti) */}
      <header className="reka-bil-topbar">
        <div className="reka-bil-topbar-left">
          <button
            type="button"
            className="reka-bil-icon-btn"
            onClick={() => {
              if (isPractice || isMatchFinished) navigate('/games');
              else setConfirmExitOpen(true);
            }}
            aria-label="Maçtan çık"
          >
            <ArrowLeft size={18} />
          </button>

          <div
            className={`reka-bil-player-pill ${
              rulesSnapshot.currentTurnUserId === p1Display.id && !isMatchFinished ? 'is-turn' : ''
            }`}
          >
            <RekaAvatar
              src={p1Display.avatar_url}
              displayName={p1Display.display_name}
              username={p1Display.username}
              size={30}
              disablePhotoPreview
            />
            <div className="reka-bil-player-meta">
              <strong>{p1Display.display_name}</strong>
              <span>
                {isPractice ? 'Antrenman' : formatGroupLabel(rulesSnapshot.player1Group)}
              </span>
            </div>
            <b className="reka-bil-score-badge">{rulesSnapshot.player1Score}</b>
          </div>
        </div>

        <div className="reka-bil-center-status">
          {!isPractice ? (
            <>
              <span className="reka-bil-timer-pill">
                <Clock size={12} />
                <span>{turnSecondsLeft}s</span>
              </span>
              <span
                className={`reka-bil-conn-dot ${connected ? 'is-online' : 'is-offline'}`}
                title={connected ? 'Canlı bağlı' : 'Yeniden bağlanıyor'}
              >
                {connected ? <Wifi size={12} /> : <WifiOff size={12} />}
              </span>
            </>
          ) : (
            <button
              type="button"
              className="reka-bil-mini-chip"
              onClick={handleResetPractice}
            >
              <RefreshCw size={12} />
              <span>Masayı Diz</span>
            </button>
          )}
        </div>

        <div className="reka-bil-topbar-right">
          {!isPractice && (
            <div
              className={`reka-bil-player-pill reka-bil-player-pill--right ${
                rulesSnapshot.currentTurnUserId === p2Display.id && !isMatchFinished ? 'is-turn' : ''
              }`}
            >
              <b className="reka-bil-score-badge">{rulesSnapshot.player2Score}</b>
              <div className="reka-bil-player-meta">
                <strong>{p2Display.display_name}</strong>
                <span>{formatGroupLabel(rulesSnapshot.player2Group)}</span>
              </div>
              <RekaAvatar
                src={p2Display.avatar_url}
                displayName={p2Display.display_name}
                username={p2Display.username}
                size={30}
                disablePhotoPreview
              />
            </div>
          )}
          <button
            type="button"
            className="reka-bil-icon-btn"
            onClick={() => setSettingsOpen(true)}
            aria-label="Bilardo ayarları"
          >
            <Settings size={17} />
          </button>
        </div>
      </header>

      {/* Cebe Giren / Kalan Toplar İnce Şeridi */}
      <div className="reka-bil-ball-strip">
        <div className="reka-bil-ball-strip-group">
          {[1, 2, 3, 4, 5, 6, 7].map((id) => {
            const pock = balls.find((b) => b.id === id)?.pocketed;
            return (
              <span
                key={id}
                className={`reka-bil-mini-ball ${pock ? 'is-pocketed' : ''}`}
                style={{ background: getBallHexColor(id) }}
              >
                {id}
              </span>
            );
          })}
        </div>
        <span
          className={`reka-bil-mini-ball reka-bil-mini-ball--eight ${
            balls.find((b) => b.id === 8)?.pocketed ? 'is-pocketed' : ''
          }`}
        >
          8
        </span>
        <div className="reka-bil-ball-strip-group">
          {[9, 10, 11, 12, 13, 14, 15].map((id) => {
            const pock = balls.find((b) => b.id === id)?.pocketed;
            return (
              <span
                key={id}
                className={`reka-bil-mini-ball reka-bil-mini-ball--stripe ${pock ? 'is-pocketed' : ''}`}
                style={{ borderColor: getBallHexColor(id), color: '#1e293b' }}
              >
                {id}
              </span>
            );
          })}
        </div>
      </div>

      {/* 3D MASA SAHNESİ */}
      <div className="reka-bil-stage">
        <BilliardsCanvas3D
          ref={canvasRef}
          balls={balls}
          aimAngle={effectiveAimAngle}
          pullPower={effectivePullPower}
          spinX={isMyTurn ? spinX : opponentAim?.spinX ?? 0}
          spinY={isMyTurn ? spinY : opponentAim?.spinY ?? 0}
          showCue={showCueOnTable}
          showAimGuide={settings.showAimGuide && isMyTurn}
          canInteractAim={canShootNow || ballInHandActive}
          cameraOrbitMode={cameraOrbitMode || !isMyTurn}
          ballInHandActive={ballInHandActive}
          ballInHandBehindHeadString={ballInHandBehindHeadString}
          needCalledPocket={needCalledPocket}
          calledPocket={calledPocket}
          onAimAngleChange={handleAimAngleChange}
          onCueBallMove={(x, z, valid) => {
            setPlacedCuePos({ x, z });
            setCuePlaceValid(valid);
            setBalls((prev) =>
              prev.map((b) =>
                b.id === 0
                  ? {
                      ...b,
                      x,
                      z,
                      y: BALL_RADIUS,
                      vx: 0,
                      vz: 0,
                      wx: 0,
                      wy: 0,
                      wz: 0,
                      pocketed: false,
                      pocketId: null,
                    }
                  : b
              )
            );
            broadcastAimThrottled(aimAngle, 0, spinX, spinY, calledPocket, x, z);
          }}
          onSelectCalledPocket={(pkId) => {
            setCalledPocket(pkId);
            const pk = POCKETS.find((p) => p.id === pkId);
            if (pk) flashBanner(`8-Top hedef cebi seçildi: ${pk.label}`, 2200);
          }}
          onShotPhysicsComplete={(summary) => void handleShotPhysicsComplete(summary)}
          onReady={() => setSceneReady(true)}
          onWebGLError={(msg) => setFatalError(msg)}
        />

        {/* Canlı Durum Bildirimleri & Rakip Oynuyor Afişi */}
        <div className="reka-bil-floating-banners">
          {!connected && (
            <div className="reka-bil-toast reka-bil-toast--warn">
              <WifiOff size={14} />
              <span>Bağlantı zayıf · Son bilinen masa durumu gösteriliyor, yeniden bağlanılıyor...</span>
            </div>
          )}

          {opponentDisconnectedWarning && (
            <div className="reka-bil-toast reka-bil-toast--warn">
              <span>
                Rakibin bağlantısı kesildi ({Math.max(0, RECONNECT_GRACE_SECONDS - opponentOfflineSec)}s bekleme)
              </span>
              {canClaimDisconnectWin && match && (
                <button
                  type="button"
                  className="reka-bil-toast-action"
                  onClick={() => {
                    void supabaseBilliardsTransport
                      .surrenderMatch(match.id, true)
                      .then(setMatch)
                      .catch((e) => flashBanner(formatBilliardsErrorMessage(e)));
                  }}
                >
                  Hükmen Bitir
                </button>
              )}
            </div>
          )}

          {!isPractice && !isMyTurn && match?.status === 'active' && (
            <div className="reka-bil-opponent-banner">
              <Eye size={14} />
              <span>
                <strong>Rakip oynuyor</strong> · Parmağınla kamerayı çevirip masayı izleyebilirsin
              </span>
            </div>
          )}

          {ballInHandActive && (
            <div className="reka-bil-bih-banner">
              <Hand size={15} />
              <span>
                Elde Top: Beyaz topu sürükle veya boş yere dokun{' '}
                {ballInHandBehindHeadString ? '(çizgi arkası)' : ''}
              </span>
              <button
                type="button"
                className="reka-bil-bih-confirm"
                disabled={!cuePlaceValid}
                onClick={handleConfirmCuePlacement}
              >
                Yerleştir
              </button>
            </div>
          )}

          {canRepositionCueBall && !isMatchFinished && (
            <div className="reka-bil-bih-banner reka-bil-bih-banner--reposition">
              <Hand size={14} />
              <span>Beyaz top hazır</span>
              <button
                type="button"
                className="reka-bil-bih-confirm"
                onClick={() => {
                  setBihConfirmedTurn(null);
                  setCameraOrbitMode(false);
                }}
              >
                Topu Taşı
              </button>
            </div>
          )}

          {needCalledPocket && (
            <div className="reka-bil-called-banner">
              <Crosshair size={14} />
              <span>
                {calledPocket !== null
                  ? `8-Top Hedef Cep: ${POCKETS[calledPocket]?.label}`
                  : '8-Top sırası! Masadan parlayan bir hedef cep seç'}
              </span>
            </div>
          )}

          {bannerMsg && <div className="reka-bil-toast">{bannerMsg}</div>}
        </div>

        {/* Sol Kamera Kontrolleri (Sabit & Stabil Görüş) */}
        <div className="reka-bil-camera-tools">
          <button
            type="button"
            className={`reka-bil-tool-btn ${cameraOrbitMode ? 'is-active' : ''}`}
            onClick={() => setCameraOrbitMode((v) => !v)}
            title={cameraOrbitMode ? 'Nişan moduna dön' : 'Kamerayı serbest incele'}
          >
            {cameraOrbitMode ? <Move size={16} /> : <Camera size={16} />}
            <span>{cameraOrbitMode ? 'İncele' : 'Nişan'}</span>
          </button>
          <button
            type="button"
            className={`reka-bil-tool-btn ${cameraPreset === 'diagonal' ? 'is-selected' : ''}`}
            onClick={() => {
              setCameraPreset('diagonal');
              canvasRef.current?.setCameraPreset('diagonal');
            }}
            title="Çapraz görünüm"
          >
            <Compass size={15} />
          </button>
          <button
            type="button"
            className={`reka-bil-tool-btn ${cameraPreset === 'top' ? 'is-selected' : ''}`}
            onClick={() => {
              setCameraPreset('top');
              canvasRef.current?.setCameraPreset('top');
            }}
            title="Kuş bakışı"
          >
            <Maximize2 size={15} />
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
        </div>

        {/* Sağ Geri Çekmeli Istaka Güç Çubuğu (Sıra sendeyken) */}
        {canShootNow && !isMatchFinished && (
          <div className="reka-bil-power-dock">
            <span className="reka-bil-power-pct">
              {Math.round(pullPower * 100)}%
            </span>
            <div
              ref={pullTrackRef}
              className={`reka-bil-power-track ${isPullingPower ? 'is-pulling' : ''}`}
              onPointerDown={handlePullStart}
              onPointerMove={handlePullMove}
              onPointerUp={handlePullEnd}
              onPointerCancel={handlePullEnd}
              role="slider"
              aria-label="Istakayı geriye çekerek vuruş gücü belirle"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(pullPower * 100)}
            >
              <div
                className="reka-bil-power-fill"
                style={{ height: `${Math.round(pullPower * 100)}%` }}
              />
              <div
                className="reka-bil-power-cue-knob"
                style={{ top: `${Math.round(pullPower * 76)}%` }}
              >
                <span className="reka-bil-power-cue-tip" />
                <span className="reka-bil-power-cue-shaft" />
              </div>
            </div>
            <span className="reka-bil-power-hint">Çek & Bırak</span>
          </div>
        )}

        {/* Falso (Beyaz Top Üzerinde Hedef Noktası) Popover */}
        {spinPickerOpen && canShootNow && (
          <div className="reka-bil-spin-popover">
            <div className="reka-bil-spin-head">
              <strong>Falso · {getSpinLabel(spinX, spinY)}</strong>
              <button
                type="button"
                className="reka-bil-spin-close"
                onClick={() => setSpinPickerOpen(false)}
              >
                <X size={15} />
              </button>
            </div>

            <div
              ref={spinBallRef}
              className="reka-bil-spin-ball"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                updateSpinFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (e.buttons === 1 || e.pointerType === 'touch') {
                  updateSpinFromPointer(e.clientX, e.clientY);
                }
              }}
            >
              <span className="reka-bil-spin-cross-h" />
              <span className="reka-bil-spin-cross-v" />
              <span
                className="reka-bil-spin-dot"
                style={{
                  left: `${50 + spinX * 38}%`,
                  top: `${50 - spinY * 38}%`,
                }}
              />
            </div>

            <div className="reka-bil-spin-presets">
              <button
                type="button"
                onClick={() => {
                  setSpinX(0);
                  setSpinY(0.85);
                }}
              >
                Üst
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpinX(0);
                  setSpinY(-0.85);
                }}
              >
                Alt
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpinX(-0.85);
                  setSpinY(0);
                }}
              >
                Sol
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpinX(0.85);
                  setSpinY(0);
                }}
              >
                Sağ
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpinX(0);
                  setSpinY(0);
                }}
              >
                Merkez
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Alt Kontrol Barı (Hassas Açı + Falso Düğmesi + Teslim/İpucu) */}
      <footer className="reka-bil-bottombar">
        {canShootNow && !isMatchFinished ? (
          <>
            <button
              type="button"
              className={`reka-bil-spin-trigger ${
                Math.abs(spinX) > 0.1 || Math.abs(spinY) > 0.1 ? 'has-spin' : ''
              }`}
              onClick={() => setSpinPickerOpen((v) => !v)}
              aria-label="Falso hedef noktası"
            >
              <span className="reka-bil-spin-mini-ball">
                <i
                  style={{
                    left: `${50 + spinX * 34}%`,
                    top: `${50 - spinY * 34}%`,
                  }}
                />
              </span>
              <span>{getSpinLabel(spinX, spinY)}</span>
            </button>

            <div className="reka-bil-fine-aim">
              <button
                type="button"
                className="reka-bil-nudge-btn"
                onClick={() => handleAimAngleChange(aimAngle - 0.025)}
                aria-label="Sola ince açı"
              >
                <RotateCcw size={15} />
              </button>
              <input
                type="range"
                min={-Math.PI}
                max={Math.PI}
                step={0.005}
                value={((aimAngle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI}
                onChange={(e) => handleAimAngleChange(Number(e.target.value))}
                className="reka-bil-aim-slider"
                aria-label="Hassas açı ayarı"
              />
              <button
                type="button"
                className="reka-bil-nudge-btn"
                onClick={() => handleAimAngleChange(aimAngle + 0.025)}
                aria-label="Sağa ince açı"
              >
                <RotateCw size={15} />
              </button>
            </div>

            {!isPractice && (
              <button
                type="button"
                className="reka-bil-surrender-chip"
                onClick={() => setConfirmExitOpen(true)}
                title="Teslim ol / Çık"
              >
                <Flag size={14} />
              </button>
            )}
          </>
        ) : (
          <div className="reka-bil-bottom-status">
            {isShootingLocal ? (
              <span>Toplar hareket halinde · Tüm toplar durunca sıra güncellenecek</span>
            ) : ballInHandActive ? (
              <span>Beyaz topu masa üzerinde boş bir noktaya taşıyıp “Yerleştir” butonuna bas</span>
            ) : (
              <span>
                Sıra <strong>{p1Display.id === rulesSnapshot.currentTurnUserId ? p1Display.display_name : p2Display.display_name}</strong> oyuncusunda · Masayı inceleyebilirsin
              </span>
            )}
          </div>
        )}
      </footer>

      {/* Ayarlar Modalı (Hedef Çizgisi + Ses Seviyesi) */}
      {settingsOpen && (
        <div className="reka-bil-modal-backdrop" onClick={() => setSettingsOpen(false)}>
          <div className="reka-bil-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="reka-bil-modal-head">
              <h3>
                <SlidersHorizontal size={17} />
                <span>Bilardo Ayarları</span>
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
                <strong>Hedef Çizgisi & Çarpışma Tahmini</strong>
                <span>İlk temas yön çizgisini ve hayalet topu göster</span>
              </div>
              <input
                type="checkbox"
                checked={settings.showAimGuide}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, showAimGuide: e.target.checked }))
                }
              />
            </label>

            <label className="reka-bil-setting-row">
              <div>
                <strong>Ses Efektleri</strong>
                <span>Istaka, top çarpışması, bant ve cep sesleri</span>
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

            <div className="reka-bil-controls-help">
              <strong>Kontroller</strong>
              <p>
                Dokunmatik/Fare: Masa üstünde sürükleyerek nişan al, sağ çubuğu geriye çekip bırak.
                Klavye: ← → açı, W/A/S/D falso, Boşluk (basılı tutup bırak) vuruş, C kamera.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Çıkış / Teslim Ol Onayı */}
      {confirmExitOpen && (
        <div className="reka-bil-modal-backdrop" onClick={() => setConfirmExitOpen(false)}>
          <div className="reka-bil-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3>Maçtan Ayrıl / Teslim Ol</h3>
            <p className="reka-bil-modal-desc">
              Aktif 1v1 maçtan çıkarsan rakibin hükmen galip sayılır. İstersen sohbete dönüp 45 saniye içinde geri de bağlanabilirsin.
            </p>
            <div className="reka-bil-state-actions">
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--danger"
                onClick={() => void handleSurrender()}
              >
                <Flag size={15} />
                <span>Teslim Ol ve Çık</span>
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

      {/* Maç Sonu Ekranı (Kazanan, Skor, Rövanş, Ana Menüye Dön, Maç Paylaş) */}
      {isMatchFinished && (
        <div className="reka-bil-modal-backdrop">
          <div className="reka-bil-modal-card reka-bil-gameover-card">
            <div className="reka-bil-trophy-badge">
              <Trophy size={30} />
            </div>
            <h2>
              {isPractice
                ? 'Antrenman Tamamlandı!'
                : rulesSnapshot.winnerId === myId
                  ? 'Tebrikler, Kazandın!'
                  : 'Maç Sona Erdi'}
            </h2>
            <p className="reka-bil-win-reason">
              {formatWinReasonLabel(rulesSnapshot.winReason)}
            </p>

            <div className="reka-bil-final-scorebox">
              <div className="reka-bil-final-player">
                <RekaAvatar
                  src={p1Display.avatar_url}
                  displayName={p1Display.display_name}
                  username={p1Display.username}
                  size={44}
                />
                <span>{p1Display.display_name}</span>
                <strong>{rulesSnapshot.player1Score}</strong>
              </div>
              <div className="reka-bil-final-mid">
                <span>SKOR</span>
                {!isPractice && <small>{formatDurationClock(matchElapsedSec)}</small>}
              </div>
              {!isPractice && (
                <div className="reka-bil-final-player">
                  <RekaAvatar
                    src={p2Display.avatar_url}
                    displayName={p2Display.display_name}
                    username={p2Display.username}
                    size={44}
                  />
                  <span>{p2Display.display_name}</span>
                  <strong>{rulesSnapshot.player2Score}</strong>
                </div>
              )}
            </div>

            {!isPractice && (
              <p className="reka-bil-foul-summary">
                Fauller: {p1Display.display_name} ({rulesSnapshot.player1Fouls}) ·{' '}
                {p2Display.display_name} ({rulesSnapshot.player2Fouls})
              </p>
            )}

            <div className="reka-bil-gameover-actions">
              {isPractice ? (
                <button
                  type="button"
                  className="reka-bil-btn reka-bil-btn--primary"
                  onClick={handleResetPractice}
                >
                  <RefreshCw size={16} />
                  <span>Yeni Antrenman</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="reka-bil-btn reka-bil-btn--primary"
                    disabled={rematchBusy}
                    onClick={() => void handleRematch()}
                  >
                    <RefreshCw size={16} />
                    <span>
                      {match?.rematch_requested_by && match.rematch_requested_by !== myId
                        ? 'Rövanşı Kabul Et'
                        : match?.rematch_requested_by === myId
                          ? 'Rövanş Bekleniyor...'
                          : 'Rövanş İste'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="reka-bil-btn reka-bil-btn--secondary"
                    disabled={sharingResult}
                    onClick={() => void handleShareMatchResult()}
                  >
                    {sharingResult ? <Loader2 size={16} className="spin" /> : <Share2 size={16} />}
                    <span>Maç Paylaş</span>
                  </button>
                </>
              )}
              <button
                type="button"
                className="reka-bil-btn reka-bil-btn--ghost"
                onClick={() => navigate('/games')}
              >
                <Home size={16} />
                <span>Ana Menüye Dön</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
