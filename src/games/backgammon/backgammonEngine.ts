import type {
  BackgammonBoardState,
  BackgammonEndReason,
  BackgammonMoveOption,
  BackgammonPlayerKey,
  BackgammonWinType,
} from './types';

/**
 * Standart Tavla başlangıç dizilimi (1..24 haneler):
 * - p1 (+ / Açık taşlar, 24 -> 1): 24'te 2, 13'te 5, 8'de 3, 6'da 5  (toplam 15)
 * - p2 (- / Koyu taşlar, 1 -> 24):  1'de 2, 12'de 5, 17'de 3, 19'da 5 (toplam 15)
 */
export const INITIAL_BACKGAMMON_POINTS: readonly number[] = [
  -2, 0, 0, 0, 0, 5,
   0, 3, 0, 0, 0, -5,
   5, 0, 0, 0, -3, 0,
  -5, 0, 0, 0, 0, 2,
] as const;

export const BAR_POINT = 0;
export const BEAR_OFF_POINT = 25;

export function createInitialBackgammonBoard(): BackgammonBoardState {
  return {
    points: [...INITIAL_BACKGAMMON_POINTS],
    barP1: 0,
    barP2: 0,
    borneOffP1: 0,
    borneOffP2: 0,
  };
}

export function cloneBackgammonBoard(state: BackgammonBoardState): BackgammonBoardState {
  return {
    points: [...state.points],
    barP1: state.barP1,
    barP2: state.barP2,
    borneOffP1: state.borneOffP1,
    borneOffP2: state.borneOffP2,
  };
}

export function getPlayerBar(state: BackgammonBoardState, player: BackgammonPlayerKey): number {
  return player === 'p1' ? state.barP1 : state.barP2;
}

export function getPlayerBorneOff(state: BackgammonBoardState, player: BackgammonPlayerKey): number {
  return player === 'p1' ? state.borneOffP1 : state.borneOffP2;
}

export function countPlayerCheckers(state: BackgammonBoardState, player: BackgammonPlayerKey): number {
  let onBoard = 0;
  for (let i = 0; i < 24; i += 1) {
    const v = state.points[i] || 0;
    if (player === 'p1' && v > 0) onBoard += v;
    if (player === 'p2' && v < 0) onBoard += -v;
  }
  return onBoard + getPlayerBar(state, player) + getPlayerBorneOff(state, player);
}

/**
 * Oyuncunun tüm taşlarını toplamak için gereken toplam pip (hane adımı) sayısı.
 * Başlangıçta her iki oyuncu için 167'dir.
 */
export function computePipCount(state: BackgammonBoardState, player: BackgammonPlayerKey): number {
  let total = getPlayerBar(state, player) * 25;
  for (let pt = 1; pt <= 24; pt += 1) {
    const v = state.points[pt - 1] || 0;
    if (player === 'p1' && v > 0) {
      total += v * pt;
    } else if (player === 'p2' && v < 0) {
      total += -v * (25 - pt);
    }
  }
  return total;
}

export function canBearOff(state: BackgammonBoardState, player: BackgammonPlayerKey): boolean {
  if (getPlayerBar(state, player) > 0) return false;
  if (player === 'p1') {
    for (let pt = 7; pt <= 24; pt += 1) {
      if ((state.points[pt - 1] || 0) > 0) return false;
    }
    return true;
  }
  for (let pt = 1; pt <= 18; pt += 1) {
    if ((state.points[pt - 1] || 0) < 0) return false;
  }
  return true;
}

export function computeStepDestination(
  from: number,
  die: number,
  player: BackgammonPlayerKey
): number {
  if (from === BAR_POINT) {
    return player === 'p1' ? 25 - die : die;
  }
  if (player === 'p1') {
    const dest = from - die;
    return dest >= 1 ? dest : BEAR_OFF_POINT;
  }
  const dest = from + die;
  return dest <= 24 ? dest : BEAR_OFF_POINT;
}

export type BackgammonStepValidationCode =
  | 'OK'
  | 'INVALID_DIE'
  | 'BAR_PRIORITY'
  | 'INVALID_BAR_ENTRY'
  | 'POINT_BLOCKED'
  | 'INVALID_SOURCE'
  | 'NO_CHECKER_AT_SOURCE'
  | 'INVALID_TARGET'
  | 'CANNOT_BEAR_OFF'
  | 'MUST_BEAR_OFF_HIGHEST';

