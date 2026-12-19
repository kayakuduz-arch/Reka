import {
  assignRolesRandomly,
  deriveAvatarCosmetics,
} from './vampireRoles';
import {
  DEFAULT_VAMPIRE_SETTINGS,
  VAMPIRE_MAX_PLAYERS,
  VAMPIRE_MIN_PLAYERS,
  type DawnEventSummary,
  type DetectiveReport,
  type EliminationSummary,
  type VampireChatChannel,
  type VampireMatchState,
  type VampirePlayerEntity,
  type VampireRole,
  type VampireRoomMode,
  type VampireRoomSettings,
  type VampireTeam,
} from './types';

export const VAMPIRE_BOT_NAMES = [
  'Efe', 'Zeynep', 'Mert', 'Defne', 'Kerem', 'Elif', 'Arda', 'Selin', 'Berk', 'Nil',
  'Can', 'Sude', 'Emir', 'Deniz', 'Aslı', 'Burak', 'İrem', 'Kaan', 'Melis', 'Yusuf',
] as const;

/**
 * Köy meydanı toplantı çemberi (20 oyuncunun kamp ateşi etrafındaki koordinatları)
 */
export function getCampfireSeatPosition(seatIndexZeroBased: number, totalPlayers: number): {
  x: number;
  z: number;
  yaw: number;
} {
  const count = Math.max(7, totalPlayers);
  const angle = (seatIndexZeroBased / count) * Math.PI * 2;
  const radius = count > 14 ? 5.6 : 4.7;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  // Merkeze (kamp ateşine) baksın
  const yaw = Math.atan2(-x, -z);
  return { x, z, yaw };
}

export function createInitialPlayerStats() {
  return {
    correctVotes: 0,
    wrongVotes: 0,
    survivedRounds: 0,
    survivedSeconds: 0,
    successfulSaves: 0,
    successfulInvestigations: 0,
    vampireEliminations: 0,
  };
}

export function createBotPracticeLobby(params: {
  myId: string;
  myUsername: string;
  myDisplayName: string;
  myAvatarUrl: string | null;
  playerCount?: number;
  settings?: Partial<VampireRoomSettings>;
}): VampireMatchState {
  const total = Math.max(
    VAMPIRE_MIN_PLAYERS,
    Math.min(VAMPIRE_MAX_PLAYERS, params.playerCount ?? 10)
  );
  const settings: VampireRoomSettings = {
    ...DEFAULT_VAMPIRE_SETTINGS,
    ...params.settings,
    maxPlayers: Math.max(total, params.settings?.maxPlayers ?? total),
  };

  const players: VampirePlayerEntity[] = [];
  const p0Pos = getCampfireSeatPosition(0, total);
  players.push({
    id: params.myId,
    seatNumber: 1,
    username: params.myUsername || 'oyuncu',
    displayName: params.myDisplayName || 'Sen',
    avatarUrl: params.myAvatarUrl,
    isHost: true,
    isBot: false,
    isReady: true,
    alive: true,
    isGhost: false,
    isAfk: false,
    missedTurns: 0,
    online: true,
    cosmetics: deriveAvatarCosmetics(params.myId),
    stats: createInitialPlayerStats(),
    x: p0Pos.x,
    z: p0Pos.z,
    yaw: p0Pos.yaw,
  });

  for (let i = 1; i < total; i += 1) {
    const botId = `vbot-${i}`;
    const name = VAMPIRE_BOT_NAMES[i % VAMPIRE_BOT_NAMES.length];
    const pos = getCampfireSeatPosition(i, total);
    players.push({
      id: botId,
      seatNumber: i + 1,
      username: name.toLocaleLowerCase('tr-TR'),
      displayName: name,
      avatarUrl: null,
      isHost: false,
      isBot: true,
      isReady: true,
      alive: true,
      isGhost: false,
      isAfk: false,
      missedTurns: 0,
      online: true,
      cosmetics: deriveAvatarCosmetics(botId + name),
      stats: createInitialPlayerStats(),
      x: pos.x * 1.18,
      z: pos.z * 1.18,
      yaw: pos.yaw,
    });
  }

  return {
    roomId: 'practice-village',
    roomCode: 'KOY3D',
    mode: 'private' as VampireRoomMode,
    phase: 'lobby',
    dayNumber: 0,
    phaseEndsAtMs: 0,
    startedAtMs: null,
    settings,
    players,
    vampireVotes: {},
    doctorTargets: {},
    doctorLastSelfProtectNight: {},
    detectiveTargets: {},
    detectiveReportsByUser: {},
    dayVotes: {},
    runoffCandidates: [],
    lastDawn: null,
    lastElimination: null,
    winnerSide: null,
    winReason: null,
    messages: [
      {
        id: 'sys-welcome',
        senderId: 'system',
        senderName: 'Köy Meydanı',
        senderSeat: 0,
        channel: 'all',
        body: '3D Vampir Köylü meydanına hoş geldin! Gez, zıpla, emote at ve hazır olduğunda oyunu başlat.',
        createdAt: Date.now(),
      },
    ],
  };
}

