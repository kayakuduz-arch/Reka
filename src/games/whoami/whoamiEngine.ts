import { getWhoAmIBoard, pickRandomBoardId } from './boardsData';
import { findBoardQuestion, getQuestionsForBoard } from './questionsData';
import {
  WHOAMI_ANSWER_SECONDS,
  WHOAMI_CHARACTERS_PER_BOARD,
  WHOAMI_MAX_GUESSES,
  WHOAMI_QUESTION_SECONDS,
  type WhoAmIMatchState,
  type WhoAmIPlayerProfile,
} from './types';

export interface PrivateBoardNotes {
  eliminatedIds: number[];
  undoStack: Array<{ characterId: number; prevClosed: boolean }>;
}

export function createInitialBoardNotes(): PrivateBoardNotes {
  return { eliminatedIds: [], undoStack: [] };
}

/**
 * Manuel kart kapatma / tekrar açma (Yalnızca oyuncunun kendi not sistemidir; rakibe ASLA gönderilmez!)
 */
export function toggleManualElimination(
  notes: PrivateBoardNotes,
  characterId: number
): PrivateBoardNotes {
  if (characterId < 1 || characterId > WHOAMI_CHARACTERS_PER_BOARD) return notes;
  const exists = notes.eliminatedIds.includes(characterId);
  const nextIds = exists
    ? notes.eliminatedIds.filter((id) => id !== characterId)
    : [...notes.eliminatedIds, characterId];
  return {
    eliminatedIds: nextIds,
    undoStack: [...notes.undoStack.slice(-59), { characterId, prevClosed: exists }],
  };
}

/**
 * Son Seçimi Geri Al (yalnızca son manuel kart kapatma/açma işlemini geri alır)
 */
export function undoLastElimination(notes: PrivateBoardNotes): PrivateBoardNotes {
  if (notes.undoStack.length === 0) return notes;
  const last = notes.undoStack[notes.undoStack.length - 1];
  const restStack = notes.undoStack.slice(0, -1);
  const exists = notes.eliminatedIds.includes(last.characterId);
  let nextIds = notes.eliminatedIds;
  if (last.prevClosed && !exists) {
    nextIds = [...notes.eliminatedIds, last.characterId];
  } else if (!last.prevClosed && exists) {
    nextIds = notes.eliminatedIds.filter((id) => id !== last.characterId);
  }
  return { eliminatedIds: nextIds, undoStack: restStack };
}

/**
 * Pratik / Botlu 1v1 Maç Oluşturur (30 tahtadan rastgele 1 tanesini kilitler)
 */
export interface PracticeMatchBundle {
  state: WhoAmIMatchState;
  p1SecretId: number | null;
  p2SecretId: number; // Botun gizli karakteri (kullanıcı UI'ına ASLA sızdırılmaz!)
  botCandidateIds: number[];
}

export function createPracticeWhoAmIMatch(params: {
  myProfile: WhoAmIPlayerProfile;
  excludeBoardId?: number | null;
  nowMs?: number;
}): PracticeMatchBundle {
  const now = params.nowMs ?? Date.now();
  const boardId = pickRandomBoardId(params.excludeBoardId);
  const botProfile: WhoAmIPlayerProfile = {
    id: 'whoami-bot',
    username: 'nil_bot',
    displayName: 'Nil (Bot)',
    avatarUrl: null,
    isBot: true,
  };
  const botSecretId = 1 + Math.floor(Math.random() * WHOAMI_CHARACTERS_PER_BOARD);
  const allIds = Array.from({ length: WHOAMI_CHARACTERS_PER_BOARD }, (_, i) => i + 1);

  return {
    state: {
      matchId: `practice-${now}`,
      roomCode: `BK${String(boardId).padStart(2, '0')}`,
      boardId,
      phase: 'select_character',
      turnStage: 'ask',
      turnNumber: 1,
      player1: params.myProfile,
      player2: botProfile,
      currentTurnUserId: params.myProfile.id,
      p1Selected: false,
      p2Selected: true, // Bot kendi gizli karakterini hemen kilitler
      p1GuessesLeft: WHOAMI_MAX_GUESSES,
      p2GuessesLeft: WHOAMI_MAX_GUESSES,
      pendingQuestion: null,
      turnDeadlineMs: 0,
      countdownEndsAtMs: 0,
      startedAtMs: now,
      finishedAtMs: null,
      winnerId: null,
      winReason: null,
      mySecretCharacterId: null,
      revealedP1CharacterId: null,
      revealedP2CharacterId: null,
      history: [],
      lastGuessNotice: null,
    },
    p1SecretId: null,
    p2SecretId: botSecretId,
    botCandidateIds: allIds,
  };
}

