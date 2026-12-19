import {
  FULL_PIN_MASK,
  type BowlingFrameCell,
  type BowlingScorecard,
} from './types';

/**
 * Standart 10-Pin Bowling (10 Frame, maks 300 puan) ve Hızlı Mod (5 Frame, maks 150 puan)
 * eksiksiz resmi puanlama motoru.
 *
 * Kurallar:
 * - Normal frame'lerde (1 .. N-1):
 *   - İlk atış 10 ise STRIKE ('X'): Puan = 10 + sonraki 2 atışın toplamı.
 *   - İki atış toplamı 10 ise SPARE ('/'): Puan = 10 + sonraki 1 atış.
 *   - Aksi halde açık frame: Puan = r1 + r2.
 * - Son frame'de (N. frame — klasikte 10. frame):
 *   - İlk atış STRIKE ise 2 ekstra atış hakkı daha verilir (toplam 3 atış).
 *   - İlk 2 atış SPARE ise 1 ekstra atış hakkı daha verilir (toplam 3 atış).
 *   - Açık kalırsa 2 atışta biter.
 */
export function computeBowlingScorecard(
  rolls: readonly number[],
  totalFrames: number = 10
): BowlingScorecard {
  const safeTotal = Math.max(1, Math.min(10, Math.floor(totalFrames)));
  const cleanRolls = rolls.map((r) => Math.max(0, Math.min(10, Math.floor(r))));
  const frames: BowlingFrameCell[] = [];

  let rollIdx = 0;
  let runningTotal = 0;
  let totalStrikes = 0;
  let totalSpares = 0;
  let totalGutters = 0;
  let currentStreak = 0;

  for (const r of cleanRolls) {
    if (r === 0) totalGutters += 1;
  }

  let currentFrameIndex = safeTotal;
  let rollInCurrentFrame = 0;

  for (let f = 0; f < safeTotal; f += 1) {
    const isFinal = f === safeTotal - 1;
    const frameNumber = f + 1;

    if (!isFinal) {
      if (rollIdx >= cleanRolls.length) {
        if (currentFrameIndex === safeTotal) {
          currentFrameIndex = f;
          rollInCurrentFrame = 0;
        }
        frames.push({
          frameNumber,
          rolls: [],
          symbols: ['', ''],
          cumulativeScore: null,
          isStrike: false,
          isSpare: false,
          isComplete: false,
          isSplit: false,
        });
        continue;
      }

      const r1 = cleanRolls[rollIdx];
      if (r1 === 10) {
        // STRIKE!
        totalStrikes += 1;
        currentStreak += 1;
        const b1 = cleanRolls[rollIdx + 1];
        const b2 = cleanRolls[rollIdx + 2];
        const hasScore = b1 !== undefined && b2 !== undefined;
        if (hasScore) {
          runningTotal += 10 + b1 + b2;
        }
        frames.push({
          frameNumber,
          rolls: [10],
          symbols: ['', 'X'],
          cumulativeScore: hasScore ? runningTotal : null,
          isStrike: true,
          isSpare: false,
          isComplete: true,
          isSplit: false,
        });
        rollIdx += 1;
      } else {
        currentStreak = 0;
        const r2 = cleanRolls[rollIdx + 1];
        if (r2 === undefined) {
          if (currentFrameIndex === safeTotal) {
            currentFrameIndex = f;
            rollInCurrentFrame = 1;
          }
          frames.push({
            frameNumber,
            rolls: [r1],
            symbols: [r1 === 0 ? '-' : String(r1), ''],
            cumulativeScore: null,
            isStrike: false,
            isSpare: false,
            isComplete: false,
            isSplit: false,
          });
          rollIdx += 1;
        } else {
          const clampedR2 = Math.min(10 - r1, r2);
          const isSpare = r1 + clampedR2 === 10;
          if (isSpare) totalSpares += 1;
          const b1 = cleanRolls[rollIdx + 2];
          const hasScore = isSpare ? b1 !== undefined : true;
          if (hasScore) {
            runningTotal += isSpare ? 10 + b1 : r1 + clampedR2;
          }
          frames.push({
            frameNumber,
            rolls: [r1, clampedR2],
            symbols: [
              r1 === 0 ? '-' : String(r1),
              isSpare ? '/' : clampedR2 === 0 ? '-' : String(clampedR2),
            ],
            cumulativeScore: hasScore ? runningTotal : null,
            isStrike: false,
            isSpare,
            isComplete: true,
            isSplit: false,
          });
          rollIdx += 2;
        }
      }
    } else {
      // SON FRAME (10. veya 5. Frame — 3 atış kutulu özel kurallar)
      const r1 = cleanRolls[rollIdx];
      const r2 = cleanRolls[rollIdx + 1];
      const r3 = cleanRolls[rollIdx + 2];

      if (r1 === undefined) {
        if (currentFrameIndex === safeTotal) {
          currentFrameIndex = f;
          rollInCurrentFrame = 0;
        }
        frames.push({
          frameNumber,
          rolls: [],
          symbols: ['', '', ''],
          cumulativeScore: null,
          isStrike: false,
          isSpare: false,
          isComplete: false,
          isSplit: false,
        });
        continue;
      }

      const s1 = r1 === 10 ? 'X' : r1 === 0 ? '-' : String(r1);
      if (r1 === 10) {
        totalStrikes += 1;
        currentStreak += 1;
      } else {
        currentStreak = 0;
      }

      if (r2 === undefined) {
        if (currentFrameIndex === safeTotal) {
          currentFrameIndex = f;
          rollInCurrentFrame = 1;
        }
        frames.push({
          frameNumber,
          rolls: [r1],
          symbols: [s1, '', ''],
          cumulativeScore: null,
          isStrike: r1 === 10,
          isSpare: false,
          isComplete: false,
          isSplit: false,
        });
        continue;
      }

      let s2: string;
      let isSpareFinal = false;
      if (r1 === 10) {
        s2 = r2 === 10 ? 'X' : r2 === 0 ? '-' : String(r2);
        if (r2 === 10) {
          totalStrikes += 1;
          currentStreak += 1;
        } else {
          currentStreak = 0;
        }
      } else if (r1 + r2 >= 10) {
        s2 = '/';
        isSpareFinal = true;
        totalSpares += 1;
      } else {
        s2 = r2 === 0 ? '-' : String(r2);
      }

      const needsThird = r1 === 10 || isSpareFinal;

      if (!needsThird) {
        runningTotal += r1 + r2;
        frames.push({
          frameNumber,
          rolls: [r1, r2],
          symbols: [s1, s2, ''],
          cumulativeScore: runningTotal,
          isStrike: false,
          isSpare: false,
          isComplete: true,
          isSplit: false,
        });
        rollIdx += 2;
      } else if (r3 === undefined) {
        if (currentFrameIndex === safeTotal) {
          currentFrameIndex = f;
          rollInCurrentFrame = 2;
        }
        frames.push({
          frameNumber,
          rolls: [r1, r2],
          symbols: [s1, s2, ''],
          cumulativeScore: null,
          isStrike: r1 === 10,
          isSpare: isSpareFinal,
          isComplete: false,
          isSplit: false,
        });
      } else {
        let s3: string;
        if (r1 === 10 && r2 < 10 && r2 + r3 >= 10) {
          s3 = '/';
          totalSpares += 1;
        } else if (r3 === 10) {
          s3 = 'X';
          totalStrikes += 1;
          currentStreak += 1;
        } else if (r3 === 0) {
          s3 = '-';
        } else {
          s3 = String(r3);
        }

        runningTotal += r1 + r2 + r3;
        frames.push({
          frameNumber,
          rolls: [r1, r2, r3],
          symbols: [s1, s2, s3],
          cumulativeScore: runningTotal,
          isStrike: r1 === 10,
          isSpare: isSpareFinal,
          isComplete: true,
          isSplit: false,
        });
        rollIdx += 3;
      }
    }
  }

  const isComplete = frames.every((fr) => fr.isComplete);
  let lastValidScore = 0;
  for (const fr of frames) {
    if (fr.cumulativeScore !== null) lastValidScore = fr.cumulativeScore;
  }

  return {
    totalFrames: safeTotal,
    rolls: cleanRolls,
    frames,
    totalScore: lastValidScore,
    currentFrameIndex: isComplete ? safeTotal : currentFrameIndex,
    rollInCurrentFrame: isComplete ? 0 : rollInCurrentFrame,
    isComplete,
    strikeStreak: currentStreak,
    totalStrikes,
    totalSpares,
    totalGutters,
  };
}

