import type { HangmanTopicId } from './topics';
import {
  HANGMAN_MAX_HEARTS,
  HANGMAN_MAX_HINTS_PER_ROUND,
  type HangmanBotDifficulty,
  type HangmanGuessOutcome,
  type HangmanPlayerBoardState,
  type HangmanRoundState,
} from './types';

/**
 * 29 Harfli Tam Türk Alfabesi (Görseldeki 3 sıralı ahşap klavye düzeni: 11 + 11 + 7)
 */
export const TURKISH_KEYBOARD_ROWS: readonly (readonly string[])[] = [
  ['A', 'B', 'C', 'Ç', 'D', 'E', 'F', 'G', 'Ğ', 'H', 'I'],
  ['İ', 'J', 'K', 'L', 'M', 'N', 'O', 'Ö', 'P', 'R', 'S'],
  ['Ş', 'T', 'U', 'Ü', 'V', 'Y', 'Z'],
] as const;

export const TURKISH_ALPHABET_SET = new Set<string>(TURKISH_KEYBOARD_ROWS.flat());

/** Türkçe harf frekans sırası (Bot zekası için) */
const TURKISH_FREQ_ORDER = [
  'A', 'E', 'İ', 'N', 'R', 'L', 'I', 'K', 'D', 'M', 'T', 'S', 'U', 'Y',
  'O', 'B', 'Ü', 'Ş', 'Z', 'G', 'Ç', 'H', 'P', 'V', 'C', 'Ö', 'Ğ', 'F', 'J',
] as const;

export function normalizeTurkishLetter(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const ch = trimmed.charAt(0);
  if (ch === 'i') return 'İ';
  if (ch === 'ı') return 'I';
  return ch.toLocaleUpperCase('tr-TR');
}

export function normalizeTurkishWord(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/i/g, 'İ')
    .replace(/ı/g, 'I')
    .toLocaleUpperCase('tr-TR');
}

export function countWordLetters(word: string): number {
  let count = 0;
  for (const ch of word) {
    if (ch !== ' ') count += 1;
  }
  return count;
}

export function getWordSpaceIndices(word: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < word.length; i += 1) {
    if (word[i] === ' ') out.push(i);
  }
  return out;
}

export function getUniqueWordLetters(word: string): string[] {
  const set = new Set<string>();
  for (const ch of word) {
    if (ch !== ' ' && TURKISH_ALPHABET_SET.has(ch)) {
      set.add(ch);
    }
  }
  return Array.from(set);
}

/**
 * Bir oyuncunun yalnızca kendi açtığı harflerle kelime maskesini üretir.
 * Boşluklar (' ') otomatik görünür, açılmayan harfler '_' olarak kalır.
 */
export function buildMaskedChars(
  secretWord: string,
  correctLetters: readonly string[],
  revealAll = false
): string[] {
  const openSet = new Set(correctLetters);
  const chars: string[] = [];
  for (const ch of secretWord) {
    if (ch === ' ') {
      chars.push(' ');
    } else if (revealAll || openSet.has(ch)) {
      chars.push(ch);
    } else {
      chars.push('_');
    }
  }
  return chars;
}

export function createEmptyPlayerBoard(userId: string, secretWord: string): HangmanPlayerBoardState {
  return {
    userId,
    guessedLetters: [],
    correctLetters: [],
    wrongLetters: [],
    mistakes: 0,
    heartsLeft: HANGMAN_MAX_HEARTS,
    hintsUsed: 0,
    revealedCount: 0,
    totalLetters: countWordLetters(secretWord),
    solved: false,
    eliminated: false,
    finishedAtMs: null,
  };
}

export function createHangmanRoundState(params: {
  roundNumber: number;
  topicId: HangmanTopicId;
  secretWord: string;
  playerIds: readonly string[];
  startedAtMs?: number;
}): HangmanRoundState {
  const cleanWord = normalizeTurkishWord(params.secretWord);
  const boards: Record<string, HangmanPlayerBoardState> = {};
  for (const pid of params.playerIds) {
    boards[pid] = createEmptyPlayerBoard(pid, cleanWord);
  }
  return {
    roundNumber: params.roundNumber,
    topicId: params.topicId,
    secretWord: cleanWord,
    startedAtMs: params.startedAtMs ?? Date.now(),
    status: 'active',
    winnerId: null,
    boards,
  };
}

/**
 * Bağımsız Eş Zamanlı Yarış Harf Tahmini:
 *  - YALNIZCA tahmini yapan `actorId` oyuncusunun tahtasını günceller!
 *  - Diğer oyuncuların tahtaları ve harfleri kesinlikle değişmez.
 *  - Tüm harfleri ilk açan oyuncu turu anında kazanır!
 *  - 5 kalp hakkı biten oyuncu elenir; herkes elenirse tur çözümsüz biter.
 */
