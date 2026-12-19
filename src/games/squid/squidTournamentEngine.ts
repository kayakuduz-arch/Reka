import {
  type DalgonaShape,
  type MarbleSubGame,
  type SquidBotDifficulty,
  type SquidBotPersonality,
  type SquidContestant,
  type SquidStageId,
} from './types';

/** Strict Season 1 Tournament Stage Sequence — never skips or reorders main stages */
export function buildSquidStageSequence(includeDdakji: boolean): SquidStageId[] {
  const seq: SquidStageId[] = [];
  if (includeDdakji) seq.push('ddakji');
  seq.push('red_light', 'dalgona', 'tug_of_war', 'marbles', 'glass_bridge', 'squid_final');
  return seq;
}

const BOT_FIRST_NAMES = [
  'Ki-hoon', 'Sang-woo', 'Sae-byeok', 'Ali', 'Ji-yeong', 'Deok-su', 'Min-su', 'Hyun-ju',
  'Jun-hee', 'Yong-sik', 'Dae-ho', 'Myung-gi', 'Se-mi', 'Efe', 'Kaan', 'Mert', 'Selin',
  'Zeynep', 'Deniz', 'Arda', 'Buse', 'Kerem', 'Cem', 'Elif', 'Emre', 'Nisa', 'Yusuf',
  'Ece', 'Burak', 'Defne', 'Oğuz', 'Sude', 'Hakan', 'Aylin', 'Tuna', 'İrem',
];

const BOT_HAIR_COLORS = ['#111111', '#1e1b18', '#362314', '#4a3525', '#222222', '#6b4226'];

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildBotPersonality(
  difficulty: SquidBotDifficulty,
  rng: () => number
): SquidBotPersonality {
  const diffBias = difficulty === 'hard' ? 0.18 : difficulty === 'easy' ? -0.18 : 0;
  return {
    reactionMs: Math.round(
      Math.max(110, Math.min(680, (difficulty === 'hard' ? 190 : difficulty === 'easy' ? 420 : 290) + (rng() - 0.5) * 240))
    ),
    riskLevel: Math.max(0.1, Math.min(0.95, 0.25 + rng() * 0.65)),
    skill: Math.max(0.18, Math.min(0.96, 0.52 + diffBias + (rng() - 0.5) * 0.42)),
    patience: Math.max(0.1, Math.min(0.95, 0.2 + rng() * 0.72)),
    memoryAccuracy: Math.max(0.32, Math.min(0.98, 0.65 + diffBias + (rng() - 0.5) * 0.35)),
    paceBias: 0.86 + rng() * 0.32,
  };
}