/**
 * Kazanan taraf kontrolü:
 *  - Tüm vampirler elendiyse -> KÖYLÜLER KAZANDI
 *  - Yaşayan vampir sayısı >= yaşayan köylü tarafı -> VAMPİRLER KAZANDI
 */
export function evaluateVampireWinCondition(
  players: readonly VampirePlayerEntity[]
): { winner: VampireTeam; reason: string } | null {
  const living = players.filter((p) => p.alive);
  const livingVampires = living.filter((p) => p.role === 'vampire').length;
  const livingVillagerSide = living.length - livingVampires;

  if (livingVampires === 0) {
    return {
      winner: 'villagers',
      reason: 'Köydeki tüm vampirler bulundu ve sürgün edildi!',
    };
  }
  if (livingVampires >= livingVillagerSide) {
    return {
      winner: 'vampires',
      reason: 'Vampirler köyde sayısal üstünlüğü ele geçirdi!',
    };
  }
  return null;
}

/**
 * Lobby -> Rol Dağıtımı geçişi (en az 7 oyuncu zorunlu!)
 */
export function startVampireMatch(
  state: VampireMatchState,
  preferredMyRole?: { userId: string; role: VampireRole } | null,
  nowMs = Date.now()
): VampireMatchState {
  if (state.players.length < VAMPIRE_MIN_PLAYERS) {
    throw new Error(`NEED_PLAYERS: Oyunu başlatmak için en az ${VAMPIRE_MIN_PLAYERS} oyuncu gerekir.`);
  }
  if (state.players.length > VAMPIRE_MAX_PLAYERS) {
    throw new Error(`TOO_MANY_PLAYERS: En fazla ${VAMPIRE_MAX_PLAYERS} oyuncu olabilir.`);
  }

  const assigned = assignRolesRandomly(
    state.players.map((p) => p.id),
    state.settings
  );

  // Pratik modda oyuncu belirli bir rolü test etmek istediyse adil takas yap
  if (preferredMyRole && assigned[preferredMyRole.userId]) {
    const wanted = preferredMyRole.role;
    const current = assigned[preferredMyRole.userId];
    if (current !== wanted) {
      const swapId = Object.keys(assigned).find(
        (id) => id !== preferredMyRole.userId && assigned[id] === wanted
      );
      if (swapId) {
        assigned[swapId] = current;
        assigned[preferredMyRole.userId] = wanted;
      }
    }
  }

  const players = state.players.map((p, idx) => {
    const seatPos = getCampfireSeatPosition(idx, state.players.length);
    return {
      ...p,
      role: assigned[p.id],
      alive: true,
      isGhost: false,
      isAfk: false,
      missedTurns: 0,
      stats: createInitialPlayerStats(),
      x: seatPos.x,
      z: seatPos.z,
      yaw: seatPos.yaw,
    };
  });

  return {
    ...state,
    phase: 'role_reveal',
    dayNumber: 1,
    startedAtMs: nowMs,
    phaseEndsAtMs: nowMs + 6_500,
    players,
    vampireVotes: {},
    doctorTargets: {},
    doctorLastSelfProtectNight: {},
    detectiveTargets: {},
    detectiveReportsByUser: {},
    dayVotes: {},
    runoffCandidates: [],
    lastDawn: null,
    lastElimination: null,
    winnerSide: null,
    winReason: null,
  };
}

