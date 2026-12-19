import {
  LIAR_CAFE_BOMB_SECONDS,
  LIAR_CAFE_DEFAULT_PLAYERS,
  LIAR_CAFE_HAND_SIZE,
  LIAR_CAFE_MAX_PLAYERS,
  LIAR_CAFE_MIN_PLAYERS,
  LIAR_CAFE_TURN_SECONDS,
  LIAR_CARD_META,
  type LiarCafeBombResult,
  type LiarCafeChallengeOutcome,
  type LiarCafePhase,
  type LiarCard,
  type LiarCardType,
} from './types';

export interface PracticePlayerState {
  id: string;
  seatIndex: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isLocal: boolean;
  isBot: boolean;
  isHost: boolean;
  isReady: boolean;
  isAlive: boolean;
  hand: LiarCard[];
  bombWiresLeft: number;
  cutWires: number[];
  bluffsSucceeded: number;
  bluffsCaught: number;
  challengesWon: number;
  eliminatedOrder: number | null;
}

export interface PracticeMatchState {
  phase: LiarCafePhase;
  roundNumber: number;
  mainCard: LiarCardType;
  players: PracticePlayerState[];
  currentTurnId: string | null;
  lastPlayUserId: string | null;
  lastPlayCards: LiarCard[]; // Pratik modda sunucu sırlarını tutar — HUD'da reveal dışında gösterilmez
  lastPlayCount: number;
  tablePileCount: number;
  challengerId: string | null;
  challengeIsAuto: boolean;
  revealedCards: LiarCard[] | null;
  challengeOutcome: LiarCafeChallengeOutcome | null;
  punishedUserId: string | null;
  lastBombResult: LiarCafeBombResult | null;
  winnerId: string | null;
  lastActionSummary: string;
  turnDeadlineMs: number | null;
  phaseDeadlineMs: number | null;
  version: number;
}

const BOT_ROSTER: readonly { username: string; displayName: string }[] = [
  { username: 'barista_kaan', displayName: 'Kaan' },
  { username: 'blof_selin', displayName: 'Selin' },
  { username: 'kahve_mert', displayName: 'Mert' },
];

const CARD_TYPES: readonly LiarCardType[] = ['sun', 'moon', 'star'];

function cryptoRandInt(bound: number): number {
  if (bound <= 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / bound) * bound;
    while (true) {
      crypto.getRandomValues(buf);
      if (buf[0] < limit) return buf[0] % bound;
    }
  }
  return Math.floor(Math.random() * bound);
}