export function validateSingleStep(
  state: BackgammonBoardState,
  player: BackgammonPlayerKey,
  from: number,
  to: number,
  die: number
): BackgammonStepValidationCode {
  if (!Number.isInteger(die) || die < 1 || die > 6) return 'INVALID_DIE';

  const bar = getPlayerBar(state, player);
  if (bar > 0) {
    if (from !== BAR_POINT) return 'BAR_PRIORITY';
    const dest = player === 'p1' ? 25 - die : die;
    if (to !== dest) return 'INVALID_BAR_ENTRY';
    const occ = state.points[dest - 1] || 0;
    if (player === 'p1' ? occ < -1 : occ > 1) return 'POINT_BLOCKED';
    return 'OK';
  }

  if (!Number.isInteger(from) || from < 1 || from > 24) return 'INVALID_SOURCE';
  const srcOcc = state.points[from - 1] || 0;

  if (player === 'p1') {
    if (srcOcc <= 0) return 'NO_CHECKER_AT_SOURCE';
    const rawDest = from - die;
    if (rawDest >= 1) {
      if (to !== rawDest) return 'INVALID_TARGET';
      if ((state.points[rawDest - 1] || 0) < -1) return 'POINT_BLOCKED';
      return 'OK';
    }
    if (to !== BEAR_OFF_POINT) return 'INVALID_TARGET';
    if (!canBearOff(state, 'p1')) return 'CANNOT_BEAR_OFF';
    if (rawDest === 0) return 'OK';
    for (let pt = from + 1; pt <= 6; pt += 1) {
      if ((state.points[pt - 1] || 0) > 0) return 'MUST_BEAR_OFF_HIGHEST';
    }
    return 'OK';
  } else {
    if (srcOcc >= 0) return 'NO_CHECKER_AT_SOURCE';
    const rawDest = from + die;
    if (rawDest <= 24) {
      if (to !== rawDest) return 'INVALID_TARGET';
      if ((state.points[rawDest - 1] || 0) > 1) return 'POINT_BLOCKED';
      return 'OK';
    }
    if (to !== BEAR_OFF_POINT) return 'INVALID_TARGET';
    if (!canBearOff(state, 'p2')) return 'CANNOT_BEAR_OFF';
    if (rawDest === 25) return 'OK';
    for (let pt = 19; pt <= from - 1; pt += 1) {
      if ((state.points[pt - 1] || 0) < 0) return 'MUST_BEAR_OFF_HIGHEST';
    }
    return 'OK';
  }
}

export function applySingleStep(
  state: BackgammonBoardState,
  player: BackgammonPlayerKey,
  from: number,
  to: number
): { nextState: BackgammonBoardState; hit: boolean; borneOff: boolean } {
  const next = cloneBackgammonBoard(state);
  let hit = false;
  let borneOff = false;

  if (player === 'p1') {
    if (from === BAR_POINT) next.barP1 -= 1;
    else next.points[from - 1] -= 1;

    if (to === BEAR_OFF_POINT) {
      next.borneOffP1 += 1;
      borneOff = true;
    } else if (next.points[to - 1] === -1) {
      next.points[to - 1] = 1;
      next.barP2 += 1;
      hit = true;
    } else {
      next.points[to - 1] += 1;
    }
  } else {
    if (from === BAR_POINT) next.barP2 -= 1;
    else next.points[from - 1] += 1;

    if (to === BEAR_OFF_POINT) {
      next.borneOffP2 += 1;
      borneOff = true;
    } else if (next.points[to - 1] === 1) {
      next.points[to - 1] = -1;
      next.barP1 += 1;
      hit = true;
    } else {
      next.points[to - 1] -= 1;
    }
  }

  return { nextState: next, hit, borneOff };
}

export function removeOneDie(dice: readonly number[], die: number): number[] {
  const out: number[] = [];
  let removed = false;
  for (const d of dice) {
    if (!removed && d === die) {
      removed = true;
    } else {
      out.push(d);
    }
  }
  return out;
}

