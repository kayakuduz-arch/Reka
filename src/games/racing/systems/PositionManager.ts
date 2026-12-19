import type { RaceMode, VehicleRuntimeState } from '../types';

/**
 * PositionManager — Yalnızca checkpoint sayısına değil,
 * (Tur + Doğrulanmış Checkpoint + Pist İlerleme Oranı) birleşimine göre
 * milimetrik gerçek zamanlı sıralama hesaplar. Drift Race ve Team Race modlarını da destekler.
 */
export class PositionManager {
  updatePositions(cars: VehicleRuntimeState[], mode: RaceMode): VehicleRuntimeState[] {
    const sorted = [...cars].sort((a, b) => {
      // Elenenler her zaman arkada sıralanır
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;

      // Yarışı tamamlayanlar bitiş süresine göre sıralanır
      if (a.finished && b.finished) {
        return (a.finishTimeMs ?? Infinity) - (b.finishTimeMs ?? Infinity);
      }
      if (a.finished !== b.finished) return a.finished ? -1 : 1;

      if (mode === 'drift_race') {
        if (Math.abs(b.currentDriftPoints - a.currentDriftPoints) > 80) {
          return b.currentDriftPoints - a.currentDriftPoints;
        }
      }

      return b.totalProgress - a.totalProgress;
    });

    for (let i = 0; i < sorted.length; i++) {
      sorted[i].racePosition = i + 1;
    }

    return sorted;
  }

  computeTeamScores(cars: VehicleRuntimeState[]): { team1Points: number; team2Points: number } {
    const table = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
    let team1Points = 0;
    let team2Points = 0;
    for (const c of cars) {
      const pts = table[c.racePosition - 1] ?? 0;
      if (c.teamId === 1) team1Points += pts;
      else if (c.teamId === 2) team2Points += pts;
    }
    return { team1Points, team2Points };
  }
}