/**
 * Karakter Seçimi Kilitleme (onaylandıktan sonra değiştirilemez!)
 */
export function confirmPracticeSecretCharacter(
  bundle: PracticeMatchBundle,
  characterId: number,
  nowMs = Date.now()
): { accepted: boolean; reason?: string; nextBundle: PracticeMatchBundle } {
  if (bundle.state.phase !== 'select_character' || bundle.state.p1Selected) {
    return { accepted: false, reason: 'Karakter seçimi zaten kilitlendi.', nextBundle: bundle };
  }
  if (characterId < 1 || characterId > WHOAMI_CHARACTERS_PER_BOARD) {
    return { accepted: false, reason: 'Geçersiz karakter seçimi.', nextBundle: bundle };
  }

  // Rastgele ilk oyuncu belirle
  const firstTurnUserId =
    Math.random() < 0.55 ? bundle.state.player1.id : bundle.state.player2.id;

  return {
    accepted: true,
    nextBundle: {
      ...bundle,
      p1SecretId: characterId,
      state: {
        ...bundle.state,
        p1Selected: true,
        p2Selected: true,
        mySecretCharacterId: characterId,
        currentTurnUserId: firstTurnUserId,
        phase: 'countdown',
        countdownEndsAtMs: nowMs + 3600,
      },
    },
  };
}

/**
 * 3-2-1-BAŞLA sonrası ana oyun döngüsüne geçiş
 */
export function enterPlayingFromCountdown(
  bundle: PracticeMatchBundle,
  nowMs = Date.now()
): PracticeMatchBundle {
  if (bundle.state.phase !== 'countdown') return bundle;
  return {
    ...bundle,
    state: {
      ...bundle.state,
      phase: 'playing',
      turnStage: 'ask',
      turnNumber: 1,
      turnDeadlineMs: nowMs + WHOAMI_QUESTION_SECONDS * 1000,
    },
  };
}

/**
 * Bir oyuncunun daha önce sorduğu soru ID'lerini döndürür (her oyuncunun soru geçmişi ayrıdır!)
 */
export function getAskedQuestionIdsByPlayer(
  state: WhoAmIMatchState,
  userId: string
): Set<string> {
  const set = new Set<string>();
  for (const h of state.history) {
    if (h.askerId === userId) set.add(h.questionId);
  }
  return set;
}

/**
 * Soru Gönderme (1 tur = 1 soru, aynı oyuncu aynı soruyu tekrar soramaz!)
 */
export function submitPracticeQuestion(
  bundle: PracticeMatchBundle,
  askerId: string,
  questionId: string,
  nowMs = Date.now()
): { accepted: boolean; reason?: string; nextBundle: PracticeMatchBundle } {
  const s = bundle.state;
  if (s.phase !== 'playing' || s.turnStage !== 'ask') {
    return { accepted: false, reason: 'Şu an soru sorma aşamasında değil.', nextBundle: bundle };
  }
  if (s.currentTurnUserId !== askerId) {
    return { accepted: false, reason: 'Sıra sende değil.', nextBundle: bundle };
  }

  const alreadyAsked = getAskedQuestionIdsByPlayer(s, askerId);
  if (alreadyAsked.has(questionId)) {
    return { accepted: false, reason: 'Bu soruyu daha önce sordun.', nextBundle: bundle };
  }

  const q = findBoardQuestion(s.boardId, questionId);
  if (!q) {
    return { accepted: false, reason: 'Bu soru mevcut tahtada bulunmuyor.', nextBundle: bundle };
  }

  return {
    accepted: true,
    nextBundle: {
      ...bundle,
      state: {
        ...s,
        turnStage: 'answer',
        pendingQuestion: {
          questionId: q.id,
          questionText: q.text,
          askerId,
          askedAtMs: nowMs,
        },
        turnDeadlineMs: nowMs + WHOAMI_ANSWER_SECONDS * 1000,
      },
    },
  };
}

/**
 * Evet / Hayır Cevap Gönderme -> Geçmişe yazar ve sırayı rakibe geçirir!
 */
