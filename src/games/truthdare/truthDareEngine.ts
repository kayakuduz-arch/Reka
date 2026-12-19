import { validateTruthDareContent } from './safetyFilter';
import {
  DEFAULT_TRUTHDARE_SETTINGS,
  TRUTHDARE_MAX_PLAYERS,
  TRUTHDARE_MIN_PLAYERS,
  type TruthDareMatchState,
  type TruthDareMode,
  type TruthDarePlayer,
  type TruthDareReportReason,
  type TruthDareRoomSettings,
} from './types';

const PRACTICE_BOT_NAMES = [
  'Nil', 'Arda', 'Ece', 'Mert', 'Defne', 'Kerem', 'Zeynep', 'Berk', 'Selin', 'Can', 'Sude',
] as const;

export function createPracticeTruthDareLobby(params: {
  myId: string;
  myUsername: string;
  myDisplayName: string;
  myAvatarUrl: string | null;
  playerCount?: number;
  settings?: Partial<TruthDareRoomSettings>;
}): TruthDareMatchState {
  const count = Math.max(
    TRUTHDARE_MIN_PLAYERS,
    Math.min(TRUTHDARE_MAX_PLAYERS, params.playerCount ?? 6)
  );
  const settings: TruthDareRoomSettings = {
    ...DEFAULT_TRUTHDARE_SETTINGS,
    ...params.settings,
    maxPlayers: Math.max(count, params.settings?.maxPlayers ?? 8),
  };

  const players: TruthDarePlayer[] = [
    {
      id: params.myId,
      seatIndex: 0,
      username: params.myUsername || 'oyuncu',
      displayName: params.myDisplayName || 'Sen',
      avatarUrl: params.myAvatarUrl,
      isHost: true,
      isBot: false,
      isSpectator: false,
      isReady: true,
      online: true,
      isAfk: false,
      missedTurns: 0,
      score: 0,
      passesLeft: settings.passesPerPlayer,
      streak: 0,
      maxStreak: 0,
      truthCompleted: 0,
      dareCompleted: 0,
      passesUsed: 0,
      declinedCount: 0,
    },
  ];

  for (let i = 1; i < count; i += 1) {
    const name = PRACTICE_BOT_NAMES[(i - 1) % PRACTICE_BOT_NAMES.length];
    players.push({
      id: `tdbot-${i}`,
      seatIndex: i,
      username: name.toLocaleLowerCase('tr-TR'),
      displayName: name,
      avatarUrl: null,
      isHost: false,
      isBot: true,
      isSpectator: false,
      isReady: true,
      online: true,
      isAfk: false,
      missedTurns: 0,
      score: 0,
      passesLeft: settings.passesPerPlayer,
      streak: 0,
      maxStreak: 0,
      truthCompleted: 0,
      dareCompleted: 0,
      passesUsed: 0,
      declinedCount: 0,
    });
  }

  return {
    roomId: 'practice-truthdare',
    roomCode: 'REKA-3000',
    phase: 'lobby',
    roundNumber: 0,
    phaseEndsAtMs: 0,
    settings,
    players,
    currentRound: null,
    lastSpinnerIndex: -1,
    startedAtMs: null,
    finishedAtMs: null,
    moderationQueue: [],
    reporterRecentCount: {},
  };
}

export function getActiveSeatedPlayers(players: readonly TruthDarePlayer[]): TruthDarePlayer[] {
  return players.filter((p) => !p.isSpectator && !p.isAfk);
}

/**
 * Oyunu başlat (en az 3 oyuncu zorunlu!)
 */
