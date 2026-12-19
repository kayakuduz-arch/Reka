import {
  cloneBalls,
  findSafeCueBallSpot,
  respotBallOnFootSpot,
  BALL_RADIUS,
} from './physicsEngine';
import type {
  BilliardsBallGroup,
  BilliardsBallState,
  BilliardsRulesEvaluation,
  BilliardsRulesState,
  BilliardsShotSimulationSummary,
  BilliardsWinReason,
} from './types';

export function getBallGroup(ballId: number): BilliardsBallGroup | 'cue' | 'eight' {
  if (ballId === 0) return 'cue';
  if (ballId === 8) return 'eight';
  return ballId >= 1 && ballId <= 7 ? 'solids' : 'stripes';
}

export function getOppositeGroup(group: BilliardsBallGroup): BilliardsBallGroup {
  return group === 'solids' ? 'stripes' : 'solids';
}

export function countRemainingGroupBalls(
  balls: readonly BilliardsBallState[],
  group: BilliardsBallGroup
): number {
  return balls.filter((b) => !b.pocketed && getBallGroup(b.id) === group).length;
}

export function countPocketedGroupBalls(
  balls: readonly BilliardsBallState[],
  group: BilliardsBallGroup
): number {
  return 7 - countRemainingGroupBalls(balls, group);
}

export function isPlayerOnEightBall(
  balls: readonly BilliardsBallState[],
  state: Pick<BilliardsRulesState, 'tableOpen' | 'player1Id' | 'player1Group' | 'player2Group'>,
  userId: string
): boolean {
  if (state.tableOpen) return false;
  const myGroup = userId === state.player1Id ? state.player1Group : state.player2Group;
  if (!myGroup) return false;
  return countRemainingGroupBalls(balls, myGroup) === 0;
}

export function formatGroupLabel(group: BilliardsBallGroup | null): string {
  if (group === 'solids') return 'Düz (1–7)';
  if (group === 'stripes') return 'Çizgili (9–15)';
  return 'Açık Masa';
}

export function formatWinReasonLabel(reason: BilliardsWinReason | null): string {
  switch (reason) {
    case 'eight_ball_pocketed':
      return '8-Top hedef cebe sokuldu';
    case 'opponent_early_eight_ball':
      return 'Rakip 8-Topu erken soktu';
    case 'opponent_eight_ball_foul':
      return 'Rakip 8-Topta faul yaptı';
    case 'opponent_wrong_pocket_eight':
      return 'Rakip 8-Topu yanlış cebe soktu';
    case 'opponent_surrendered':
      return 'Rakip teslim oldu';
    case 'opponent_disconnected':
      return 'Rakibin bağlantısı koptu';
    case 'practice_cleared':
      return 'Tüm toplar temizlendi';
    default:
      return 'Maç tamamlandı';
  }
}

/**
 * 8-Top Bilardo Kuralları Değerlendiricisi.
 *
 * Her atış sonrasında tüm toplar durduğunda çağrılır:
 * - Break kuralları
 * - Açık masa / Düz-Çizgili grup ataması
 * - İlk temas faulü, bant/cep faulü, beyaz top faulü (scratch)
 * - 8-top erken sokma, faullü sokma veya yanlış cebe sokma -> anında mağlubiyet
 * - Ball in hand ve sıra geçişi
 * - Serbest antrenman modunda faul/sıra kısıtlaması olmadan kesintisiz oyun
 */