/**
 * Bir oyuncunun mevcut atışından sonra bir sonraki atışta lobutların
 * 10'lu tam dizilime sıfırlanması gerekip gerekmediğini ve sıranın
 * sonraki oyuncuya geçip geçmeyeceğini döndürür.
 */
export function evaluatePostRollTransition(params: {
  rollsBefore: readonly number[];
  pinsKnocked: number;
  standingMaskAfter: number;
  totalFrames: number;
}): {
  nextRolls: number[];
  nextStandingMask: number;
  frameEnded: boolean;
  wasStrike: boolean;
  wasSpare: boolean;
  shouldResetRack: boolean;
  scorecard: BowlingScorecard;
} {
  const beforeCard = computeBowlingScorecard(params.rollsBefore, params.totalFrames);
  const fIdx = beforeCard.currentFrameIndex;
  const rInF = beforeCard.rollInCurrentFrame;
  const isFinal = fIdx === params.totalFrames - 1;

  const nextRolls = [...params.rollsBefore, params.pinsKnocked];
  const afterCard = computeBowlingScorecard(nextRolls, params.totalFrames);

  let wasStrike = false;
  let wasSpare = false;
  let shouldResetRack = false;
  let frameEnded = false;

  if (!isFinal) {
    if (rInF === 0) {
      if (params.pinsKnocked === 10 || params.standingMaskAfter === 0) {
        wasStrike = true;
        shouldResetRack = true;
        frameEnded = true;
      } else {
        shouldResetRack = false;
        frameEnded = false;
      }
    } else {
      const firstRoll = beforeCard.frames[fIdx]?.rolls[0] ?? 0;
      if (firstRoll + params.pinsKnocked >= 10 || params.standingMaskAfter === 0) {
        wasSpare = true;
      }
      shouldResetRack = true;
      frameEnded = true;
    }
  } else {
    // Son Frame (10. veya 5.)
    const curFrameAfter = afterCard.frames[fIdx];
    frameEnded = Boolean(curFrameAfter?.isComplete);

    if (rInF === 0) {
      if (params.pinsKnocked === 10 || params.standingMaskAfter === 0) {
        wasStrike = true;
        shouldResetRack = true;
      } else {
        shouldResetRack = false;
      }
    } else if (rInF === 1) {
      const r1 = curFrameAfter?.rolls[0] ?? 0;
      if (r1 === 10) {
        if (params.pinsKnocked === 10 || params.standingMaskAfter === 0) {
          wasStrike = true;
          shouldResetRack = true;
        } else {
          shouldResetRack = false;
        }
      } else if (r1 + params.pinsKnocked >= 10 || params.standingMaskAfter === 0) {
        wasSpare = true;
        shouldResetRack = true;
      } else {
        shouldResetRack = true;
      }
    } else {
      // 3. bonus atış
      const r1 = curFrameAfter?.rolls[0] ?? 0;
      const r2 = curFrameAfter?.rolls[1] ?? 0;
      if (r1 === 10 && r2 < 10 && r2 + params.pinsKnocked >= 10) {
        wasSpare = true;
      } else if (params.pinsKnocked === 10) {
        wasStrike = true;
      }
      shouldResetRack = true;
    }
  }

  return {
    nextRolls,
    nextStandingMask: shouldResetRack ? FULL_PIN_MASK : params.standingMaskAfter,
    frameEnded,
    wasStrike,
    wasSpare,
    shouldResetRack,
    scorecard: afterCard,
  };
}