export function startTruthDareMatch(
  state: TruthDareMatchState,
  nowMs = Date.now()
): TruthDareMatchState {
  const seated = state.players.filter((p) => !p.isSpectator);
  if (seated.length < TRUTHDARE_MIN_PLAYERS) {
    throw new Error(`NEED_PLAYERS: Oyunu başlatmak için en az ${TRUTHDARE_MIN_PLAYERS} oyuncu gerekir.`);
  }
  if (seated.length > TRUTHDARE_MAX_PLAYERS) {
    throw new Error(`TOO_MANY_PLAYERS: En fazla ${TRUTHDARE_MAX_PLAYERS} oyuncu olabilir.`);
  }

  const resetPlayers = state.players.map((p) => ({
    ...p,
    score: 0,
    passesLeft: state.settings.passesPerPlayer,
    streak: 0,
    maxStreak: 0,
    truthCompleted: 0,
    dareCompleted: 0,
    passesUsed: 0,
    declinedCount: 0,
    isAfk: false,
    missedTurns: 0,
  }));

  return {
    ...state,
    phase: 'spin',
    roundNumber: 1,
    startedAtMs: nowMs,
    finishedAtMs: null,
    phaseEndsAtMs: 0,
    players: resetPlayers,
    currentRound: null,
    lastSpinnerIndex: 0,
  };
}

/**
 * Şişeyi Çevir: Sunucu (veya pratik motor) A (arka uç) ve B (ağız ucu) eşleşmesini belirler!
 * A ve B her zaman iki farklı aktif (AFK olmayan) oyuncudur.
 */
export function spinTruthDareBottle(
  state: TruthDareMatchState,
  spinnerId: string,
  nowMs = Date.now(),
  forcedPair?: { askerId: string; targetId: string }
): { accepted: boolean; reason?: string; nextState: TruthDareMatchState } {
  if (state.phase !== 'spin') {
    return { accepted: false, reason: 'Şu an şişe çevirme aşamasında değil.', nextState: state };
  }
  const active = getActiveSeatedPlayers(state.players);
  if (active.length < 2) {
    return { accepted: false, reason: 'Yeterli aktif oyuncu yok.', nextState: state };
  }

  let asker: TruthDarePlayer;
  let target: TruthDarePlayer;

  if (forcedPair) {
    const a = active.find((p) => p.id === forcedPair.askerId);
    const b = active.find((p) => p.id === forcedPair.targetId && p.id !== forcedPair.askerId);
    if (!a || !b) {
      return { accepted: false, reason: 'Geçersiz eşleşme.', nextState: state };
    }
    asker = a;
    target = b;
  } else {
    const aIdx = Math.floor(Math.random() * active.length);
    let bIdx = Math.floor(Math.random() * (active.length - 1));
    if (bIdx >= aIdx) bIdx += 1;
    asker = active[aIdx];
    target = active[bIdx];
  }

  return {
    accepted: true,
    nextState: {
      ...state,
      phase: 'choose_mode',
      phaseEndsAtMs: nowMs + (state.settings.chooseSeconds + 4) * 1000, // +4sn 3D şişe dönüş süresi
      currentRound: {
        roundNumber: state.roundNumber,
        spinnerId,
        askerId: asker.id,
        targetId: target.id,
        bottleSeed: 4 + Math.floor(Math.random() * 4),
        mode: null,
        promptText: null,
        answerText: null,
        answerIsVoice: false,
        targetMarkedDone: false,
        outcome: 'pending',
        outcomeNote: null,
        pointsAwarded: 0,
        streakAchieved: 0,
      },
    },
  };
}

/**
 * B oyuncusu DOĞRULUK veya CESARET seçer
 */
export function chooseTruthOrDareMode(
  state: TruthDareMatchState,
  userId: string,
  mode: TruthDareMode,
  nowMs = Date.now()
): { accepted: boolean; reason?: string; nextState: TruthDareMatchState } {
  if (state.phase !== 'choose_mode' || !state.currentRound) {
    return { accepted: false, reason: 'Seçim aşaması aktif değil.', nextState: state };
  }
  if (state.currentRound.targetId !== userId) {
    return { accepted: false, reason: 'Yalnızca şişenin gösterdiği oyuncu seçim yapabilir.', nextState: state };
  }

  return {
    accepted: true,
    nextState: {
      ...state,
      phase: 'write_prompt',
      phaseEndsAtMs: nowMs + state.settings.writeSeconds * 1000,
      currentRound: {
        ...state.currentRound,
        mode,
      },
    },
  };
}

/**
 * A oyuncusu kendi DOĞRULUK sorusunu veya CESARET görevini yazar (otomatik güvenlik filtresinden geçer!)
 */