/** Generate complete 20..456 numbered contestant roster with locked human faces & unique numbers */
export function buildTournamentRoster(params: {
  totalCapacity: number;
  humans: Array<{
    userId: string;
    displayName: string;
    username: string;
    avatarUrl: string | null;
    playerNumber?: number;
    faceModelId?: 0 | 1 | 2 | 3;
    hairStyleId?: 0 | 1 | 2 | 3 | 4 | 5;
    isMe: boolean;
  }>;
  fillBots: boolean;
  difficulty: SquidBotDifficulty;
  seed: number;
}): SquidContestant[] {
  const rng = seededRand(params.seed || 45601);
  const usedNumbers = new Set<number>();
  const roster: SquidContestant[] = [];

  const allocNumber = (preferred?: number) => {
    if (preferred && preferred >= 1 && preferred <= 456 && !usedNumbers.has(preferred)) {
      usedNumbers.add(preferred);
      return preferred;
    }
    // Prefer iconic numbers up to totalCapacity
    const cap = Math.max(params.totalCapacity, 20);
    for (let tries = 0; tries < 40; tries++) {
      const candidate = 1 + Math.floor(rng() * Math.min(456, cap));
      if (!usedNumbers.has(candidate)) {
        usedNumbers.add(candidate);
        return candidate;
      }
    }
    for (let n = 1; n <= 456; n++) {
      if (!usedNumbers.has(n)) {
        usedNumbers.add(n);
        return n;
      }
    }
    return 456;
  };

  // Add real human contestants first
  for (const h of params.humans) {
    const num = allocNumber(h.playerNumber ?? (h.isMe ? 456 : undefined));
    roster.push({
      id: h.userId,
      userId: h.userId,
      playerNumber: num,
      displayName: h.displayName,
      username: h.username,
      avatarUrl: h.avatarUrl,
      isBot: false,
      isHuman: true,
      isMe: h.isMe,
      faceModelId: h.faceModelId ?? ((Math.floor(rng() * 4) % 4) as 0 | 1 | 2 | 3),
      hairStyleId: h.hairStyleId ?? ((Math.floor(rng() * 6) % 6) as 0 | 1 | 2 | 3 | 4 | 5),
      hairColor: BOT_HAIR_COLORS[Math.floor(rng() * BOT_HAIR_COLORS.length)],
      heightScale: 0.96 + rng() * 0.08,
      buildScale: 0.96 + rng() * 0.08,
      walkStyleOffset: rng() * Math.PI * 2,
      alive: true,
      eliminatedAtStage: null,
      qualifiedCurrentStage: false,
      ddakjiBonus: false,
      teamSide: null,
      bridgeOrder: 0,
      marblesCount: 10,
      x: (rng() - 0.5) * 10,
      y: 0,
      z: (rng() - 0.5) * 10,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      anim: 'idle',
      animTime: 0,
      ai: buildBotPersonality(params.difficulty, rng),
      rlRedReactionTimer: 0,
      rlStopTarget: false,
      bridgeStep: -1,
      finalStamina: 100,
      finalCooldown: 0,
    });
  }

  // Fill remaining slots with individualized AI bots if enabled
  if (params.fillBots) {
    const needed = Math.max(0, params.totalCapacity - roster.length);
    for (let i = 0; i < needed; i++) {
      const num = allocNumber();
      const name = BOT_FIRST_NAMES[(i + Math.floor(rng() * 12)) % BOT_FIRST_NAMES.length];
      roster.push({
        id: `bot_${num}_${i}`,
        userId: null,
        playerNumber: num,
        displayName: `${name} #${String(num).padStart(3, '0')}`,
        username: `player_${String(num).padStart(3, '0')}`,
        avatarUrl: null,
        isBot: true,
        isHuman: false,
        isMe: false,
        faceModelId: (Math.floor(rng() * 4) % 4) as 0 | 1 | 2 | 3,
        hairStyleId: (Math.floor(rng() * 6) % 6) as 0 | 1 | 2 | 3 | 4 | 5,
        hairColor: BOT_HAIR_COLORS[Math.floor(rng() * BOT_HAIR_COLORS.length)],
        heightScale: 0.93 + rng() * 0.14,
        buildScale: 0.92 + rng() * 0.16,
        walkStyleOffset: rng() * Math.PI * 2,
        alive: true,
        eliminatedAtStage: null,
        qualifiedCurrentStage: false,
        ddakjiBonus: false,
        teamSide: null,
        bridgeOrder: 0,
        marblesCount: 10,
        x: (rng() - 0.5) * 14,
        y: 0,
        z: (rng() - 0.5) * 14,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: (rng() - 0.5) * Math.PI * 2,
        anim: 'idle',
        animTime: rng() * 5,
        ai: buildBotPersonality(params.difficulty, rng),
        rlRedReactionTimer: 0,
        rlStopTarget: false,
        bridgeStep: -1,
        finalStamina: 100,
        finalCooldown: 0,
      });
    }
  }

  return roster.sort((a, b) => a.playerNumber - b.playerNumber);
}

// ============================================================================
// OYUN 2 – DALGONA PARAMETRIC SHAPE PATHS & PRECISION DISTANCE MATH
// ============================================================================
export interface DalgonaPoint {
  x: number; // normalized -1..1
  y: number; // normalized -1..1
}