/**
 * Gece Fazını Başlat
 */
export function enterNightPhase(state: VampireMatchState, nowMs = Date.now()): VampireMatchState {
  return {
    ...state,
    phase: 'night',
    phaseEndsAtMs: nowMs + state.settings.nightSeconds * 1000,
    vampireVotes: {},
    doctorTargets: {},
    detectiveTargets: {},
    dayVotes: {},
    runoffCandidates: [],
  };
}

/**
 * Gece Eylemi Kaydet:
 *  - Vampir: Yaşayan bir köylü tarafı oyuncuya saldırı oyu verir
 *  - Doktor: Yaşayan bir oyuncuyu korur (ardışık kendini koruma kontrolü dahil)
 *  - Dedektif: Yaşayan başka bir oyuncuyu araştırır
 */
export function submitNightAction(
  state: VampireMatchState,
  actorId: string,
  targetId: string
): { accepted: boolean; reason?: string; nextState: VampireMatchState } {
  if (state.phase !== 'night') {
    return { accepted: false, reason: 'Gece fazı aktif değil.', nextState: state };
  }
  const actor = state.players.find((p) => p.id === actorId);
  const target = state.players.find((p) => p.id === targetId);
  if (!actor || !actor.alive) {
    return { accepted: false, reason: 'Yalnızca yaşayan oyuncular gece eylemi yapabilir.', nextState: state };
  }
  if (!target || !target.alive) {
    return { accepted: false, reason: 'Hedef oyuncu hayatta değil.', nextState: state };
  }

  if (actor.role === 'vampire') {
    if (target.role === 'vampire') {
      return { accepted: false, reason: 'Diğer bir vampiri hedef seçemezsin.', nextState: state };
    }
    return {
      accepted: true,
      nextState: {
        ...state,
        vampireVotes: { ...state.vampireVotes, [actorId]: targetId },
      },
    };
  }

  if (actor.role === 'doctor') {
    if (targetId === actorId) {
      if (!state.settings.allowDoctorSelfProtect) {
        return { accepted: false, reason: 'Oda kuralı gereği doktor kendini koruyamaz.', nextState: state };
      }
      const lastSelf = state.doctorLastSelfProtectNight[actorId] ?? -10;
      if (state.dayNumber - lastSelf <= 1) {
        return {
          accepted: false,
          reason: 'Kendini üst üste iki gece koruyamazsın!',
          nextState: state,
        };
      }
    }
    return {
      accepted: true,
      nextState: {
        ...state,
        doctorTargets: { ...state.doctorTargets, [actorId]: targetId },
      },
    };
  }

  if (actor.role === 'detective') {
    if (targetId === actorId) {
      return { accepted: false, reason: 'Kendini araştıramazsın.', nextState: state };
    }
    return {
      accepted: true,
      nextState: {
        ...state,
        detectiveTargets: { ...state.detectiveTargets, [actorId]: targetId },
      },
    };
  }

  return { accepted: false, reason: 'Köylülerin gece özel yeteneği yoktur.', nextState: state };
}

/**
 * Vampir saldırı hedefi çözümleyici:
 *  - Kural 'consensus' (ortak karar): Oy veren tüm yaşayan vampirler AYNI kişiyi seçmeli (en az 1 oy, hepsi aynı hedef).
 *  - Kural 'majority' (oy fazlalığı): En çok oyu alan tek bir hedef olmalı; eşitlik varsa kimse ölmez!
 */