export function submitCustomPrompt(
  state: TruthDareMatchState,
  userId: string,
  text: string,
  nowMs = Date.now()
): { accepted: boolean; reason?: string; blockedBySafety?: boolean; nextState: TruthDareMatchState } {
  if (state.phase !== 'write_prompt' || !state.currentRound || !state.currentRound.mode) {
    return { accepted: false, reason: 'Görev yazma aşaması aktif değil.', nextState: state };
  }
  if (state.currentRound.askerId !== userId) {
    return { accepted: false, reason: 'Yalnızca görevi veren oyuncu yazabilir.', nextState: state };
  }

  const check = validateTruthDareContent(text, state.currentRound.mode);
  if (!check.allowed) {
    return {
      accepted: false,
      blockedBySafety: check.category !== 'too_short' && check.category !== 'too_long',
      reason: check.message,
      nextState: state,
    };
  }

  const durationSec =
    state.currentRound.mode === 'truth'
      ? state.settings.answerSeconds
      : state.settings.dareSeconds;

  return {
    accepted: true,
    nextState: {
      ...state,
      phase: 'perform',
      phaseEndsAtMs: nowMs + durationSec * 1000,
      currentRound: {
        ...state.currentRound,
        promptText: text.trim(),
        answerText: null,
        answerIsVoice: false,
        targetMarkedDone: false,
      },
    },
  };
}

/**
 * B oyuncusu cevabını tamamlar ("CEVABIM TAMAM") veya cesaret görevini bitirdiğini işaretler ("YAPTIM").
 * Görev otomatik tamamlanmaz — A oyuncusunun onayına (review) gider!
 */
export function markTargetCompleted(
  state: TruthDareMatchState,
  userId: string,
  payload: { answerText?: string; answerIsVoice?: boolean },
  nowMs = Date.now()
): { accepted: boolean; reason?: string; nextState: TruthDareMatchState } {
  if (state.phase !== 'perform' || !state.currentRound || !state.currentRound.mode) {
    return { accepted: false, reason: 'Görev gerçekleştirme aşaması aktif değil.', nextState: state };
  }
  if (state.currentRound.targetId !== userId) {
    return { accepted: false, reason: 'Yalnızca görevi alan oyuncu tamamlandı işaretleyebilir.', nextState: state };
  }

  if (state.currentRound.mode === 'truth') {
    const clean = (payload.answerText || '').trim();
    if (!payload.answerIsVoice && clean.length < 1) {
      return { accepted: false, reason: 'Lütfen cevabını yaz.', nextState: state };
    }
    return {
      accepted: true,
      nextState: {
        ...state,
        phase: 'review',
        phaseEndsAtMs: nowMs + 30_000,
        currentRound: {
          ...state.currentRound,
          answerText: clean || '[Sesli Cevap]',
          answerIsVoice: Boolean(payload.answerIsVoice),
          targetMarkedDone: true,
        },
      },
    };
  }

  return {
    accepted: true,
    nextState: {
      ...state,
      phase: 'review',
      phaseEndsAtMs: nowMs + 30_000,
      currentRound: {
        ...state.currentRound,
        targetMarkedDone: true,
      },
    },
  };
}

/**
 * B oyuncusu PAS hakkı kullanır (varsayılan 2 hak).
 * action = 'rewrite' -> A yeni soru/görev yazar; action = 'skip' -> tur geçilir (0 puan, ceza yok).
 */