export function getDalgonaShapePath(shape: DalgonaShape): DalgonaPoint[] {
  const pts: DalgonaPoint[] = [];
  if (shape === 'circle') {
    const N = 48;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      pts.push({ x: Math.cos(a) * 0.62, y: Math.sin(a) * 0.62 });
    }
    return pts;
  }
  if (shape === 'triangle') {
    const verts: DalgonaPoint[] = [
      { x: 0, y: -0.68 },
      { x: 0.64, y: 0.52 },
      { x: -0.64, y: 0.52 },
      { x: 0, y: -0.68 },
    ];
    for (let e = 0; e < 3; e++) {
      for (let k = 0; k < 16; k++) {
        const t = k / 16;
        pts.push({
          x: verts[e].x + (verts[e + 1].x - verts[e].x) * t,
          y: verts[e].y + (verts[e + 1].y - verts[e].y) * t,
        });
      }
    }
    pts.push(verts[0]);
    return pts;
  }
  if (shape === 'star') {
    const verts: DalgonaPoint[] = [];
    for (let i = 0; i <= 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
      const r = i % 2 === 0 ? 0.7 : 0.31;
      verts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    for (let e = 0; e < 10; e++) {
      for (let k = 0; k < 6; k++) {
        const t = k / 6;
        pts.push({
          x: verts[e].x + (verts[e + 1].x - verts[e].x) * t,
          y: verts[e].y + (verts[e + 1].y - verts[e].y) * t,
        });
      }
    }
    pts.push(verts[0]);
    return pts;
  }
  // Umbrella (Şemsiye — iconic hardest shape!)
  // Top dome arc (-PI to 0), scalloped lower canopy, straight handle + J-hook!
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI + (i / 24) * Math.PI;
    pts.push({ x: Math.cos(a) * 0.66, y: -0.06 + Math.sin(a) * 0.58 });
  }
  // Right-to-center scalloped canopy underside
  const scallops: DalgonaPoint[] = [
    { x: 0.44, y: -0.14 },
    { x: 0.22, y: -0.06 },
    { x: 0.08, y: -0.06 },
    { x: 0.08, y: 0.56 },
    { x: 0.2, y: 0.68 },
    { x: 0.32, y: 0.58 },
    { x: 0.24, y: 0.52 },
    { x: 0.16, y: 0.57 },
    { x: -0.06, y: 0.56 },
    { x: -0.06, y: -0.06 },
    { x: -0.24, y: -0.14 },
    { x: -0.45, y: -0.06 },
    { x: -0.66, y: -0.06 },
  ];
  for (let e = 0; e < scallops.length - 1; e++) {
    for (let k = 0; k < 4; k++) {
      const t = k / 4;
      pts.push({
        x: scallops[e].x + (scallops[e + 1].x - scallops[e].x) * t,
        y: scallops[e].y + (scallops[e + 1].y - scallops[e].y) * t,
      });
    }
  }
  pts.push(scallops[scallops.length - 1]);
  return pts;
}

export function getDalgonaDifficulty(shape: DalgonaShape): {
  label: string;
  tolerance: number;
  crackRate: number;
  timeSec: number;
} {
  if (shape === 'circle') return { label: 'Daire (Kolay)', tolerance: 0.14, crackRate: 0.65, timeSec: 65 };
  if (shape === 'triangle') return { label: 'Üçgen (Orta)', tolerance: 0.125, crackRate: 0.8, timeSec: 65 };
  if (shape === 'star') return { label: 'Yıldız (Zor)', tolerance: 0.11, crackRate: 0.95, timeSec: 75 };
  return { label: 'Şemsiye (Çok Zor)', tolerance: 0.098, crackRate: 1.12, timeSec: 85 };
}

// ============================================================================
// OYUN 4 – MARBLES (5 ALT OYUN MOTORU + STRATEJİK BOT AI)
// ============================================================================
export const MARBLE_SUBGAMES: Array<{ id: MarbleSubGame; title: string; desc: string }> = [
  { id: 'odd_even', title: '1. Tek / Çift Tahmin', desc: 'Avucundaki misket sayısının tek mi çift mi olduğunu tahmin et!' },
  { id: 'line_throw', title: '2. Çizgiye En Yakın Atış', desc: 'Gücü hassas ayarla, misketini hedef çizgisine en yakın düşür!' },
  { id: 'target_marble', title: '3. Hedef Miskete Yaklaşma', desc: 'Ortadaki altın miskete rakibinden daha yakın dur!' },
  { id: 'ring_capture', title: '4. Çember İçi Kazanma', desc: 'Çemberdeki misketleri tek hamlede dışarı vur!' },
  { id: 'distance_guess', title: '5. Mesafe Tahmini', desc: 'İki misket arasındaki gerçek santimetre mesafesini en yakın tahmin et!' },
];