export function resolveVampireTarget(
  state: VampireMatchState
): { targetId: string | null; noConsensus: boolean } {
  const livingVampires = state.players.filter((p) => p.alive && p.role === 'vampire');
  if (livingVampires.length === 0) return { targetId: null, noConsensus: false };

  const counts = new Map<string, number>();
  let totalVotes = 0;

  for (const v of livingVampires) {
    const t = state.vampireVotes[v.id];
    if (t) {
      const targetAlive = state.players.some((p) => p.id === t && p.alive && p.role !== 'vampire');
      if (targetAlive) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
        totalVotes += 1;
      }
    }
  }

  if (totalVotes === 0) {
    return { targetId: null, noConsensus: true };
  }

  // Ortak karar kuralı: Tüm yaşayan vampirler aynı hedefi seçmiş olmalı
  if (state.settings.vampireKillRule === 'consensus') {
    if (counts.size === 1 && totalVotes === livingVampires.length) {
      const [onlyTarget] = counts.keys();
      return { targetId: onlyTarget, noConsensus: false };
    }
    return { targetId: null, noConsensus: true };
  }

  // Oy fazlalığı kuralı: En yüksek oyu alan tek bir hedef olmalı (eşitlikte saldırı iptal!)
  let bestTarget: string | null = null;
  let bestCount = 0;
  let tie = false;

  for (const [tid, cnt] of counts.entries()) {
    if (cnt > bestCount) {
      bestCount = cnt;
      bestTarget = tid;
      tie = false;
    } else if (cnt === bestCount) {
      tie = true;
    }
  }

  if (tie || !bestTarget) {
    return { targetId: null, noConsensus: true };
  }
  return { targetId: bestTarget, noConsensus: false };
}

/**
 * Gece -> Sabah Çözümlemesi (Doktor Koruması, Dedektif Araştırması, Hayalet Dönüşümü, Kazanan Kontrolü)
 */