export function evaluateShotOutcome(
  prevState: BilliardsRulesState,
  ballsBeforeShot: readonly BilliardsBallState[],
  sim: BilliardsShotSimulationSummary,
  shooterId: string,
  calledPocket: number | null
): BilliardsRulesEvaluation {
  const updatedBalls = cloneBalls(sim.finalBalls);
  const cueBall = updatedBalls.find((b) => b.id === 0);
  const eightBall = updatedBalls.find((b) => b.id === 8);

  const pocketedIds = sim.pocketedOrder.map((p) => p.ballId);
  const cueScratched = pocketedIds.includes(0) || Boolean(cueBall?.pocketed);
  const eightPocketEvent = sim.pocketedOrder.find((p) => p.ballId === 8) || null;
  const eightPocketed = Boolean(eightPocketEvent);
  const objectPocketed = sim.pocketedOrder.filter((p) => p.ballId !== 0 && p.ballId !== 8);

  const isP1 = shooterId === prevState.player1Id;
  const opponentId = isP1 ? prevState.player2Id : prevState.player1Id;

  // 1) SERBEST ANTRENMAN MODU: faul/sıra/mağlubiyet zorunluluğu yok; beyaz top girerse serbest yerleştirme açılır
  if (prevState.mode === 'practice') {
    if (cueBall && cueBall.pocketed) {
      const spot = findSafeCueBallSpot(updatedBalls, false);
      cueBall.pocketed = false;
      cueBall.pocketId = null;
      cueBall.x = spot.x;
      cueBall.z = spot.z;
      cueBall.y = BALL_RADIUS;
      cueBall.vx = 0;
      cueBall.vz = 0;
      cueBall.wx = 0;
      cueBall.wy = 0;
      cueBall.wz = 0;
      cueBall.qx = 0;
      cueBall.qy = 0;
      cueBall.qz = 0;
      cueBall.qw = 1;
    }

    const remainingObjects = updatedBalls.filter((b) => b.id !== 0 && !b.pocketed).length;
    const totalPocketed = updatedBalls.filter((b) => b.id !== 0 && b.pocketed).length;
    const practiceBallInHand = cueScratched && remainingObjects > 0;

    const nextState: BilliardsRulesState = {
      ...prevState,
      turnNumber: prevState.turnNumber + 1,
      turnPhase: practiceBallInHand ? 'ball_in_hand' : 'aiming',
      isBreakShot: false,
      player1Score: totalPocketed,
      winnerId: remainingObjects === 0 ? prevState.player1Id : null,
      winReason: remainingObjects === 0 ? 'practice_cleared' : null,
    };

    return {
      nextState,
      updatedBalls,
      isFoul: false,
      foulReason: null,
      ballInHand: practiceBallInHand,
      assignedGroup: null,
      summaryText:
        remainingObjects === 0
          ? 'Harika! Antrenman masası tamamen temizlendi.'
          : practiceBallInHand
            ? 'Beyaz top deliğe girdi · Beyaz topu sürükleyip yerleştir'
            : objectPocketed.length > 0
              ? `${objectPocketed.length} top cebe girdi!`
              : 'Atış tamamlandı',
      matchFinished: remainingObjects === 0,
    };
  }

  // 2) 1v1 RESMİ 8-TOP KURALLARI
  const shooterGroupBefore = isP1 ? prevState.player1Group : prevState.player2Group;
  const shooterRemainingBefore = shooterGroupBefore
    ? countRemainingGroupBalls(ballsBeforeShot, shooterGroupBefore)
    : 7;
  const shooterWasOnEight = !prevState.tableOpen && Boolean(shooterGroupBefore) && shooterRemainingBefore === 0;

  let isFoul = false;
  let foulReason: string | null = null;

  // Beyaz top cebe girdiyse kesin faul
  if (cueScratched) {
    isFoul = true;
    foulReason = 'Beyaz top cebe girdi (Faul)';
  }

  // İlk temas kontrolü
  if (!isFoul && sim.firstContactBallId === null) {
    isFoul = true;
    foulReason = 'Beyaz top hiçbir topa temas etmedi';
  } else if (!isFoul && !prevState.isBreakShot && sim.firstContactBallId !== null) {
    const hitGroup = getBallGroup(sim.firstContactBallId);
    if (!prevState.tableOpen && shooterGroupBefore) {
      if (shooterWasOnEight) {
        if (hitGroup !== 'eight') {
          isFoul = true;
          foulReason = 'Önce siyah 8-topa vurulmalıydı';
        }
      } else if (hitGroup !== shooterGroupBefore) {
        isFoul = true;
        foulReason =
          hitGroup === 'eight'
            ? 'Kendi grubun bitmeden önce 8-topa ilk temas faul'
            : 'Önce rakibin topuna temas edildi (Yanlış top faulü)';
      }
    } else if (prevState.tableOpen && hitGroup === 'eight') {
      isFoul = true;
      foulReason = 'Açık masada ilk temas 8-top olamaz';
    }
  }

  // Break kuralı veya temas sonrası cep/bant kuralı
  if (!isFoul) {
    if (prevState.isBreakShot) {
      const objectRails = sim.cushionHitBallIds.filter((id) => id !== 0).length;
      if (objectPocketed.length === 0 && !eightPocketed && objectRails < 4 && sim.firstContactBallId !== null) {
        // Yumuşak break uyarısı yerine 2+ top banda değmediyse break faulü
        if (objectRails < 2) {
          isFoul = true;
          foulReason = 'Break vuruşunda en az 2 top banda değmeli veya bir top girmeli';
        }
      }
    } else if (sim.pocketedOrder.length === 0 && !sim.railHitAfterContact) {
      isFoul = true;
      foulReason = 'Temas sonrası hiçbir top cebe girmedi veya banda değmedi';
    }
  }

  // 8-TOP ÖZEL KURALLARI
  if (eightPocketed) {
    // Break'te 8-top girerse: beyaz top da girdiyse kayıp; temiz break'te 8-top foot spot'a geri konur
    if (prevState.isBreakShot) {
      if (cueScratched) {
        return buildFinishedEval(
          prevState,
          updatedBalls,
          opponentId,
          'opponent_eight_ball_foul',
          true,
          'Break atışında beyaz top ile birlikte 8-top cebe girdi! Maç kaybedildi.',
          isP1
        );
      }
      if (eightBall) {
        respotBallOnFootSpot(eightBall, updatedBalls);
      }
    } else if (!shooterWasOnEight) {
      // Kendi toplarını bitirmeden 8-topu erken soktu -> anında mağlubiyet!
      return buildFinishedEval(
        prevState,
        updatedBalls,
        opponentId,
        'opponent_early_eight_ball',
        true,
        'Kendi grubun bitmeden siyah 8-top cebe girdi! Rakip kazandı.',
        isP1
      );
    } else if (isFoul || cueScratched) {
      // 8-topa vururken faul / scratch -> anında mağlubiyet!
      return buildFinishedEval(
        prevState,
        updatedBalls,
        opponentId,
        'opponent_eight_ball_foul',
        true,
        'Siyah 8-top faulle cebe girdi! Rakip kazandı.',
        isP1
      );
    } else if (
      calledPocket !== null &&
      eightPocketEvent &&
      eightPocketEvent.pocketId !== calledPocket
    ) {
      // Hedeflenen cep dışında yanlış cebe soktu -> mağlubiyet!
      return buildFinishedEval(
        prevState,
        updatedBalls,
        opponentId,
        'opponent_wrong_pocket_eight',
        true,
        'Siyah 8-top hedeflenen cepten farklı bir cebe girdi! Rakip kazandı.',
        isP1
      );
    } else {
      // Temiz 8-top galibiyeti!
      return buildFinishedEval(
        prevState,
        updatedBalls,
        shooterId,
        'eight_ball_pocketed',
        false,
        'Siyah 8-top başarıyla cebe girdi! Maçı kazandın!',
        isP1
      );
    }
  }

  // Grup ataması (açık masada break sonrası ilk legal cebe giren nesne topu)
  let nextTableOpen = prevState.tableOpen;
  let nextP1Group = prevState.player1Group;
  let nextP2Group = prevState.player2Group;
  let assignedGroup: BilliardsBallGroup | null = null;

  if (!isFoul && prevState.tableOpen && !prevState.isBreakShot && objectPocketed.length > 0) {
    const firstObjGroup = getBallGroup(objectPocketed[0].ballId);
    if (firstObjGroup === 'solids' || firstObjGroup === 'stripes') {
      assignedGroup = firstObjGroup;
      nextTableOpen = false;
      if (isP1) {
        nextP1Group = firstObjGroup;
        nextP2Group = getOppositeGroup(firstObjGroup);
      } else {
        nextP2Group = firstObjGroup;
        nextP1Group = getOppositeGroup(firstObjGroup);
      }
    }
  }

  // Beyaz top cebe girdiyse masaya güvenli bir noktaya çıkar (rakip ball-in-hand ile dilediği yere taşır)
  if (cueBall && cueBall.pocketed) {
    const safeSpot = findSafeCueBallSpot(updatedBalls, false);
    cueBall.pocketed = false;
    cueBall.pocketId = null;
    cueBall.x = safeSpot.x;
    cueBall.z = safeSpot.z;
    cueBall.y = BALL_RADIUS;
    cueBall.vx = 0;
    cueBall.vz = 0;
    cueBall.wx = 0;
    cueBall.wy = 0;
    cueBall.wz = 0;
    cueBall.qx = 0;
    cueBall.qy = 0;
    cueBall.qz = 0;
    cueBall.qw = 1;
  }

  // Sıra devamı mı, rakibe mi geçiyor?
  const activeGroupNow = isP1 ? nextP1Group : nextP2Group;
  let pocketedOwnBall = false;
  if (!isFoul) {
    if (prevState.isBreakShot || nextTableOpen) {
      pocketedOwnBall = objectPocketed.length > 0;
    } else if (activeGroupNow) {
      pocketedOwnBall = objectPocketed.some((p) => getBallGroup(p.ballId) === activeGroupNow);
    }
  }

  const keepTurn = !isFoul && pocketedOwnBall;
  const nextTurnUserId = keepTurn ? shooterId : opponentId;
  const ballInHand = isFoul;

  // Skorları güncel cebe giren grup topu sayısından hesapla
  const p1Score = nextP1Group ? countPocketedGroupBalls(updatedBalls, nextP1Group) : 0;
  const p2Score = nextP2Group ? countPocketedGroupBalls(updatedBalls, nextP2Group) : 0;

  const nextState: BilliardsRulesState = {
    ...prevState,
    currentTurnUserId: nextTurnUserId,
    turnNumber: prevState.turnNumber + 1,
    turnPhase: ballInHand ? 'ball_in_hand' : 'aiming',
    tableOpen: nextTableOpen,
    player1Group: nextP1Group,
    player2Group: nextP2Group,
    isBreakShot: false,
    calledPocket: null,
    player1Score: p1Score,
    player2Score: p2Score,
    player1Fouls: prevState.player1Fouls + (isFoul && isP1 ? 1 : 0),
    player2Fouls: prevState.player2Fouls + (isFoul && !isP1 ? 1 : 0),
    winnerId: null,
    winReason: null,
  };

  let summaryText = 'Sıra rakibe geçti.';
  if (isFoul) {
    summaryText = `${foulReason || 'Faul'} · Rakibe elde top (Ball in Hand) verildi.`;
  } else if (assignedGroup) {
    summaryText = `Grup belirlendi: ${formatGroupLabel(assignedGroup)} · Sıra sende devam ediyor!`;
  } else if (keepTurn) {
    summaryText = 'İsabetli vuruş! Sıra aynı oyuncuda devam ediyor.';
  } else if (prevState.isBreakShot) {
    summaryText = 'Break tamamlandı. Masa açık, sıra rakibe geçti.';
  }

  return {
    nextState,
    updatedBalls,
    isFoul,
    foulReason,
    ballInHand,
    assignedGroup,
    summaryText,
    matchFinished: false,
  };
}