export function getRawStepsForDie(
  state: BackgammonBoardState,
  player: BackgammonPlayerKey,
  die: number
): BackgammonMoveOption[] {
  const bar = getPlayerBar(state, player);
  const out: BackgammonMoveOption[] = [];

  if (bar > 0) {
    const dest = computeStepDestination(BAR_POINT, die, player);
    if (validateSingleStep(state, player, BAR_POINT, dest, die) === 'OK') {
      const occ = state.points[dest - 1] || 0;
      out.push({
        from: BAR_POINT,
        to: dest,
        die,
        isHit: player === 'p1' ? occ === -1 : occ === 1,
        isBearOff: false,
        isBarEntry: true,
      });
    }
    return out;
  }

  for (let from = 1; from <= 24; from += 1) {
    const occ = state.points[from - 1] || 0;
    if ((player === 'p1' && occ > 0) || (player === 'p2' && occ < 0)) {
      const dest = computeStepDestination(from, die, player);
      if (validateSingleStep(state, player, from, dest, die) === 'OK') {
        const destOcc = dest === BEAR_OFF_POINT ? 0 : state.points[dest - 1] || 0;
        out.push({
          from,
          to: dest,
          die,
          isHit: dest !== BEAR_OFF_POINT && (player === 'p1' ? destOcc === -1 : destOcc === 1),
          isBearOff: dest === BEAR_OFF_POINT,
          isBarEntry: false,
        });
      }
    }
  }
  return out;
}

export function hasAnyStepForDie(
  state: BackgammonBoardState,
  player: BackgammonPlayerKey,
  die: number
): boolean {
  return getRawStepsForDie(state, player, die).length > 0;
}

/**
 * Kalan zarlarla oynanabilecek maksimum zar sayısını hesaplar
 * (15 taşın tamamı toplanırsa erken zafer olarak kalan tüm zarlar karşılanmış sayılır).
 */
export function getMaxPlayableDice(
  state: BackgammonBoardState,
  player: BackgammonPlayerKey,
  remainingDice: readonly number[]
): number {
  const len = remainingDice.length;
  if (len === 0 || getPlayerBorneOff(state, player) >= 15) return 0;

  if (len === 1) {
    return hasAnyStepForDie(state, player, remainingDice[0]) ? 1 : 0;
  }

  const uniqueDice = Array.from(new Set(remainingDice));
  let best = 0;

  for (const d of uniqueDice) {
    const steps = getRawStepsForDie(state, player, d);
    const rest = removeOneDie(remainingDice, d);
    for (const step of steps) {
      const { nextState } = applySingleStep(state, player, step.from, step.to);
      if (getPlayerBorneOff(nextState, player) >= 15) {
        return len;
      }
      const total = 1 + getMaxPlayableDice(nextState, player, rest);
      if (total > best) best = total;
      if (best >= len) return len;
    }
  }

  return best;
}

/**
 * Standart tavla kurallarına göre şu an oynanabilir TÜM yasal tek-zar hamlelerini üretir:
 * 1) Bar önceliği
 * 2) Rakibin 2+ taşı olan haneler kapalı
 * 3) Toplama & yüksek zarla en uzak taştan toplama kuralı
 * 4) Mümkün olan maksimum zar sayısını kullanma zorunluluğu
 * 5) İki farklı zardan yalnızca biri oynanabiliyorsa YÜKSEK ZAR zorunluluğu!
 */
export function getLegalMoves(
  state: BackgammonBoardState,
  player: BackgammonPlayerKey,
  remainingDice: readonly number[]
): BackgammonMoveOption[] {
  if (remainingDice.length === 0 || getPlayerBorneOff(state, player) >= 15) {
    return [];
  }

  const maxBefore = getMaxPlayableDice(state, player, remainingDice);
  if (maxBefore === 0) return [];

  const uniqueDice = Array.from(new Set(remainingDice));
  const mustUseHigherOnly =
    remainingDice.length === 2 &&
    remainingDice[0] !== remainingDice[1] &&
    maxBefore === 1;
  const hiDie = mustUseHigherOnly ? Math.max(remainingDice[0], remainingDice[1]) : 0;
  const hiDieHasMove = mustUseHigherOnly ? hasAnyStepForDie(state, player, hiDie) : false;

  const legal: BackgammonMoveOption[] = [];

  for (const d of uniqueDice) {
    if (mustUseHigherOnly && hiDieHasMove && d < hiDie) {
      continue;
    }
    const steps = getRawStepsForDie(state, player, d);
    const rest = removeOneDie(remainingDice, d);

    for (const step of steps) {
      const { nextState } = applySingleStep(state, player, step.from, step.to);
      if (getPlayerBorneOff(nextState, player) >= 15) {
        legal.push(step);
        continue;
      }
      const afterTotal = 1 + getMaxPlayableDice(nextState, player, rest);
      if (afterTotal >= maxBefore) {
        legal.push(step);
      }
    }
  }

  return legal;
}