export function applyIndependentLetterGuess(
  state: HangmanRoundState,
  actorId: string,
  rawLetter: string,
  nowMs = Date.now()
): HangmanGuessOutcome {
  const letter = normalizeTurkishLetter(rawLetter);
  const existingBoard = state.boards[actorId];

  if (!existingBoard) {
    return {
      accepted: false,
      reason: 'Bu turda aktif oyuncu değilsin.',
      letter,
      isHit: false,
      occurrences: 0,
      actorBoard: createEmptyPlayerBoard(actorId, state.secretWord),
      roundFinished: state.status !== 'active',
      roundWinnerId: state.winnerId,
      nextState: state,
    };
  }

  if (state.status !== 'active') {
    return {
      accepted: false,
      reason: 'Bu tur zaten tamamlandı.',
      letter,
      isHit: false,
      occurrences: 0,
      actorBoard: existingBoard,
      roundFinished: true,
      roundWinnerId: state.winnerId,
      nextState: state,
    };
  }

  if (existingBoard.eliminated) {
    return {
      accepted: false,
      reason: '5 kalp hakkın tükendi, bu turda elendin.',
      letter,
      isHit: false,
      occurrences: 0,
      actorBoard: existingBoard,
      roundFinished: false,
      roundWinnerId: null,
      nextState: state,
    };
  }

  if (existingBoard.solved) {
    return {
      accepted: false,
      reason: 'Kelimeyi zaten çözdün!',
      letter,
      isHit: false,
      occurrences: 0,
      actorBoard: existingBoard,
      roundFinished: true,
      roundWinnerId: state.winnerId,
      nextState: state,
    };
  }

  if (!TURKISH_ALPHABET_SET.has(letter)) {
    return {
      accepted: false,
      reason: 'Geçerli bir Türkçe harf seçmelisin.',
      letter,
      isHit: false,
      occurrences: 0,
      actorBoard: existingBoard,
      roundFinished: false,
      roundWinnerId: null,
      nextState: state,
    };
  }

  if (existingBoard.guessedLetters.includes(letter)) {
    return {
      accepted: false,
      reason: `"${letter}" harfini zaten denedin.`,
      letter,
      isHit: false,
      occurrences: 0,
      actorBoard: existingBoard,
      roundFinished: false,
      roundWinnerId: null,
      nextState: state,
    };
  }

  // Harf kelimede kaç kez geçiyor?
  let occurrences = 0;
  for (const ch of state.secretWord) {
    if (ch === letter) occurrences += 1;
  }

  const isHit = occurrences > 0;
  const nextGuessed = [...existingBoard.guessedLetters, letter];
  const nextCorrect = isHit ? [...existingBoard.correctLetters, letter] : existingBoard.correctLetters;
  const nextWrong = isHit ? existingBoard.wrongLetters : [...existingBoard.wrongLetters, letter];
  const nextMistakes = isHit ? existingBoard.mistakes : Math.min(HANGMAN_MAX_HEARTS, existingBoard.mistakes + 1);
  const nextHearts = Math.max(0, HANGMAN_MAX_HEARTS - nextMistakes);
  const nextRevealed = existingBoard.revealedCount + occurrences;
  const nextSolved = nextRevealed >= existingBoard.totalLetters;
  const nextEliminated = !nextSolved && nextHearts <= 0;

  const updatedActorBoard: HangmanPlayerBoardState = {
    ...existingBoard,
    guessedLetters: nextGuessed,
    correctLetters: nextCorrect,
    wrongLetters: nextWrong,
    mistakes: nextMistakes,
    heartsLeft: nextHearts,
    revealedCount: nextRevealed,
    solved: nextSolved,
    eliminated: nextEliminated,
    finishedAtMs: nextSolved || nextEliminated ? nowMs : null,
  };

  // Diğer oyuncuların tahtaları olduğu gibi korunur!
  const nextBoards: Record<string, HangmanPlayerBoardState> = {
    ...state.boards,
    [actorId]: updatedActorBoard,
  };

  let nextStatus: HangmanRoundState['status'] = 'active';
  let nextWinnerId: string | null = null;

  if (nextSolved) {
    nextStatus = 'won';
    nextWinnerId = actorId;
  } else {
    const allEliminated = Object.values(nextBoards).every((b) => b.eliminated);
    if (allEliminated) {
      nextStatus = 'all_eliminated';
      nextWinnerId = null;
    }
  }

  const nextState: HangmanRoundState = {
    ...state,
    status: nextStatus,
    winnerId: nextWinnerId,
    boards: nextBoards,
  };

  return {
    accepted: true,
    letter,
    isHit,
    occurrences,
    actorBoard: updatedActorBoard,
    roundFinished: nextStatus !== 'active',
    roundWinnerId: nextWinnerId,
    nextState,
  };
}

/**
 * Bağımsız İpucu (Hint):
 * YALNIZCA ipucu isteyen oyuncunun tahtasında henüz açılmamış 1 harfi açar.
 */