export function resolveNightToDawn(state: VampireMatchState, nowMs = Date.now()): VampireMatchState {
  const { targetId: vampTargetId, noConsensus } = resolveVampireTarget(state);

  const protectedSet = new Set<string>();
  const nextDoctorSelfNight = { ...state.doctorLastSelfProtectNight };
  for (const doc of state.players.filter((p) => p.alive && p.role === 'doctor')) {
    const t = state.doctorTargets[doc.id];
    if (t) {
      protectedSet.add(t);
      if (t === doc.id) {
        nextDoctorSelfNight[doc.id] = state.dayNumber;
      }
    }
  }

  const savedByDoctor = Boolean(vampTargetId && protectedSet.has(vampTargetId));
  const actualVictimId = vampTargetId && !savedByDoctor ? vampTargetId : null;

  // Dedektif raporları (yalnızca kendi dedektifine gizli!)
  const nextReports: Record<string, DetectiveReport[]> = { ...state.detectiveReportsByUser };
  const successfulDetectiveIds = new Set<string>();
  for (const det of state.players.filter((p) => p.alive && p.role === 'detective')) {
    const tid = state.detectiveTargets[det.id];
    if (!tid) continue;
    const tPlayer = state.players.find((p) => p.id === tid);
    if (!tPlayer) continue;
    const isSuspicious = tPlayer.role === 'vampire';
    if (isSuspicious) successfulDetectiveIds.add(det.id);
    const list = nextReports[det.id] ? [...nextReports[det.id]] : [];
    list.push({
      nightNumber: state.dayNumber,
      targetId: tPlayer.id,
      targetName: tPlayer.displayName,
      verdict: isSuspicious ? 'suspicious' : 'clean',
    });
    nextReports[det.id] = list;
  }

  // Başarılı koruma yapan doktorlar & eliminasyon yapan vampirler
  const successfulDoctorIds = new Set<string>();
  if (savedByDoctor && vampTargetId) {
    for (const doc of state.players.filter((p) => p.alive && p.role === 'doctor')) {
      if (state.doctorTargets[doc.id] === vampTargetId) {
        successfulDoctorIds.add(doc.id);
      }
    }
  }

  const survivedElapsedSec = state.startedAtMs
    ? Math.max(1, Math.round((nowMs - state.startedAtMs) / 1000))
    : state.dayNumber * 60;

  const updatedPlayers = state.players.map((p, idx) => {
    const seatPos = getCampfireSeatPosition(idx, state.players.length);
    const isVictim = p.id === actualVictimId;
    const nextStats = { ...p.stats };

    if (p.alive && !isVictim) {
      nextStats.survivedRounds = state.dayNumber;
      nextStats.survivedSeconds = survivedElapsedSec;
    } else if (isVictim) {
      nextStats.survivedSeconds = survivedElapsedSec;
    }

    if (successfulDoctorIds.has(p.id)) {
      nextStats.successfulSaves += 1;
    }
    if (successfulDetectiveIds.has(p.id)) {
      nextStats.successfulInvestigations += 1;
    }
    if (actualVictimId && p.role === 'vampire' && p.alive && state.vampireVotes[p.id] === actualVictimId) {
      nextStats.vampireEliminations += 1;
    }

    return {
      ...p,
      alive: isVictim ? false : p.alive,
      isGhost: isVictim ? true : p.isGhost,
      stats: nextStats,
      // Sabah herkes köy meydanına (toplantı alanına) toplanır
      x: seatPos.x,
      z: seatPos.z,
      yaw: seatPos.yaw,
    };
  });

  const victimObj = actualVictimId
    ? updatedPlayers.find((p) => p.id === actualVictimId) ?? null
    : null;

  const dawn: DawnEventSummary = {
    nightNumber: state.dayNumber,
    victimId: victimObj?.id ?? null,
    victimName: victimObj?.displayName ?? null,
    victimRole: victimObj && state.settings.revealRoleOnDeath ? victimObj.role ?? null : null,
    savedByDoctor,
    vampireNoConsensus: !actualVictimId && !savedByDoctor && noConsensus,
    headline: victimObj
      ? 'Gece bir olay yaşandı...'
      : savedByDoctor
        ? 'Doktor bir hayat kurtardı!'
        : 'Gece sakin geçti...',
    subline: victimObj
      ? `${victimObj.displayName} sabah meydana gelemedi ve hayalet moduna geçti.`
      : savedByDoctor
        ? 'Vampirler saldırdı ancak Doktor hedefi tam zamanında korudu!'
        : 'Vampirler ortak bir hedefte uzlaşamadı, köyde kimse ölmedi.',
  };

  const win = evaluateVampireWinCondition(updatedPlayers);
  if (win) {
    return {
      ...state,
      phase: 'finished',
      phaseEndsAtMs: nowMs,
      players: updatedPlayers,
      doctorLastSelfProtectNight: nextDoctorSelfNight,
      detectiveReportsByUser: nextReports,
      lastDawn: dawn,
      winnerSide: win.winner,
      winReason: win.reason,
    };
  }

  return {
    ...state,
    phase: 'dawn',
    phaseEndsAtMs: nowMs + 6_000,
    players: updatedPlayers,
    doctorLastSelfProtectNight: nextDoctorSelfNight,
    detectiveReportsByUser: nextReports,
    lastDawn: dawn,
  };
}

/**
 * Sabah -> Tartışma Evresi (Tüm yaşayanlar toplantı çemberinde)
 */
export function enterDiscussionPhase(state: VampireMatchState, nowMs = Date.now()): VampireMatchState {
  const players = state.players.map((p, idx) => {
    if (!p.alive) return p;
    const pos = getCampfireSeatPosition(idx, state.players.length);
    return { ...p, x: pos.x, z: pos.z, yaw: pos.yaw };
  });
  return {
    ...state,
    phase: 'discussion',
    phaseEndsAtMs: nowMs + state.settings.discussionSeconds * 1000,
    players,
  };
}

/**
 * Tartışma -> Oylama Evresi
 */
export function enterVotingPhase(
  state: VampireMatchState,
  runoffCandidates: string[] = [],
  nowMs = Date.now()
): VampireMatchState {
  return {
    ...state,
    phase: 'voting',
    phaseEndsAtMs: nowMs + state.settings.votingSeconds * 1000,
    dayVotes: {},
    runoffCandidates,
  };
}