function buildFinishedEval(
  prevState: BilliardsRulesState,
  updatedBalls: BilliardsBallState[],
  winnerId: string,
  winReason: BilliardsWinReason,
  isFoul: boolean,
  summaryText: string,
  shooterIsP1: boolean
): BilliardsRulesEvaluation {
  const p1Score = prevState.player1Group
    ? countPocketedGroupBalls(updatedBalls, prevState.player1Group) +
      (winnerId === prevState.player1Id && winReason === 'eight_ball_pocketed' ? 1 : 0)
    : prevState.player1Score;
  const p2Score = prevState.player2Group
    ? countPocketedGroupBalls(updatedBalls, prevState.player2Group) +
      (winnerId === prevState.player2Id && winReason === 'eight_ball_pocketed' ? 1 : 0)
    : prevState.player2Score;

  return {
    nextState: {
      ...prevState,
      turnNumber: prevState.turnNumber + 1,
      turnPhase: 'aiming',
      isBreakShot: false,
      calledPocket: null,
      player1Score: p1Score,
      player2Score: p2Score,
      player1Fouls: prevState.player1Fouls + (isFoul && shooterIsP1 ? 1 : 0),
      player2Fouls: prevState.player2Fouls + (isFoul && !shooterIsP1 ? 1 : 0),
      winnerId,
      winReason,
    },
    updatedBalls,
    isFoul,
    foulReason: isFoul ? summaryText : null,
    ballInHand: false,
    assignedGroup: null,
    summaryText,
    matchFinished: true,
  };
}