export function applyIndependentHint(
  state: HangmanRoundState,
  actorId: string,
  nowMs = Date.now()
): HangmanGuessOutcome {
  const existingBoard = state.boards[actorId];
  if (!existingBoard || state.status !== 'active' || existingBoard.eliminated || existingBoard.solved) {
    return {
      accepted: false,
      reason: 'Şu an ipucu kullanılamaz.',
      letter: '',
      isHit: false,
      occurrences: 0,
      actorBoard: existingBoard || createEmptyPlayerBoard(actorId, state.secretWord),
      roundFinished: state.status !== 'active',
      roundWinnerId: state.winnerId,
      nextState: state,
    };
  }

  if (existingBoard.hintsUsed >= HANGMAN_MAX_HINTS_PER_ROUND) {
    return {
      accepted: false,
      reason: `Her turda en fazla ${HANGMAN_MAX_HINTS_PER_ROUND} ipucu kullanabilirsin.`,
      letter: '',
      isHit: false,
      occurrences: 0,
      actorBoard: existingBoard,
      roundFinished: false,
      roundWinnerId: null,
      nextState: state,
    };
  }

  const uniqueLetters = getUniqueWordLetters(state.secretWord);
  const unrevealed = uniqueLetters.filter((ch) => !existingBoard.correctLetters.includes(ch));
  if (unrevealed.length === 0) {
    return {
      accepted: false,
      reason: 'Açılacak harf kalmadı.',
      letter: '',
      isHit: false,
      occurrences: 0,
      actorBoard: existingBoard,
      roundFinished: true,
      roundWinnerId: state.winnerId,
      nextState: state,
    };
  }

  // Rastgele bir açılmamış harf seç
  const chosen = unrevealed[Math.floor(Math.random() * unrevealed.length)];
  const guessRes = applyIndependentLetterGuess(state, actorId, chosen, nowMs);
  if (!guessRes.accepted) return guessRes;

  const updatedWithHint: HangmanPlayerBoardState = {
    ...guessRes.actorBoard,
    hintsUsed: existingBoard.hintsUsed + 1,
  };
  const nextState: HangmanRoundState = {
    ...guessRes.nextState,
    boards: {
      ...guessRes.nextState.boards,
      [actorId]: updatedWithHint,
    },
  };

  return {
    ...guessRes,
    actorBoard: updatedWithHint,
    nextState,
  };
}

/**
 * Tur sonu puan hesabı:
 *  - İlk bitiren: 100 taban + kalan kalp × 25 + hız bonusu (0..60) - ipucu × 15 (en az 80)
 *  - Diğer oyuncular: açtıkları harf başına +5 puan
 */
export function computeHangmanRoundPoints(
  board: HangmanPlayerBoardState,
  isWinner: boolean,
  elapsedSec: number
): number {
  if (isWinner) {
    const heartBonus = board.heartsLeft * 25;
    const speedBonus = Math.max(0, Math.min(60, Math.round(60 - elapsedSec * 0.75)));
    const hintPenalty = board.hintsUsed * 15;
    return Math.max(80, 100 + heartBonus + speedBonus - hintPenalty);
  }
  return Math.max(0, board.revealedCount * 5);
}

/**
 * Bot Rakip Yapay Zekası:
 * Kendi bağımsız tahtasına bakarak akıllı Türkçe harf tahmini seçer.
 */
export function pickBotHangmanLetter(
  state: HangmanRoundState,
  botId: string,
  difficulty: HangmanBotDifficulty = 'orta'
): string | null {
  const board = state.boards[botId];
  if (!board || state.status !== 'active' || board.eliminated || board.solved) return null;

  const guessed = new Set(board.guessedLetters);
  const available = TURKISH_FREQ_ORDER.filter((ch) => !guessed.has(ch));
  if (available.length === 0) return null;

  const secretUnique = getUniqueWordLetters(state.secretWord).filter((ch) => !guessed.has(ch));
  const wrongPool = available.filter((ch) => !secretUnique.includes(ch));

  // Zorluğa göre isabet olasılığı (orta: ~%66, usta: ~%80, kolay: ~%48)
  const hitChance = difficulty === 'usta' ? 0.8 : difficulty === 'orta' ? 0.66 : 0.48;

  if (secretUnique.length > 0 && Math.random() < hitChance) {
    // Yüksek frekanslı doğru harfleri önceliklendir
    const sortedHits = secretUnique.sort(
      (a, b) =>
        TURKISH_FREQ_ORDER.indexOf(a as (typeof TURKISH_FREQ_ORDER)[number]) -
        TURKISH_FREQ_ORDER.indexOf(b as (typeof TURKISH_FREQ_ORDER)[number])
    );
    const pickIdx = Math.floor(Math.random() * Math.min(3, sortedHits.length));
    return sortedHits[pickIdx];
  }

  if (wrongPool.length > 0) {
    const pickIdx = Math.floor(Math.random() * Math.min(8, wrongPool.length));
    return wrongPool[pickIdx];
  }

  return available[0];
}