/**
 * Kullanıcı geçersiz bir hedefe dokunduğunda veya sürüklediğinde anlaşılır Türkçe sebep üretir.
 */
export function explainIllegalMove(
  state: BackgammonBoardState,
  player: BackgammonPlayerKey,
  remainingDice: readonly number[],
  from: number,
  to: number
): string {
  const bar = getPlayerBar(state, player);
  if (bar > 0 && from !== BAR_POINT) {
    return 'Barda taşın varken önce bardaki taşını rakibin iç sahasına sokmalısın.';
  }

  if (remainingDice.length === 0) {
    return 'Oynanacak zar kalmadı.';
  }

  // Hangi zar bu (from -> to) hareketini yapmak istiyor?
  const uniqueDice = Array.from(new Set(remainingDice));
  for (const d of uniqueDice) {
    const expectedDest = computeStepDestination(from, d, player);
    if (expectedDest === to) {
      const stepCode = validateSingleStep(state, player, from, to, d);
      if (stepCode === 'POINT_BLOCKED') {
        return `${to}. hanede rakibin 2 veya daha fazla taşı var; bu haneye inilemez.`;
      }
      if (stepCode === 'CANNOT_BEAR_OFF') {
        return 'Tüm taşların kendi iç sahana ulaşmadan taş toplayamazsın.';
      }
      if (stepCode === 'MUST_BEAR_OFF_HIGHEST') {
        return 'Daha yüksek hanelerde taşın varken bu taş yüksek zarla toplanamaz.';
      }
      if (stepCode === 'OK') {
        const maxBefore = getMaxPlayableDice(state, player, remainingDice);
        if (
          remainingDice.length === 2 &&
          remainingDice[0] !== remainingDice[1] &&
          maxBefore === 1
        ) {
          const hi = Math.max(remainingDice[0], remainingDice[1]);
          if (d < hi && hasAnyStepForDie(state, player, hi)) {
            return `İki zardan yalnızca biri oynanabiliyor; kural gereği büyük zar (${hi}) kullanılmalı.`;
          }
        }
        return 'Kural gereği mümkün olan tüm zarları oynaman gerekiyor; bu hamle diğer zarı kapatıyor.';
      }
    }
  }

  if (to === BEAR_OFF_POINT && !canBearOff(state, player)) {
    return 'Tüm taşların kendi iç sahana girmeden toplama yapılamaz.';
  }

  return 'Bu hedef mevcut zarlarla geçerli bir hamle değil. Vurgulanan hanelerden birini seç.';
}

/**
 * Standart Tavla puanlaması:
 * - Rakip en az 1 taş topladıysa: Normal Galibiyet (1 puan)
 * - Rakip 0 taş topladıysa ve rakibin taşı barda veya kazananın iç sahasında ise: Katmerli Mars (3 puan)
 * - Rakip 0 taş topladıysa (diğer durumlar): Mars (2 puan)
 */
export function evaluateWinType(
  state: BackgammonBoardState,
  winner: BackgammonPlayerKey
): {
  winType: BackgammonWinType;
  points: 1 | 2 | 3;
  endReason: 'borne_off' | 'gammon' | 'backgammon';
} {
  const oppOff = winner === 'p1' ? state.borneOffP2 : state.borneOffP1;
  if (oppOff > 0) {
    return { winType: 'normal', points: 1, endReason: 'borne_off' };
  }

  const oppBar = winner === 'p1' ? state.barP2 : state.barP1;
  let oppInWinnerHome = false;
  if (winner === 'p1') {
    for (let pt = 1; pt <= 6; pt += 1) {
      if ((state.points[pt - 1] || 0) < 0) {
        oppInWinnerHome = true;
        break;
      }
    }
  } else {
    for (let pt = 19; pt <= 24; pt += 1) {
      if ((state.points[pt - 1] || 0) > 0) {
        oppInWinnerHome = true;
        break;
      }
    }
  }

  if (oppBar > 0 || oppInWinnerHome) {
    return { winType: 'backgammon', points: 3, endReason: 'backgammon' };
  }

  return { winType: 'gammon', points: 2, endReason: 'gammon' };
}