export function simulateBotMarbleBet(botMarbles: number, bot: SquidContestant): number {
  const maxBet = Math.max(1, Math.min(botMarbles, 5));
  if (botMarbles <= 2) return botMarbles;
  const aggression = bot.ai.riskLevel;
  return Math.max(1, Math.min(maxBet, Math.round(1 + aggression * (maxBet - 1))));
}

// ============================================================================
// OYUN 5 – GLASS BRIDGE GENERATOR (14 STEPS, TEMPERED VS FRAGILE)
// ============================================================================
export interface GlassBridgeStep {
  index: number;
  safeSide: 'left' | 'right';
  leftBroken: boolean;
  rightBroken: boolean;
  revealedSafe: boolean;
}

export function buildGlassBridge(stepsCount: number, seed: number): GlassBridgeStep[] {
  const rng = seededRand(seed + 991);
  const steps: GlassBridgeStep[] = [];
  for (let i = 0; i < stepsCount; i++) {
    steps.push({
      index: i,
      safeSide: rng() < 0.5 ? 'left' : 'right',
      leftBroken: false,
      rightBroken: false,
      revealedSafe: false,
    });
  }
  return steps;
}

// ============================================================================
// OYUN 6 – SQUID GAME FINAL COURT BOUNDARY MATH
// ============================================================================
// Squid Court spans z in [-7.5, +7.5], x in [-4.5, +4.5]:
//   - Head Circle (Goal for Offense): center (0, -6.0), radius 1.55
//   - Neck: |x| <= 0.85, z in [-4.7, -3.4]
//   - Triangle Body: z in [-3.4, +3.6], halfWidth interpolates 0.85 -> 3.6
//   - Square Base: |x| <= 3.6, z in [+3.6, +6.8]
export function isInsideSquidCourt(x: number, z: number): boolean {
  // Head circle
  if (Math.hypot(x, z + 6.0) <= 1.62) return true;
  // Neck
  if (z >= -4.8 && z <= -3.3 && Math.abs(x) <= 0.95) return true;
  // Triangle body
  if (z >= -3.4 && z <= 3.65) {
    const t = (z + 3.4) / 7.05;
    const hw = 0.9 + t * 2.8;
    if (Math.abs(x) <= hw) return true;
  }
  // Square base
  if (z >= 3.6 && z <= 6.85 && Math.abs(x) <= 3.7) return true;
  return false;
}

export function isInsideSquidHead(x: number, z: number): boolean {
  return Math.hypot(x, z + 6.0) <= 1.48;
}

/** Eliminate bots fairly for stages with large survivor pools so every stage trims cleanly down to Final 2! */
export function resolveStageBotSurvivors(
  roster: SquidContestant[],
  stage: SquidStageId,
  seed: number
): void {
  const rng = seededRand(seed + stage.length * 73);
  const aliveBots = roster.filter((c) => c.alive && c.isBot);

  if (stage === 'dalgona') {
    for (const b of aliveBots) {
      const passChance = 0.42 + b.ai.skill * 0.42;
      if (rng() < passChance) {
        b.qualifiedCurrentStage = true;
      } else {
        b.alive = false;
        b.eliminatedAtStage = 'dalgona';
      }
    }
  } else if (stage === 'marbles') {
    // Pair alive bots; higher skill + slight luck advances (~50% survive!)
    const shuffled = [...aliveBots].sort(() => rng() - 0.5);
    for (let i = 0; i + 1 < shuffled.length; i += 2) {
      const a = shuffled[i];
      const b = shuffled[i + 1];
      const aScore = a.ai.skill + rng() * 0.45;
      const bScore = b.ai.skill + rng() * 0.45;
      const winner = aScore >= bScore ? a : b;
      const loser = winner === a ? b : a;
      winner.qualifiedCurrentStage = true;
      winner.marblesCount = 20;
      loser.alive = false;
      loser.marblesCount = 0;
      loser.eliminatedAtStage = 'marbles';
    }
    if (shuffled.length % 2 === 1) {
      shuffled[shuffled.length - 1].qualifiedCurrentStage = true;
    }
  }
}