export function useTargetPass(
  state: TruthDareMatchState,
  userId: string,
  action: 'rewrite' | 'skip' = 'skip',
  nowMs = Date.now()
): { accepted: boolean; reason?: string; nextState: TruthDareMatchState } {
  if (state.phase !== 'perform' || !state.currentRound) {
    return { accepted: false, reason: 'Şu an pas kullanılamaz.', nextState: state };
  }
  if (state.currentRound.targetId !== userId) {
    return { accepted: false, reason: 'Yalnızca hedef oyuncu pas kullanabilir.', nextState: state };
  }
  const target = state.players.find((p) => p.id === userId);
  if (!target || target.passesLeft <= 0) {
    return { accepted: false, reason: 'Pas hakkın kalmadı.', nextState: state };
  }

  const players = state.players.map((p) =>
    p.id === userId
      ? { ...p, passesLeft: p.passesLeft - 1, passesUsed: p.passesUsed + 1, streak: 0 }
      : p
  );

  if (action === 'rewrite') {
    return {
      accepted: true,
      nextState: {
        ...state,
        phase: 'write_prompt',
        phaseEndsAtMs: nowMs + state.settings.writeSeconds * 1000,
        players,
        currentRound: {
          ...state.currentRound,
          promptText: null,
          answerText: null,
          targetMarkedDone: false,
        },
      },
    };
  }

  return {
    accepted: true,
    nextState: {
      ...state,
      phase: 'round_result',
      phaseEndsAtMs: nowMs + 4200,
      players,
      currentRound: {
        ...state.currentRound,
        outcome: 'passed',
        outcomeNote: `${target.displayName} pas hakkını kullandı.`,
        pointsAwarded: 0,
      },
    },
  };
}

/**
 * B oyuncusu istemediği bir görevi HER ZAMAN reddedebilir (0 puan, ceza/rapor yok!).
 */
export function declineTargetTask(
  state: TruthDareMatchState,
  userId: string,
  nowMs = Date.now()
): { accepted: boolean; reason?: string; nextState: TruthDareMatchState } {
  if (state.phase !== 'perform' || !state.currentRound) {
    return { accepted: false, reason: 'Şu an görev reddedilemez.', nextState: state };
  }
  if (state.currentRound.targetId !== userId) {
    return { accepted: false, reason: 'Yalnızca hedef oyuncu görevi reddedebilir.', nextState: state };
  }
  const target = state.players.find((p) => p.id === userId);
  const players = state.players.map((p) =>
    p.id === userId
      ? { ...p, declinedCount: p.declinedCount + 1, streak: 0 }
      : p
  );

  return {
    accepted: true,
    nextState: {
      ...state,
      phase: 'round_result',
      phaseEndsAtMs: nowMs + 4200,
      players,
      currentRound: {
        ...state.currentRound,
        outcome: 'declined',
        outcomeNote: `${target?.displayName || 'Oyuncu'} görevi reddetti.`,
        pointsAwarded: 0,
      },
    },
  };
}

/**
 * Görevi veren A oyuncusu sonucu onaylar:
 *  - approved = true  -> Görev tamamlandı (+1 Doğruluk / +2 Cesaret, seri güncellenir)
 *  - approved = false -> SADECE TAMAMLANMADI (0 puan, hesap cezası veya moderasyon raporu YOK!)
 */
export function reviewTargetCompletion(
  state: TruthDareMatchState,
  reviewerId: string,
  approved: boolean,
  nowMs = Date.now()
): { accepted: boolean; reason?: string; nextState: TruthDareMatchState } {
  if (state.phase !== 'review' || !state.currentRound || !state.currentRound.mode) {
    return { accepted: false, reason: 'Onay aşaması aktif değil.', nextState: state };
  }
  if (state.currentRound.askerId !== reviewerId) {
    return { accepted: false, reason: 'Son onay yalnızca görevi veren oyuncuya aittir.', nextState: state };
  }

  const targetId = state.currentRound.targetId;
  const mode = state.currentRound.mode;
  const pts = approved && state.settings.scoringEnabled ? (mode === 'dare' ? 2 : 1) : 0;
  let achievedStreak = 0;

  const players = state.players.map((p) => {
    if (p.id !== targetId) return p;
    if (approved) {
      const nextStreak = p.streak + 1;
      achievedStreak = nextStreak;
      return {
        ...p,
        score: p.score + pts,
        streak: nextStreak,
        maxStreak: Math.max(p.maxStreak, nextStreak),
        truthCompleted: p.truthCompleted + (mode === 'truth' ? 1 : 0),
        dareCompleted: p.dareCompleted + (mode === 'dare' ? 1 : 0),
        missedTurns: 0,
      };
    }
    return {
      ...p,
      streak: 0,
    };
  });

  return {
    accepted: true,
    nextState: {
      ...state,
      phase: 'round_result',
      phaseEndsAtMs: nowMs + 4500,
      players,
      currentRound: {
        ...state.currentRound,
        outcome: approved ? 'completed' : 'not_completed',
        outcomeNote: approved
          ? 'Görev tamamlandı.'
          : 'Görev tamamlanmamış olarak işaretlendi.',
        pointsAwarded: pts,
        streakAchieved: achievedStreak,
      },
    },
  };
}