export function submitPracticeAnswer(
  bundle: PracticeMatchBundle,
  responderId: string,
  answer: 'yes' | 'no',
  nowMs = Date.now()
): { accepted: boolean; reason?: string; nextBundle: PracticeMatchBundle } {
  const s = bundle.state;
  if (s.phase !== 'playing' || s.turnStage !== 'answer' || !s.pendingQuestion) {
    return { accepted: false, reason: 'Cevaplanacak aktif soru yok.', nextBundle: bundle };
  }
  if (s.pendingQuestion.askerId === responderId) {
    return { accepted: false, reason: 'Kendi soruna cevap veremezsin.', nextBundle: bundle };
  }

  const pending = s.pendingQuestion;
  const record = {
    id: `turn-${s.turnNumber}-${nowMs}`,
    turnNumber: s.turnNumber,
    askerId: pending.askerId,
    questionId: pending.questionId,
    questionText: pending.questionText,
    answer,
    createdAtMs: pending.askedAtMs,
    answeredAtMs: nowMs,
  };

  // Bot sorduysa ve insan cevapladıysa, bot kendi gizli aday havuzunu günceller
  let nextBotCandidates = bundle.botCandidateIds;
  if (pending.askerId === s.player2.id) {
    const q = findBoardQuestion(s.boardId, pending.questionId);
    const board = getWhoAmIBoard(s.boardId);
    if (q) {
      const filtered = bundle.botCandidateIds.filter((cid) => {
        const ch = board.characters[cid - 1];
        return ch ? q.matches(ch) === (answer === 'yes') : false;
      });
      if (filtered.length > 0) nextBotCandidates = filtered;
    }
  }

  const nextTurnUserId = pending.askerId === s.player1.id ? s.player2.id : s.player1.id;

  return {
    accepted: true,
    nextBundle: {
      ...bundle,
      botCandidateIds: nextBotCandidates,
      state: {
        ...s,
        turnStage: 'ask',
        turnNumber: s.turnNumber + 1,
        currentTurnUserId: nextTurnUserId,
        pendingQuestion: null,
        turnDeadlineMs: nowMs + WHOAMI_QUESTION_SECONDS * 1000,
        history: [...s.history, record],
      },
    },
  };
}

/**
 * Tahmin Et (2 Tahmin Hakkı: Doğru -> Anında Kazanır, 1. Yanlış -> 1/2 & Sıra Geçer, 2. Yanlış -> Kaybeder!)
 */
export function submitPracticeGuess(
  bundle: PracticeMatchBundle,
  guesserId: string,
  characterId: number,
  nowMs = Date.now()
): { accepted: boolean; reason?: string; correct?: boolean; nextBundle: PracticeMatchBundle } {
  const s = bundle.state;
  if (s.phase !== 'playing' || s.turnStage !== 'ask') {
    return { accepted: false, reason: 'Yalnızca kendi soru turunda tahmin yapabilirsin.', nextBundle: bundle };
  }
  if (s.currentTurnUserId !== guesserId) {
    return { accepted: false, reason: 'Sıra sende değil.', nextBundle: bundle };
  }
  if (characterId < 1 || characterId > WHOAMI_CHARACTERS_PER_BOARD) {
    return { accepted: false, reason: 'Geçersiz karakter.', nextBundle: bundle };
  }

  const isP1 = guesserId === s.player1.id;
  const guessesLeft = isP1 ? s.p1GuessesLeft : s.p2GuessesLeft;
  if (guessesLeft <= 0) {
    return { accepted: false, reason: 'Tahmin hakkı kalmadı.', nextBundle: bundle };
  }

  const targetSecretId = isP1 ? bundle.p2SecretId : bundle.p1SecretId;
  const correct = targetSecretId === characterId;

  if (correct) {
    return {
      accepted: true,
      correct: true,
      nextBundle: {
        ...bundle,
        state: {
          ...s,
          phase: 'finished',
          finishedAtMs: nowMs,
          winnerId: guesserId,
          winReason: 'correct_guess',
          revealedP1CharacterId: bundle.p1SecretId,
          revealedP2CharacterId: bundle.p2SecretId,
          lastGuessNotice: {
            guesserId,
            characterId,
            correct: true,
            remainingGuesses: guessesLeft,
            atMs: nowMs,
          },
        },
      },
    };
  }

  // Yanlış tahmin!
  const nextRemaining = Math.max(0, guessesLeft - 1);
  const nextP1Guesses = isP1 ? nextRemaining : s.p1GuessesLeft;
  const nextP2Guesses = isP1 ? s.p2GuessesLeft : nextRemaining;
  const opponentId = isP1 ? s.player2.id : s.player1.id;

  // İkinci yanlış tahmin -> Oyuncu maçı kaybeder, rakip kazanır!
  if (nextRemaining === 0) {
    return {
      accepted: true,
      correct: false,
      nextBundle: {
        ...bundle,
        state: {
          ...s,
          phase: 'finished',
          finishedAtMs: nowMs,
          p1GuessesLeft: nextP1Guesses,
          p2GuessesLeft: nextP2Guesses,
          winnerId: opponentId,
          winReason: 'opponent_out_of_guesses',
          revealedP1CharacterId: bundle.p1SecretId,
          revealedP2CharacterId: bundle.p2SecretId,
          lastGuessNotice: {
            guesserId,
            characterId,
            correct: false,
            remainingGuesses: 0,
            atMs: nowMs,
          },
        },
      },
    };
  }

  // 1. yanlış tahmin -> 1/2 kalır, sıra rakibe geçer (bot yanlış tahmin yaptıysa o karakteri adaylarından çıkarır)
  const nextBotCands = !isP1
    ? bundle.botCandidateIds.filter((id) => id !== characterId)
    : bundle.botCandidateIds;

  return {
    accepted: true,
    correct: false,
    nextBundle: {
      ...bundle,
      botCandidateIds: nextBotCands.length > 0 ? nextBotCands : bundle.botCandidateIds,
      state: {
        ...s,
        p1GuessesLeft: nextP1Guesses,
        p2GuessesLeft: nextP2Guesses,
        turnStage: 'ask',
        turnNumber: s.turnNumber + 1,
        currentTurnUserId: opponentId,
        pendingQuestion: null,
        turnDeadlineMs: nowMs + WHOAMI_QUESTION_SECONDS * 1000,
        lastGuessNotice: {
          guesserId,
          characterId,
          correct: false,
          remainingGuesses: nextRemaining,
          atMs: nowMs,
        },
      },
    },
  };
}