/**
 * Kalan lobut maskesinin resmi bowling "Split" (bölünmüş dizilim) olup olmadığını kontrol eder.
 * Headpin (Pin 1 = bit 0) devrilmiş ve en az 2 lobut arasında boşluk kalmışsa split sayılır.
 */
export function isSplitMask(mask: number): boolean {
  if ((mask & 1) !== 0) return false; // 1. lobut ayaktaysa split değildir
  const standing: number[] = [];
  for (let i = 0; i < 10; i++) {
    if ((mask & (1 << i)) !== 0) standing.push(i + 1);
  }
  if (standing.length < 2) return false;
  // Basit yatay boşluk kontrolü (Pin X kolonları: 7=-3, 4=-2, 2/8=-1, 1/5=0, 3/9=1, 6=2, 10=3)
  const colMap: Record<number, number> = {
    7: -3,
    4: -2,
    2: -1,
    8: -1,
    1: 0,
    5: 0,
    3: 1,
    9: 1,
    6: 2,
    10: 3,
  };
  const cols = Array.from(new Set(standing.map((p) => colMap[p]))).sort((a, b) => a - b);
  for (let i = 1; i < cols.length; i++) {
    if (cols[i] - cols[i - 1] >= 2) return true;
  }
  return false;
}

export function getStrikeCallout(streak: number): string {
  if (streak >= 5) return `${streak}× ÜST ÜSTE STRIKE! 🔥`;
  if (streak === 4) return 'FOUR-BAGGER! ⚡';
  if (streak === 3) return 'TURKEY! 🦃🔥';
  if (streak === 2) return 'DOUBLE STRIKE! ✨';
  return 'STRIKE! 🎳';
}