function shuffleDeck(cards: LiarCard[]): LiarCard[] {
  const arr = [...cards];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = cryptoRandInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function buildRoundDeck(roundNumber: number): LiarCard[] {
  const cards: LiarCard[] = [];
  for (const t of CARD_TYPES) {
    for (let i = 1; i <= 8; i += 1) {
      cards.push({ id: `r${roundNumber}-${t}-${i}`, type: t });
    }
  }
  return shuffleDeck(cards);
}

export function findNextEligiblePlayerId(
  players: readonly PracticePlayerState[],
  fromId: string,
  requireCards: boolean
): string | null {
  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const n = ordered.length;
  if (n === 0) return null;
  let startIdx = ordered.findIndex((p) => p.id === fromId);
  if (startIdx < 0) startIdx = 0;

  for (let step = 1; step <= n; step += 1) {
    const cand = ordered[(startIdx + step) % n];
    if (cand.isAlive && (!requireCards || cand.hand.length > 0)) {
      return cand.id;
    }
  }
  return null;
}

export function dealPracticeRound(
  basePlayers: PracticePlayerState[],
  roundNumber: number,
  starterId: string | null,
  prevVersion: number
): PracticeMatchState {
  const alive = basePlayers.filter((p) => p.isAlive);
  if (alive.length <= 1) {
    const winner = alive[0] || basePlayers[0];
    return {
      phase: 'finished',
      roundNumber,
      mainCard: 'sun',
      players: basePlayers.map((p) => ({ ...p, hand: [] })),
      currentTurnId: null,
      lastPlayUserId: null,
      lastPlayCards: [],
      lastPlayCount: 0,
      tablePileCount: 0,
      challengerId: null,
      challengeIsAuto: false,
      revealedCards: null,
      challengeOutcome: null,
      punishedUserId: null,
      lastBombResult: null,
      winnerId: winner?.id ?? null,
      lastActionSummary: `${winner?.displayName || 'Oyuncu'} masada kalan son kişi oldu ve kazandı!`,
      turnDeadlineMs: null,
      phaseDeadlineMs: null,
      version: prevVersion + 1,
    };
  }

  const mainCard = CARD_TYPES[cryptoRandInt(3)];
  const deck = buildRoundDeck(roundNumber);
  let cursor = 0;

  const players = basePlayers.map((p) => {
    if (!p.isAlive) {
      return { ...p, hand: [] };
    }
    const hand = deck.slice(cursor, cursor + LIAR_CAFE_HAND_SIZE);
    cursor += LIAR_CAFE_HAND_SIZE;
    return { ...p, hand };
  });

  const validStarter =
    players.find((p) => p.id === starterId && p.isAlive)?.id ??
    players.find((p) => p.isAlive)?.id ??
    null;

  return {
    phase: 'playing',
    roundNumber,
    mainCard,
    players,
    currentTurnId: validStarter,
    lastPlayUserId: null,
    lastPlayCards: [],
    lastPlayCount: 0,
    tablePileCount: 0,
    challengerId: null,
    challengeIsAuto: false,
    revealedCards: null,
    challengeOutcome: null,
    punishedUserId: null,
    lastBombResult: null,
    winnerId: null,
    lastActionSummary: `${roundNumber}. Tur başladı! Bu turun ana kartı: ${LIAR_CARD_META[mainCard].upperLabel}.`,
    turnDeadlineMs: Date.now() + LIAR_CAFE_TURN_SECONDS * 1000,
    phaseDeadlineMs: null,
    version: prevVersion + 1,
  };
}

export function createPracticeLiarCafeMatch(params: {
  myId: string;
  myUsername: string;
  myDisplayName: string;
  myAvatarUrl: string | null;
  playerCount?: number;
}): PracticeMatchState {
  const count = Math.max(
    LIAR_CAFE_MIN_PLAYERS,
    Math.min(LIAR_CAFE_MAX_PLAYERS, Math.floor(params.playerCount ?? LIAR_CAFE_DEFAULT_PLAYERS))
  );

  const players: PracticePlayerState[] = [
    {
      id: params.myId,
      seatIndex: 0,
      username: params.myUsername,
      displayName: params.myDisplayName,
      avatarUrl: params.myAvatarUrl,
      isLocal: true,
      isBot: false,
      isHost: true,
      isReady: true,
      isAlive: true,
      hand: [],
      bombWiresLeft: 3,
      cutWires: [],
      bluffsSucceeded: 0,
      bluffsCaught: 0,
      challengesWon: 0,
      eliminatedOrder: null,
    },
  ];

  for (let i = 1; i < count; i += 1) {
    const bot = BOT_ROSTER[(i - 1) % BOT_ROSTER.length];
    players.push({
      id: `bot-${i}`,
      seatIndex: i,
      username: bot.username,
      displayName: bot.displayName,
      avatarUrl: null,
      isLocal: false,
      isBot: true,
      isHost: false,
      isReady: true,
      isAlive: true,
      hand: [],
      bombWiresLeft: 3,
      cutWires: [],
      bluffsSucceeded: 0,
      bluffsCaught: 0,
      challengesWon: 0,
      eliminatedOrder: null,
    });
  }

  return dealPracticeRound(players, 1, params.myId, 0);
}

function executeChallengeInternal(
  state: PracticeMatchState,
  challengerId: string,
  isAuto: boolean
): PracticeMatchState {
  if (!state.lastPlayUserId || state.lastPlayCards.length === 0) return state;

  const accused = state.players.find((p) => p.id === state.lastPlayUserId);
  const challenger = state.players.find((p) => p.id === challengerId);
  const hasLie = state.lastPlayCards.some((c) => c.type !== state.mainCard);

  const outcome: LiarCafeChallengeOutcome = hasLie ? 'bluff_caught' : 'truth_verified';
  const punishedUserId = hasLie ? state.lastPlayUserId : challengerId;

  const updatedPlayers = state.players.map((p) => {
    if (hasLie) {
      if (p.id === challengerId) return { ...p, challengesWon: p.challengesWon + 1 };
      if (p.id === state.lastPlayUserId) return { ...p, bluffsCaught: p.bluffsCaught + 1 };
    } else if (p.id === state.lastPlayUserId) {
      return { ...p, bluffsSucceeded: p.bluffsSucceeded + 1 };
    }
    return p;
  });

  const summary = hasLie
    ? isAuto
      ? `Son kart kaldı! Otomatik sorgulamada ${accused?.displayName || 'oyuncu'} blöf yaparken yakalandı!`
      : `${challenger?.displayName || 'Oyuncu'} sorguladı! ${accused?.displayName || 'Oyuncu'} BLÖF YAKALANDI!`
    : isAuto
      ? `Son kart kaldı! Otomatik sorgulamada ${accused?.displayName || 'oyuncu'} tamamen doğru söyledi!`
      : `Kartlar doğru çıktı! ${challenger?.displayName || 'Oyuncu'} kendi bombasını kesecek!`;

  return {
    ...state,
    phase: 'reveal',
    players: updatedPlayers,
    challengerId,
    challengeIsAuto: isAuto,
    revealedCards: [...state.lastPlayCards],
    challengeOutcome: outcome,
    punishedUserId,
    turnDeadlineMs: null,
    phaseDeadlineMs: Date.now() + 3400,
    lastActionSummary: summary,
    version: state.version + 1,
  };
}

export function playPracticeCards(
  state: PracticeMatchState,
  actorId: string,
  cardIds: string[],
  isTimeoutAuto = false
): PracticeMatchState {
  if (state.phase !== 'playing' || state.currentTurnId !== actorId) return state;
  const uniqueIds = Array.from(new Set(cardIds)).slice(0, 3);
  if (uniqueIds.length < 1 || uniqueIds.length > 3) return state;

  const actor = state.players.find((p) => p.id === actorId);
  if (!actor || !actor.isAlive) return state;

  const played = actor.hand.filter((c) => uniqueIds.includes(c.id));
  if (played.length !== uniqueIds.length) return state;

  const newHand = actor.hand.filter((c) => !uniqueIds.includes(c.id));
  const updatedPlayers = state.players.map((p) =>
    p.id === actorId ? { ...p, hand: newHand } : p
  );

  const aliveWithCards = updatedPlayers.filter((p) => p.isAlive && p.hand.length > 0).length;
  const nextTurnId = findNextEligiblePlayerId(updatedPlayers, actorId, true);

  const nextState: PracticeMatchState = {
    ...state,
    players: updatedPlayers,
    lastPlayUserId: actorId,
    lastPlayCards: played,
    lastPlayCount: played.length,
    tablePileCount: state.tablePileCount + played.length,
    currentTurnId: nextTurnId,
    turnDeadlineMs: Date.now() + LIAR_CAFE_TURN_SECONDS * 1000,
    lastActionSummary: isTimeoutAuto
      ? `${actor.displayName} süresi doldu; otomatik 1 ${LIAR_CARD_META[state.mainCard].label} bıraktı.`
      : `${actor.displayName}, ${played.length} adet ${LIAR_CARD_META[state.mainCard].label} kartı iddia etti.`,
    version: state.version + 1,
  };

  // KURAL: Yalnızca 1 (veya 0) oyuncunun elinde kart kaldığında sistem otomatik sorgulama başlatır!
  if (aliveWithCards <= 1) {
    let autoChallenger = nextTurnId;
    if (!autoChallenger || autoChallenger === actorId) {
      autoChallenger = findNextEligiblePlayerId(updatedPlayers, actorId, false);
    }
    if (autoChallenger && autoChallenger !== actorId) {
      return executeChallengeInternal(nextState, autoChallenger, true);
    }
  }

  return nextState;
}

export function challengePracticePlay(
  state: PracticeMatchState,
  challengerId: string
): PracticeMatchState {
  if (state.phase !== 'playing') return state;
  if (state.currentTurnId !== challengerId) return state;
  if (!state.lastPlayUserId || state.lastPlayUserId === challengerId) return state;
  return executeChallengeInternal(state, challengerId, false);
}

export function advancePracticeAfterReveal(state: PracticeMatchState): PracticeMatchState {
  if (state.phase !== 'reveal' || !state.punishedUserId) return state;
  const punished = state.players.find((p) => p.id === state.punishedUserId);
  return {
    ...state,
    phase: 'bomb_cut',
    currentTurnId: state.punishedUserId,
    turnDeadlineMs: Date.now() + LIAR_CAFE_BOMB_SECONDS * 1000,
    phaseDeadlineMs: null,
    lastActionSummary: `${punished?.displayName || 'Oyuncu'} bombasından bir kablo kesmek zorunda!`,
    version: state.version + 1,
  };
}

export function cutPracticeBombWire(
  state: PracticeMatchState,
  actorId: string,
  wireIndex: 0 | 1 | 2,
  autoTimeout = false
): PracticeMatchState {
  if (state.phase !== 'bomb_cut' || state.punishedUserId !== actorId) return state;
  const pl = state.players.find((p) => p.id === actorId);
  if (!pl || !pl.isAlive || pl.cutWires.includes(wireIndex)) return state;

  const remaining = Math.max(1, pl.bombWiresLeft);
  // Kesin olasılık: 3 -> 1/3, 2 -> 1/2, 1 -> 1/1 (kesin patlama)
  const exploded = remaining <= 1 ? true : cryptoRandInt(remaining) === 0;
  const maxElim = state.players.reduce((m, p) => Math.max(m, p.eliminatedOrder ?? 0), 0);

  const updatedPlayers = state.players.map((p) => {
    if (p.id !== actorId) return p;
    if (exploded) {
      return {
        ...p,
        isAlive: false,
        bombWiresLeft: 0,
        cutWires: [...p.cutWires, wireIndex],
        hand: [],
        eliminatedOrder: maxElim + 1,
      };
    }
    return {
      ...p,
      bombWiresLeft: Math.max(1, remaining - 1),
      cutWires: [...p.cutWires, wireIndex],
    };
  });

  const wiresAfter = exploded ? 0 : Math.max(1, remaining - 1);
  const bombResult: LiarCafeBombResult = {
    user_id: actorId,
    wire_index: wireIndex,
    exploded,
    wires_before: remaining,
    wires_after: wiresAfter,
    auto_timeout: autoTimeout,
    at: Date.now(),
  };

  return {
    ...state,
    phase: 'bomb_result',
    players: updatedPlayers,
    lastBombResult: bombResult,
    turnDeadlineMs: null,
    phaseDeadlineMs: Date.now() + 3600,
    lastActionSummary: exploded
      ? `BOOM! ${pl.displayName} bombası patladı ve elendi!`
      : `${pl.displayName} kurtuldu! Kalan kablo: ${wiresAfter} (${wiresAfter === 2 ? 'sonraki risk 1/2' : 'son kablo kesin patlar!'}).`,
    version: state.version + 1,
  };
}

export function advancePracticeAfterBomb(state: PracticeMatchState): PracticeMatchState {
  if (state.phase !== 'bomb_result') return state;
  const alive = state.players.filter((p) => p.isAlive);
  if (alive.length <= 1) {
    return dealPracticeRound(state.players, state.roundNumber, null, state.version);
  }

  const punishedAlive = state.players.find(
    (p) => p.id === state.punishedUserId && p.isAlive
  );
  const starterId = punishedAlive
    ? punishedAlive.id
    : findNextEligiblePlayerId(state.players, state.punishedUserId || state.players[0].id, false);

  return dealPracticeRound(state.players, state.roundNumber + 1, starterId, state.version);
}

/**
 * Sıra süresi dolduğunda otomatik 1 kart oynar — KURAL GEREĞİ ASLA otomatik sorgulama yapmaz!
 */
export function applyPracticeTurnTimeout(state: PracticeMatchState): PracticeMatchState {
  if (state.phase === 'playing' && state.currentTurnId) {
    const actor = state.players.find((p) => p.id === state.currentTurnId);
    if (!actor || actor.hand.length === 0) return state;
    const preferred = actor.hand.find((c) => c.type === state.mainCard) || actor.hand[0];
    return playPracticeCards(state, actor.id, [preferred.id], true);
  }
  if (state.phase === 'bomb_cut' && state.punishedUserId) {
    const pl = state.players.find((p) => p.id === state.punishedUserId);
    if (!pl) return state;
    const uncut = ([0, 1, 2] as const).find((w) => !pl.cutWires.includes(w)) ?? 0;
    return cutPracticeBombWire(state, pl.id, uncut, true);
  }
  return state;
}

/**
 * Akıllı Blöf & Sorgulama Bot Kararı (Pratik mod için gerçekçi rakip davranışı)
 */
export function decideBotAction(
  state: PracticeMatchState,
  botId: string
): { action: 'challenge' } | { action: 'play'; cardIds: string[] } {
  const bot = state.players.find((p) => p.id === botId);
  if (!bot || bot.hand.length === 0) return { action: 'challenge' };

  const matching = bot.hand.filter((c) => c.type === state.mainCard);
  const others = bot.hand.filter((c) => c.type !== state.mainCard);

  // Sorgulama şansı hesabı (önceki hamle varsa)
  if (state.lastPlayUserId && state.lastPlayUserId !== botId && state.lastPlayCount > 0) {
    let suspicion = 0.14;
    if (state.lastPlayCount === 2) suspicion += 0.15;
    if (state.lastPlayCount === 3) suspicion += 0.36;
    if (matching.length >= 3) suspicion += 0.24; // Destede ana karttan az kalmış olabilir!
    if (state.tablePileCount >= 5) suspicion += 0.18;
    const prevPlayer = state.players.find((p) => p.id === state.lastPlayUserId);
    if (prevPlayer && prevPlayer.hand.length === 0) suspicion += 0.25;
    // Botun tek kablosu kaldıysa daha temkinli davranır
    if (bot.bombWiresLeft === 1) suspicion *= 0.65;

    if (Math.random() < Math.min(0.78, suspicion)) {
      return { action: 'challenge' };
    }
  }

  // Doğru kartı varsa genelde doğru oynar, bazen 1 blöf karıştırır
  if (matching.length > 0) {
    const playCount = Math.min(3, matching.length, Math.random() < 0.55 ? 1 : 2);
    const chosen = matching.slice(0, playCount).map((c) => c.id);
    if (chosen.length < 3 && others.length > 0 && Math.random() < 0.22) {
      chosen.push(others[0].id);
    }
    return { action: 'play', cardIds: chosen };
  }

  // Elinde hiç ana kart yoksa 1 veya 2 kartla blöf yap
  const bluffCount = Math.min(others.length, Math.random() < 0.7 ? 1 : 2);
  return {
    action: 'play',
    cardIds: others.slice(0, Math.max(1, bluffCount)).map((c) => c.id),
  };
}

export function pickBotBombWire(player: PracticePlayerState): 0 | 1 | 2 {
  const uncut = ([0, 1, 2] as const).filter((w) => !player.cutWires.includes(w));
  if (uncut.length === 0) return 0;
  return uncut[cryptoRandInt(uncut.length)];
}

export function getBombRiskFraction(wiresLeft: number): string {
  if (wiresLeft >= 3) return '1/3';
  if (wiresLeft === 2) return '1/2';
  if (wiresLeft === 1) return '1/1';
  return '0';
}