/**
 * Botun insan sorusuna %100 doğru Evet/Hayır cevabı hesaplar
 */
export function computeBotTruthfulAnswer(
  bundle: PracticeMatchBundle,
  questionId: string
): 'yes' | 'no' {
  const board = getWhoAmIBoard(bundle.state.boardId);
  const botChar = board.characters[bundle.p2SecretId - 1];
  const q = findBoardQuestion(bundle.state.boardId, questionId);
  if (!botChar || !q) return 'no';
  return q.matches(botChar) ? 'yes' : 'no';
}

/**
 * Botun kendi turunda akıllıca soru sorması veya aday 1–2'ye indiyse tahmin yapması
 */
export function pickBotTurnDecision(
  bundle: PracticeMatchBundle
): { kind: 'guess'; characterId: number } | { kind: 'ask'; questionId: string } {
  const s = bundle.state;
  const cands = bundle.botCandidateIds;

  // Aday sayısı 1'e indiyse veya 2'ye inip 2 tahmin hakkı varsa tahmin et!
  if (cands.length === 1 || (cands.length === 2 && s.p2GuessesLeft === 2 && s.turnNumber >= 6)) {
    const pick = cands[Math.floor(Math.random() * cands.length)];
    return { kind: 'guess', characterId: pick };
  }

  const board = getWhoAmIBoard(s.boardId);
  const allQuestions = getQuestionsForBoard(s.boardId);
  const botAsked = getAskedQuestionIdsByPlayer(s, s.player2.id);

  // Kalan adayları en dengeli bölen (en yüksek bilgi kazançlı) soruyu bul
  let bestQId: string | null = null;
  let bestScore = Infinity;

  for (const q of allQuestions) {
    if (botAsked.has(q.id)) continue;
    let yesCnt = 0;
    for (const cid of cands) {
      const ch = board.characters[cid - 1];
      if (ch && q.matches(ch)) yesCnt += 1;
    }
    if (yesCnt === 0 || yesCnt === cands.length) continue;
    const score = Math.abs(yesCnt - cands.length / 2) + Math.random() * 1.4;
    if (score < bestScore) {
      bestScore = score;
      bestQId = q.id;
    }
  }

  if (bestQId) {
    return { kind: 'ask', questionId: bestQId };
  }

  // Tüm faydalı sorular bittiyse kalan adaydan tahmin et
  const fallbackPick = cands[Math.floor(Math.random() * cands.length)] || 1;
  return { kind: 'guess', characterId: fallbackPick };
}