/**
 * Gündüz Oyu Gönder ('skip' veya yaşayan bir oyuncu ID'si)
 */
export function submitDayVote(
  state: VampireMatchState,
  voterId: string,
  targetId: string
): { accepted: boolean; reason?: string; nextState: VampireMatchState } {
  if (state.phase !== 'voting') {
    return { accepted: false, reason: 'Oylama aşaması aktif değil.', nextState: state };
  }
  const voter = state.players.find((p) => p.id === voterId);
  if (!voter || !voter.alive) {
    return { accepted: false, reason: 'Yalnızca yaşayan oyuncular oy verebilir.', nextState: state };
  }
  if (targetId !== 'skip') {
    const target = state.players.find((p) => p.id === targetId);
    if (!target || !target.alive) {
      return { accepted: false, reason: 'Yalnızca yaşayan bir oyuncuya oy verebilirsin.', nextState: state };
    }
    if (state.runoffCandidates.length > 0 && !state.runoffCandidates.includes(targetId)) {
      return { accepted: false, reason: 'İkinci turda yalnızca eşit oy alan adaylara oy verilebilir.', nextState: state };
    }
  }
  return {
    accepted: true,
    nextState: {
      ...state,
      dayVotes: { ...state.dayVotes, [voterId]: targetId },
    },
  };
}

/**
 * Oylama -> Eleme Portalı Çözümlemesi (Eşitlik, Oylamayı Geç, 2. Tur, AFK takibi, Kazanan Kontrolü)
 */
export function resolveVotingToElimination(
  state: VampireMatchState,
  nowMs = Date.now()
): VampireMatchState {
  const living = state.players.filter((p) => p.alive);
  const voteCounts = new Map<string, number>();
  let skipCount = 0;

  for (const p of living) {
    const v = state.dayVotes[p.id];
    if (!v) continue;
    if (v === 'skip') {
      skipCount += 1;
    } else if (living.some((t) => t.id === v)) {
      voteCounts.set(v, (voteCounts.get(v) ?? 0) + 1);
    }
  }

  let topVotes = 0;
  let topCandidates: string[] = [];
  for (const [tid, cnt] of voteCounts.entries()) {
    if (cnt > topVotes) {
      topVotes = cnt;
      topCandidates = [tid];
    } else if (cnt === topVotes) {
      topCandidates.push(tid);
    }
  }

  const wasSkipped = topVotes === 0 || skipCount >= topVotes;
  const wasTie = !wasSkipped && topCandidates.length > 1;

  // Eşitlik durumunda oda kuralı 'runoff' ise ve henüz 2. turda değilsek -> İkinci tur oylama!
  if (wasTie && state.settings.tieRule === 'runoff' && state.runoffCandidates.length === 0) {
    return {
      ...state,
      phase: 'voting',
      phaseEndsAtMs: nowMs + Math.max(15, Math.round(state.settings.votingSeconds * 0.7)) * 1000,
      dayVotes: {},
      runoffCandidates: topCandidates,
      lastElimination: {
        dayNumber: state.dayNumber,
        eliminatedId: null,
        eliminatedName: null,
        eliminatedRole: null,
        voteCount: topVotes,
        wasTie: true,
        wasSkipped: false,
        enteredRunoff: true,
        runoffCandidates: topCandidates,
        headline: 'Oylar eşit çıktı! İkinci tur oylama başlıyor.',
      },
    };
  }

  const eliminatedId = !wasSkipped && !wasTie ? topCandidates[0] : null;
  const eliminatedPlayer = eliminatedId
    ? state.players.find((p) => p.id === eliminatedId) ?? null
    : null;
  const survivedSec = state.startedAtMs
    ? Math.max(1, Math.round((nowMs - state.startedAtMs) / 1000))
    : state.dayNumber * 90;

  const updatedPlayers = state.players.map((p) => {
    const isOut = p.id === eliminatedId;
    const voted = state.dayVotes[p.id];
    const nextStats = { ...p.stats };
    let nextMissed = p.missedTurns;

    if (p.alive) {
      if (!voted) {
        nextMissed += 1;
      } else {
        nextMissed = 0;
        if (voted !== 'skip') {
          const tObj = state.players.find((x) => x.id === voted);
          if (tObj?.role === 'vampire') nextStats.correctVotes += 1;
          else nextStats.wrongVotes += 1;
        }
      }
      nextStats.survivedSeconds = survivedSec;
    }

    return {
      ...p,
      alive: isOut ? false : p.alive,
      isGhost: isOut ? true : p.isGhost,
      missedTurns: nextMissed,
      isAfk: p.alive && !p.isBot && nextMissed >= 2,
      stats: nextStats,
    };
  });

  const elimSummary: EliminationSummary = {
    dayNumber: state.dayNumber,
    eliminatedId: eliminatedPlayer?.id ?? null,
    eliminatedName: eliminatedPlayer?.displayName ?? null,
    eliminatedRole:
      eliminatedPlayer && state.settings.revealRoleOnDeath ? eliminatedPlayer.role ?? null : null,
    voteCount: eliminatedPlayer ? topVotes : 0,
    wasTie,
    wasSkipped,
    enteredRunoff: false,
    runoffCandidates: [],
    headline: eliminatedPlayer
      ? `${eliminatedPlayer.displayName} köy meydanından ışık portalıyla uğurlandı!`
      : wasTie
        ? 'Oylar eşit çıktı, bugün kimse elenmedi.'
        : 'Köy oylamayı geçmeye karar verdi, kimse elenmedi.',
  };

  const win = evaluateVampireWinCondition(updatedPlayers);
  if (win) {
    return {
      ...state,
      phase: 'finished',
      phaseEndsAtMs: nowMs,
      players: updatedPlayers,
      runoffCandidates: [],
      lastElimination: elimSummary,
      winnerSide: win.winner,
      winReason: win.reason,
    };
  }

  return {
    ...state,
    phase: 'elimination',
    phaseEndsAtMs: nowMs + 6_500,
    players: updatedPlayers,
    runoffCandidates: [],
    lastElimination: elimSummary,
  };
}

