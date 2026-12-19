import type { VehicleRuntimeState } from '../types';

/**
 * LapManager — Tur sayacı, en iyi tur zamanı, son tur tetikleyicisi ve bitiş tespiti.
 */
export class LapManager {
  onLapCompleted(
    state: VehicleRuntimeState,
    totalLaps: number,
    raceElapsedMs: number
  ): { finishedRace: boolean; enteredFinalLap: boolean; lapTimeMs: number } {
    const lapTimeMs = Math.max(1000, raceElapsedMs - state.lapStartTimeMs);
    state.lapStartTimeMs = raceElapsedMs;

    if (state.bestLapMs === null || lapTimeMs < state.bestLapMs) {
      state.bestLapMs = lapTimeMs;
    }

    if (state.currentLap >= totalLaps) {
      state.finished = true;
      state.finishTimeMs = raceElapsedMs;
      state.totalProgress = totalLaps + 0.001;
      return { finishedRace: true, enteredFinalLap: false, lapTimeMs };
    }

    state.currentLap += 1;
    const enteredFinalLap = state.currentLap === totalLaps;
    return { finishedRace: false, enteredFinalLap, lapTimeMs };
  }
}