export function formatPointLabel(point: number): string {
  if (point === BAR_POINT) return 'Bar';
  if (point === BEAR_OFF_POINT) return 'Toplama';
  return `${point}. hane`;
}

export function formatBackgammonWinLabel(
  winType: BackgammonWinType | null | undefined,
  endReason: BackgammonEndReason | null | undefined
): string {
  if (endReason === 'resignation') return 'Teslim Olma';
  if (endReason === 'timeout') return 'Süre Aşımı';
  if (endReason === 'opponent_disconnected') return 'Bağlantı Kopması';
  if (winType === 'backgammon' || endReason === 'backgammon') return 'Katmerli Mars';
  if (winType === 'gammon' || endReason === 'gammon') return 'Mars';
  return 'Normal Galibiyet';
}

export function formatBackgammonWinExplanation(
  winType: BackgammonWinType | null | undefined,
  endReason: BackgammonEndReason | null | undefined,
  pointsAwarded: number
): string {
  const pts = Math.max(1, pointsAwarded || 1);
  if (endReason === 'resignation') {
    return `Rakip oyunu terk etti (+${pts} puan).`;
  }
  if (endReason === 'timeout') {
    return `Sunucu saatine göre hamle süresi doldu (+${pts} puan).`;
  }
  if (endReason === 'opponent_disconnected') {
    return `Rakip 45 saniyelik yeniden bağlanma süresinde dönmedi (+${pts} puan).`;
  }
  if (winType === 'backgammon' || endReason === 'backgammon') {
    return `Rakip hiç taş toplayamadı ve en az bir taşı barda veya kazananın iç sahasında kaldı — Katmerli Mars (+${pts} puan)!`;
  }
  if (winType === 'gammon' || endReason === 'gammon') {
    return `Rakip henüz tek bir taş bile toplayamadan 15 taşın tamamı toplandı — Mars (+${pts} puan)!`;
  }
  return `15 taşın tamamı rakipten önce toplandı — Normal Galibiyet (+${pts} puan).`;
}

/**
 * Bir kaynaktan tek veya ardışık çoklu zarla (ör. 4+2 veya çift 6'da 2x6, 3x6)
 * aynı taşın ulaşabileceği yasal hedef zinciri.
 */
export interface BackgammonMoveChain {
  from: number;
  to: number;
  steps: BackgammonMoveOption[];
  totalPips: number;
  isHit: boolean;
  isBearOff: boolean;
}

/**
 * Seçili tek bir taştan başlayarak, tek zar veya çoklu zar kombinasyonuyla
 * gidilebilecek TÜM yasal hedefleri (her biri için adım zinciriyle birlikte) hesaplar.
 * Her ara adım getLegalMoves() üzerinden geçtiği için sunucu kurallarıyla %100 uyumludur.
 */