/**
 * Eleme -> Bir Sonraki Geceye Geçiş
 */
export function advanceFromEliminationToNextNight(
  state: VampireMatchState,
  nowMs = Date.now()
): VampireMatchState {
  return {
    ...state,
    phase: 'night',
    dayNumber: state.dayNumber + 1,
    phaseEndsAtMs: nowMs + state.settings.nightSeconds * 1000,
    vampireVotes: {},
    doctorTargets: {},
    detectiveTargets: {},
    dayVotes: {},
    runoffCandidates: [],
  };
}

/**
 * Bir oyuncunun görebileceği mesajları filtreler:
 *  - Yaşayan köylü tarafı: yalnızca 'all'
 *  - Yaşayan vampir: 'all' + 'vampire'
 *  - Hayalet: 'all' + 'ghost' (yaşayanlar hayalet sohbetini ASLA göremez!)
 */
export function canUserSeeChatChannel(
  player: Pick<VampirePlayerEntity, 'alive' | 'isGhost' | 'role'> | undefined,
  channel: VampireChatChannel
): boolean {
  if (channel === 'all') return true;
  if (!player) return false;
  if (channel === 'ghost') return player.isGhost || !player.alive;
  if (channel === 'vampire') return player.role === 'vampire';
  return false;
}

/**
 * Bot Yapay Zekası — Gece eylemlerini gerçekçi biçimde doldurur (vampirler ortak hedefe yönelir!)
 */