/**
 * Ayrı Moderasyon Raporu Gönder (Otomatik ceza YOK — yalnızca inceleme kuyruğuna eklenir!
 * Sürekli asılsız/spam rapor yapan oyuncuları da sınırlar.)
 */
export function submitModerationReport(
  state: TruthDareMatchState,
  params: {
    reporterId: string;
    reportedUserId: string;
    reason: TruthDareReportReason;
    note?: string;
  },
  nowMs = Date.now()
): { accepted: boolean; reason?: string; nextState: TruthDareMatchState } {
  if (params.reporterId === params.reportedUserId) {
    return { accepted: false, reason: 'Kendini raporlayamazsın.', nextState: state };
  }
  const prevCount = state.reporterRecentCount[params.reporterId] ?? 0;
  if (prevCount >= 3) {
    return {
      accepted: false,
      reason: 'Bu maçta çok fazla rapor gönderdin; suistimal koruması nedeniyle yeni rapor sınırlandırıldı.',
      nextState: state,
    };
  }

  const r = state.currentRound;
  const record = {
    id: `rep-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    matchId: state.roomId,
    roundNumber: r?.roundNumber ?? state.roundNumber,
    reporterId: params.reporterId,
    reportedUserId: params.reportedUserId,
    askerId: r?.askerId ?? params.reporterId,
    targetId: r?.targetId ?? params.reportedUserId,
    mode: r?.mode ?? null,
    promptText: r?.promptText ?? null,
    answerText: r?.answerText ?? null,
    reason: params.reason,
    note: (params.note || '').trim().slice(0, 200),
    status: 'queued_for_review' as const,
    createdAtMs: nowMs,
  };

  return {
    accepted: true,
    nextState: {
      ...state,
      moderationQueue: [...state.moderationQueue, record],
      reporterRecentCount: {
        ...state.reporterRecentCount,
        [params.reporterId]: prevCount + 1,
      },
    },
  };
}

/**
 * Bir sonraki tura geç veya toplam tur dolduysa maçı bitir
 */
export function advanceToNextSpinOrFinish(
  state: TruthDareMatchState,
  nowMs = Date.now()
): TruthDareMatchState {
  const limit = state.settings.totalRounds;
  if (limit > 0 && state.roundNumber >= limit) {
    return {
      ...state,
      phase: 'finished',
      finishedAtMs: nowMs,
      phaseEndsAtMs: 0,
    };
  }

  const seated = getActiveSeatedPlayers(state.players);
  const nextSpinner = seated.length > 0 ? (state.lastSpinnerIndex + 1) % seated.length : 0;

  return {
    ...state,
    phase: 'spin',
    roundNumber: state.roundNumber + 1,
    lastSpinnerIndex: nextSpinner,
    phaseEndsAtMs: 0,
    currentRound: null,
  };
}

/**
 * Süre aşımında AFK sayacını artırır ve 2 tur hareketsiz kalan oyuncuyu AFK işaretler
 */
export function handlePhaseTimeout(
  state: TruthDareMatchState,
  nowMs = Date.now()
): TruthDareMatchState {
  if (!state.currentRound) return state;
  const offenderId =
    state.phase === 'choose_mode' || state.phase === 'perform'
      ? state.currentRound.targetId
      : state.phase === 'write_prompt' || state.phase === 'review'
        ? state.currentRound.askerId
        : null;

  const players = state.players.map((p) => {
    if (p.id !== offenderId) return p;
    const missed = p.missedTurns + 1;
    return {
      ...p,
      missedTurns: missed,
      isAfk: !p.isBot && missed >= 2,
      streak: 0,
    };
  });

  return {
    ...state,
    phase: 'round_result',
    phaseEndsAtMs: nowMs + 3500,
    players,
    currentRound: {
      ...state.currentRound,
      outcome: 'timeout',
      outcomeNote: 'Süre dolduğu için tur geçildi.',
      pointsAwarded: 0,
    },
  };
}