export function getTargetMoveChains(
  state: BackgammonBoardState,
  player: BackgammonPlayerKey,
  remainingDice: readonly number[],
  fromPoint: number,
  preferredDie?: number | null
): Map<number, BackgammonMoveChain> {
  const bestByDest = new Map<number, BackgammonMoveChain>();
  if (remainingDice.length === 0) return bestByDest;

  const isBetterChain = (
    candidate: BackgammonMoveChain,
    existing: BackgammonMoveChain
  ): boolean => {
    // Daha az adımda ulaşılan hedef önceliklidir (tek zar > çift adım)
    if (candidate.steps.length !== existing.steps.length) {
      return candidate.steps.length < existing.steps.length;
    }
    // Tek adımda toplama yapılırken küçük (tam) zarı tercih et
    if (candidate.steps.length === 1) {
      if (preferredDie && candidate.steps[0].die === preferredDie && existing.steps[0].die !== preferredDie) {
        return !candidate.isBearOff;
      }
      return candidate.steps[0].die < existing.steps[0].die;
    }
    // Çoklu adımda ara kırışmayan temiz yol + tercih edilen zar önceliği
    const candInterHit = candidate.steps.slice(0, -1).some((s) => s.isHit);
    const existInterHit = existing.steps.slice(0, -1).some((s) => s.isHit);
    if (candInterHit !== existInterHit) {
      return !candInterHit;
    }
    if (preferredDie) {
      const candPref = candidate.steps[0].die === preferredDie;
      const existPref = existing.steps[0].die === preferredDie;
      if (candPref !== existPref) return candPref;
    }
    return candidate.steps[0].die > existing.steps[0].die;
  };

  const dfs = (
    curState: BackgammonBoardState,
    curFrom: number,
    curDice: readonly number[],
    accSteps: BackgammonMoveOption[]
  ) => {
    const legal = getLegalMoves(curState, player, curDice);
    const matching = legal.filter((m) => m.from === curFrom);

    // Aynı hedefe aynı zardan tekrar girmemek için (çift zarlarda) tekilleştir
    const seen = new Set<string>();
    for (const step of matching) {
      const key = `${step.from}->${step.to}:${step.die}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const nextSteps = [...accSteps, step];
      const chain: BackgammonMoveChain = {
        from: fromPoint,
        to: step.to,
        steps: nextSteps,
        totalPips: nextSteps.reduce((acc, s) => acc + s.die, 0),
        isHit: step.isHit,
        isBearOff: step.isBearOff,
      };

      const prev = bestByDest.get(step.to);
      if (!prev || isBetterChain(chain, prev)) {
        bestByDest.set(step.to, chain);
      }

      if (step.to !== BEAR_OFF_POINT && curDice.length > 1) {
        const { nextState } = applySingleStep(curState, player, step.from, step.to);
        if (getPlayerBorneOff(nextState, player) < 15) {
          const restDice = removeOneDie(curDice, step.die);
          dfs(nextState, step.to, restDice, nextSteps);
        }
      }
    }
  };

  dfs(state, fromPoint, remainingDice, []);
  return bestByDest;
}

/**
 * Çift dokunuş / hızlı oynama için seçili kaynaktan en uygun tek hamleyi seçer.
 */
export function getPreferredSingleMove(
  legalMoves: readonly BackgammonMoveOption[],
  fromPoint: number,
  preferredDie?: number | null
): BackgammonMoveOption | null {
  const candidates = legalMoves.filter((m) => m.from === fromPoint);
  if (candidates.length === 0) return null;
  if (preferredDie) {
    const pref = candidates.find((m) => m.die === preferredDie);
    if (pref) return pref;
  }
  // Öncelik: büyük zar (toplama hariç) veya tam toplama zarı
  return [...candidates].sort((a, b) => {
    if (a.isBearOff && b.isBearOff) return a.die - b.die;
    if (a.isHit !== b.isHit) return a.isHit ? -1 : 1;
    return b.die - a.die;
  })[0];
}

/**
 * Antrenman (Yapay Zeka) modu için tahta değerlendirme fonksiyonu.
 */
function evaluateBoardForPlayer(
  state: BackgammonBoardState,
  player: BackgammonPlayerKey
): number {
  const opp: BackgammonPlayerKey = player === 'p1' ? 'p2' : 'p1';
  const myOff = getPlayerBorneOff(state, player);
  const myBar = getPlayerBar(state, player);
  const oppBar = getPlayerBar(state, opp);

  if (myOff >= 15) return 100_000;

  let score = 0;
  // Pip yarışı avantajı
  const myPips = computePipCount(state, player);
  const oppPips = computePipCount(state, opp);
  score += (oppPips - myPips) * 1.15;

  // Toplanan taşlar ve rakibi kırma
  score += myOff * 28;
  score += oppBar * 34;
  score -= myBar * 44;

  // Rakibin en geri (tehdit oluşturan) taşı
  let hasContact = false;
  let farthestMy = 0;
  let farthestOpp = 0;
  for (let pt = 1; pt <= 24; pt += 1) {
    const v = state.points[pt - 1] || 0;
    if (player === 'p1' && v > 0) {
      if (pt > farthestMy) farthestMy = pt;
    } else if (player === 'p2' && v < 0) {
      const dist = 25 - pt;
      if (dist > farthestMy) farthestMy = dist;
    }
    if (opp === 'p1' && v > 0) {
      if (pt > farthestOpp) farthestOpp = pt;
    } else if (opp === 'p2' && v < 0) {
      const dist = 25 - pt;
      if (dist > farthestOpp) farthestOpp = dist;
    }
  }
  hasContact = oppBar > 0 || farthestMy + farthestOpp > 25;

  let consecutiveHomeMade = 0;

  for (let pt = 1; pt <= 24; pt += 1) {
    const v = state.points[pt - 1] || 0;
    const myCount = player === 'p1' ? (v > 0 ? v : 0) : v < 0 ? -v : 0;
    if (myCount === 0) {
      consecutiveHomeMade = 0;
      continue;
    }

    // Oyuncunun kendi bakış açısından hane numarası (1..6 = kendi iç saha, 19..24 = rakip iç saha)
    const relPt = player === 'p1' ? pt : 25 - pt;

    if (myCount >= 2) {
      // Kapı yapma (özellikle iç sahada ve 5-7 arası prime hanelerinde çok değerli)
      if (relPt >= 2 && relPt <= 7) {
        score += 17;
        consecutiveHomeMade += 1;
        if (consecutiveHomeMade >= 2) score += 6 * consecutiveHomeMade;
      } else if (relPt === 1 || (relPt >= 8 && relPt <= 13)) {
        score += 10;
        consecutiveHomeMade = 0;
      } else {
        score += 8;
        consecutiveHomeMade = 0;
      }
      // Gereksiz aşırı yığılmayı hafifçe cezalandır
      if (myCount >= 5 && relPt > 6) {
        score -= (myCount - 4) * 3.5;
      }
    } else if (myCount === 1) {
      consecutiveHomeMade = 0;
      // Açık taş (blot) riski (yalnız temas varsa)
      if (hasContact) {
        let directThreats = oppBar > 0 && relPt >= 19 ? 2 : 0;
        for (let d = 1; d <= 6; d += 1) {
          const oppPt = player === 'p1' ? pt - d : pt + d;
          if (oppPt >= 1 && oppPt <= 24) {
            const ov = state.points[oppPt - 1] || 0;
            const oppHas = opp === 'p1' ? ov > 0 : ov < 0;
            if (oppHas) directThreats += 1;
          }
        }
        const riskFactor = relPt <= 6 ? 1.55 : relPt <= 12 ? 1.25 : 0.85;
        score -= (9 + directThreats * 11) * riskFactor;
      }
    }
  }

  return score;
}

/**
 * Bot (Yapay Zeka) için mevcut zarlarla oynanabilecek en iyi yasal hamle dizisini seçer.
 */
export function chooseBestBotTurn(
  state: BackgammonBoardState,
  player: BackgammonPlayerKey,
  remainingDice: readonly number[]
): BackgammonMoveOption[] {
  if (remainingDice.length === 0) return [];

  let bestScore = -Infinity;
  let bestSeq: BackgammonMoveOption[] = [];
  const visited = new Set<string>();
  let explored = 0;
  const MAX_NODES = 650;

  const boardKey = (s: BackgammonBoardState, dice: readonly number[]): string =>
    `${s.barP1},${s.barP2},${s.borneOffP1},${s.borneOffP2}|${s.points.join(',')}|${dice.join(',')}`;

  const search = (
    curState: BackgammonBoardState,
    curDice: readonly number[],
    acc: BackgammonMoveOption[]
  ) => {
    if (explored >= MAX_NODES) return;
    explored += 1;

    const moves = getLegalMoves(curState, player, curDice);
    if (moves.length === 0 || curDice.length === 0 || getPlayerBorneOff(curState, player) >= 15) {
      const sc = evaluateBoardForPlayer(curState, player) + (Math.random() - 0.5) * 0.6;
      if (sc > bestScore) {
        bestScore = sc;
        bestSeq = acc;
      }
      return;
    }

    // Aynı (from, to, die) kombinasyonlarını tekilleştir
    const seenStep = new Set<string>();
    for (const mv of moves) {
      const sk = `${mv.from}-${mv.to}-${mv.die}`;
      if (seenStep.has(sk)) continue;
      seenStep.add(sk);

      const { nextState } = applySingleStep(curState, player, mv.from, mv.to);
      const rest = removeOneDie(curDice, mv.die);
      const bk = boardKey(nextState, rest);
      if (visited.has(bk)) continue;
      visited.add(bk);

      search(nextState, rest, [...acc, mv]);
    }
  };

  search(state, remainingDice, []);
  return bestSeq;
}