export function runBotsNightActions(state: VampireMatchState): VampireMatchState {
  let next = state;
  const living = next.players.filter((p) => p.alive);
  const nonVampTargets = living.filter((p) => p.role !== 'vampire');

  // Vampirler koordine hedef seçer (insan vampir zaten oy verdiyse diğer bot vampirler ona katılır!)
  const existingVampVote = Object.values(next.vampireVotes)[0] || null;
  const sharedVampTarget =
    existingVampVote ||
    (nonVampTargets.length > 0
      ? nonVampTargets[Math.floor(Math.random() * nonVampTargets.length)].id
      : null);

  for (const bot of living.filter((p) => p.isBot)) {
    if (bot.role === 'vampire' && sharedVampTarget && !next.vampireVotes[bot.id]) {
      next = submitNightAction(next, bot.id, sharedVampTarget).nextState;
    } else if (bot.role === 'doctor' && !next.doctorTargets[bot.id]) {
      const target = living[Math.floor(Math.random() * living.length)];
      if (target) {
        const res = submitNightAction(next, bot.id, target.id);
        if (res.accepted) next = res.nextState;
      }
    } else if (bot.role === 'detective' && !next.detectiveTargets[bot.id]) {
      const pool = living.filter((p) => p.id !== bot.id);
      const target = pool[Math.floor(Math.random() * pool.length)];
      if (target) next = submitNightAction(next, bot.id, target.id).nextState;
    }
  }
  return next;
}

/**
 * Bot Yapay Zekası — Gündüz oylamasını ve sosyal tartışma mesajlarını üretir
 */
export function runBotsDayVotes(state: VampireMatchState): VampireMatchState {
  let next = state;
  const living = next.players.filter((p) => p.alive);
  const poolBase =
    next.runoffCandidates.length > 0
      ? living.filter((p) => next.runoffCandidates.includes(p.id))
      : living;

  for (const bot of living.filter((p) => p.isBot)) {
    if (next.dayVotes[bot.id]) continue;

    // Dedektif şüpheli bulduysa kesin ona oy verir!
    const reports = next.detectiveReportsByUser[bot.id] ?? [];
    const knownSuspect = reports.find(
      (r) => r.verdict === 'suspicious' && poolBase.some((p) => p.id === r.targetId)
    );
    if (knownSuspect) {
      next = submitDayVote(next, bot.id, knownSuspect.targetId).nextState;
      continue;
    }

    // %18 ihtimalle "Oylamayı Geç"
    if (next.runoffCandidates.length === 0 && Math.random() < 0.18) {
      next = submitDayVote(next, bot.id, 'skip').nextState;
      continue;
    }

    // Vampir botlar köylü tarafını oylar
    const candidates =
      bot.role === 'vampire'
        ? poolBase.filter((p) => p.role !== 'vampire')
        : poolBase.filter((p) => p.id !== bot.id);

    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    next = submitDayVote(next, bot.id, chosen ? chosen.id : 'skip').nextState;
  }

  return next;
}

export function generateBotDiscussionLine(
  state: VampireMatchState,
  bot: VampirePlayerEntity
): string {
  const livingOthers = state.players.filter((p) => p.alive && p.id !== bot.id);
  const randomOther = livingOthers[Math.floor(Math.random() * livingOthers.length)];

  // Dedektif şüpheli bulduysa ipucu paylaşır!
  if (bot.role === 'detective') {
    const reports = state.detectiveReportsByUser[bot.id] ?? [];
    const sus = reports.find(
      (r) => r.verdict === 'suspicious' && state.players.some((p) => p.id === r.targetId && p.alive)
    );
    if (sus) {
      return `Gece araştırma yaptım: ${sus.targetName} bana çok şüpheli görünüyor!`;
    }
  }

  const lines = [
    randomOther
      ? `Bence ${randomOther.seatNumber} numara (${randomOther.displayName}) gece biraz sessizdi.`
      : 'Herkes sakin olsun, ipuçlarına bakalım.',
    'Ben köylü tarafındayım, rastgele oy vermeyelim.',
    state.lastDawn?.savedByDoctor
      ? 'Doktor harika iş çıkardı! Bu tur daha dikkatli olmalıyız.'
      : 'Dün gece olanlar düşündürücü, konuşmayanlara dikkat edelim.',
    randomOther
      ? `${randomOther.displayName} ne düşünüyorsun? Kimi şüpheli görüyorsun?`
      : 'Oylamada birlik olmalıyız.',
    'Vampirler mutlaka aramızda birbirini koruyor, oylara bakalım.',
  ];
  return lines[Math.floor(Math.random() * lines.length)];
}
