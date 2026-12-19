/**
 * Reka 3D Bilardo — 7 Zorunlu Senaryo + Fizik/Falso/Çift Atış Doğrulama Test Paketi
 *
 * Gerçek `physicsEngine.ts` ve `rulesEngine.ts` modüllerini ve `064_reka_billiards_3d.sql`
 * sunucu durum makinesi kurallarını birebir çalıştırıp doğrular.
 */
import assert from 'node:assert/strict';
import {
  BALL_DIAMETER,
  BALL_RADIUS,
  cloneBalls,
  createBall,
  createInitialRack,
  HALF_L,
  HALF_W,
  isCueBallPlacementValid,
  POCKETS,
  resolveCueBallDragPosition,
  simulateFullShot,
} from '../src/games/billiards/physicsEngine';
import { evaluateShotOutcome } from '../src/games/billiards/rulesEngine';
import type {
  BilliardsBallState,
  BilliardsMatchHistoryItem,
  BilliardsMatchRecord,
  BilliardsPlayerStats,
  BilliardsRulesState,
  BilliardsShotInput,
  BilliardsShotRecord,
} from '../src/games/billiards/types';

/**
 * 064_reka_billiards_3d.sql RPC doğrulama kurallarının birebir bellek-içi doğrulayıcısı
 * (Sunucu tarafı sıra engeli, çift atış engeli, yeniden bağlanma, geçmiş & istatistik testi)
 */
class MockAuthoritativeMatchRoom {
  match: BilliardsMatchRecord;
  shots = new Map<string, BilliardsShotRecord>();
  history: BilliardsMatchHistoryItem[] = [];
  stats = new Map<string, BilliardsPlayerStats>();

  constructor(p1: string, p2: string) {
    if (p1 === p2) throw new Error('INVALID_OPPONENT');
    const now = new Date().toISOString();
    this.match = {
      id: 'match-test-001',
      conversation_id: 'conv-dm-001',
      player1_id: p1,
      player2_id: p2,
      status: 'pending',
      current_turn_user_id: p1,
      turn_number: 1,
      turn_phase: 'aiming',
      table_open: true,
      player1_group: null,
      player2_group: null,
      is_break_shot: true,
      called_pocket: null,
      balls_json: createInitialRack(),
      player1_score: 0,
      player2_score: 0,
      player1_fouls: 0,
      player2_fouls: 0,
      winner_id: null,
      win_reason: null,
      shot_deadline_at: null,
      player1_last_seen_at: now,
      player2_last_seen_at: null,
      rematch_requested_by: null,
      rematch_match_id: null,
      started_at: null,
      finished_at: null,
      created_at: now,
      updated_at: now,
    };
  }

  respondInvite(actorId: string, action: 'accept' | 'decline') {
    if (this.match.player2_id !== actorId) throw new Error('FORBIDDEN');
    if (this.match.status !== 'pending') throw new Error('INVITE_NOT_PENDING');
    if (action === 'decline') {
      this.match.status = 'declined';
      return this.match;
    }
    const now = new Date().toISOString();
    this.match.status = 'active';
    this.match.started_at = now;
    this.match.player2_last_seen_at = now;
    return this.match;
  }

  submitShot(actorId: string, input: BilliardsShotInput): BilliardsShotRecord {
    if (this.match.status !== 'active') throw new Error('MATCH_NOT_ACTIVE');
    if (this.match.current_turn_user_id !== actorId) throw new Error('NOT_YOUR_TURN');
    if (!['aiming', 'ball_in_hand'].includes(this.match.turn_phase)) {
      throw new Error('BALLS_IN_MOTION');
    }
    if (input.power < 0.05 || input.power > 1.0) throw new Error('INVALID_POWER');
    if (Math.abs(input.spinX) > 1 || Math.abs(input.spinY) > 1) throw new Error('INVALID_SPIN');
    for (const s of this.shots.values()) {
      if (s.client_shot_id === input.clientShotId) throw new Error('DUPLICATE_SHOT');
    }

    const shot: BilliardsShotRecord = {
      id: `shot-${this.match.turn_number}`,
      match_id: this.match.id,
      turn_number: this.match.turn_number,
      shooter_id: actorId,
      client_shot_id: input.clientShotId,
      client_id: input.clientId,
      angle: input.angle,
      power: input.power,
      spin_x: input.spinX,
      spin_y: input.spinY,
      called_pocket: input.calledPocket,
      cue_ball_placed_x: input.cueBallX ?? null,
      cue_ball_placed_z: input.cueBallZ ?? null,
      client_fired_at: input.firedAt,
      server_received_at: new Date().toISOString(),
      status: 'fired',
      result_balls_json: null,
      pocketed_balls: null,
      first_contact_ball_id: null,
      is_foul: false,
      foul_reason: null,
      next_turn_user_id: null,
    };
    this.shots.set(shot.id, shot);
    this.match.turn_phase = 'shooting';
    return shot;
  }

  executeAndResolve(actorId: string, input: BilliardsShotInput) {
    const shot = this.submitShot(actorId, input);
    const ballsBefore = cloneBalls(this.match.balls_json);
    const sim = simulateFullShot(ballsBefore, input);

    const rulesState: BilliardsRulesState = {
      mode: 'online',
      player1Id: this.match.player1_id,
      player2Id: this.match.player2_id,
      currentTurnUserId: this.match.current_turn_user_id,
      turnNumber: this.match.turn_number,
      turnPhase: this.match.turn_phase,
      tableOpen: this.match.table_open,
      player1Group: this.match.player1_group,
      player2Group: this.match.player2_group,
      isBreakShot: this.match.is_break_shot,
      calledPocket: input.calledPocket,
      player1Score: this.match.player1_score,
      player2Score: this.match.player2_score,
      player1Fouls: this.match.player1_fouls,
      player2Fouls: this.match.player2_fouls,
      winnerId: this.match.winner_id,
      winReason: this.match.win_reason,
    };

    const evalRes = evaluateShotOutcome(rulesState, ballsBefore, sim, actorId, input.calledPocket);

    shot.status = 'resolved';
    shot.result_balls_json = evalRes.updatedBalls;
    shot.pocketed_balls = sim.pocketedOrder.map((p) => p.ballId);
    shot.first_contact_ball_id = sim.firstContactBallId;
    shot.is_foul = evalRes.isFoul;
    shot.foul_reason = evalRes.foulReason;
    shot.next_turn_user_id = evalRes.nextState.currentTurnUserId;

    this.match.balls_json = evalRes.updatedBalls;
    this.match.current_turn_user_id = evalRes.nextState.currentTurnUserId;
    this.match.turn_number = evalRes.nextState.turnNumber;
    this.match.turn_phase = evalRes.ballInHand ? 'ball_in_hand' : 'aiming';
    this.match.table_open = evalRes.nextState.tableOpen;
    this.match.player1_group = evalRes.nextState.player1Group;
    this.match.player2_group = evalRes.nextState.player2Group;
    this.match.is_break_shot = false;
    this.match.player1_score = evalRes.nextState.player1Score;
    this.match.player2_score = evalRes.nextState.player2Score;
    this.match.player1_fouls = evalRes.nextState.player1Fouls;
    this.match.player2_fouls = evalRes.nextState.player2Fouls;

    if (evalRes.matchFinished && evalRes.nextState.winnerId) {
      const winnerId = evalRes.nextState.winnerId;
      const loserId = winnerId === this.match.player1_id ? this.match.player2_id : this.match.player1_id;
      this.match.status = 'finished';
      this.match.winner_id = winnerId;
      this.match.win_reason = evalRes.nextState.winReason;
      this.match.finished_at = new Date().toISOString();

      this.history.push({
        id: `hist-${this.history.length + 1}`,
        match_id: this.match.id,
        winner_id: winnerId,
        loser_id: loserId,
        player1_id: this.match.player1_id,
        player2_id: this.match.player2_id,
        player1_score: this.match.player1_score,
        player2_score: this.match.player2_score,
        player1_fouls: this.match.player1_fouls,
        player2_fouls: this.match.player2_fouls,
        duration_seconds: 95,
        win_reason: this.match.win_reason,
        played_at: this.match.finished_at,
      });

      const prevWin = this.stats.get(winnerId) || {
        user_id: winnerId,
        wins: 0,
        losses: 0,
        current_streak: 0,
        best_streak: 0,
        total_matches: 0,
        total_fouls: 0,
        updated_at: this.match.finished_at,
      };
      prevWin.wins += 1;
      prevWin.current_streak += 1;
      prevWin.best_streak = Math.max(prevWin.best_streak, prevWin.current_streak);
      prevWin.total_matches += 1;
      this.stats.set(winnerId, prevWin);

      const prevLose = this.stats.get(loserId) || {
        user_id: loserId,
        wins: 0,
        losses: 0,
        current_streak: 0,
        best_streak: 0,
        total_matches: 0,
        total_fouls: 0,
        updated_at: this.match.finished_at,
      };
      prevLose.losses += 1;
      prevLose.current_streak = 0;
      prevLose.total_matches += 1;
      this.stats.set(loserId, prevLose);
    }

    return { shot, sim, evalRes };
  }

  reconnectSnapshot(): BilliardsMatchRecord {
    return JSON.parse(JSON.stringify(this.match)) as BilliardsMatchRecord;
  }
}

function makeEmptyTableWith(customBalls: BilliardsBallState[]): BilliardsBallState[] {
  const byId = new Map(customBalls.map((b) => [b.id, b]));
  const full: BilliardsBallState[] = [];
  for (let id = 0; id <= 15; id += 1) {
    const existing = byId.get(id);
    if (existing) {
      full.push(existing);
    } else {
      const pocketedBall = createBall(id, 0, 0);
      pocketedBall.pocketed = true;
      pocketedBall.pocketId = 0;
      pocketedBall.y = -0.14;
      full.push(pocketedBall);
    }
  }
  return full;
}

const results: string[] = [];

// SENARYO 1: 1'e 1 davet oluşturma ve kabul etme
{
  const room = new MockAuthoritativeMatchRoom('user-miko', 'user-ferv');
  assert.equal(room.match.status, 'pending');
  assert.equal(room.match.balls_json.length, 16);

  // Davet eden kendi davetini kabul edemez
  assert.throws(() => room.respondInvite('user-miko', 'accept'), /FORBIDDEN/);
  // Davet edilen kabul edince aktif 1v1 maç başlar
  const active = room.respondInvite('user-ferv', 'accept');
  assert.equal(active.status, 'active');
  assert.equal(active.current_turn_user_id, 'user-miko');
  results.push('1. 1v1 davet oluşturma ve kabul etme: BAŞARILI');
}

// SENARYO 2: Sıra dışı vuruş engeli + çift atış koruması + toplar hareketliyken engel
{
  const room = new MockAuthoritativeMatchRoom('user-miko', 'user-ferv');
  room.respondInvite('user-ferv', 'accept');

  // user-ferv sırası değilken vuramaz
  assert.throws(
    () =>
      room.submitShot('user-ferv', {
        angle: 0,
        power: 0.7,
        spinX: 0,
        spinY: 0,
        calledPocket: null,
        clientShotId: 'shot-unauth',
        clientId: 'client-ferv',
        firedAt: new Date().toISOString(),
      }),
    /NOT_YOUR_TURN/
  );

  // user-miko atış gönderince turn_phase='shooting' olur; aynı anda 2. vuruş yapılamaz
  room.submitShot('user-miko', {
    angle: 0,
    power: 0.85,
    spinX: 0,
    spinY: 0,
    calledPocket: null,
    clientShotId: 'shot-unique-1',
    clientId: 'client-miko',
    firedAt: new Date().toISOString(),
  });
  assert.throws(
    () =>
      room.submitShot('user-miko', {
        angle: 0,
        power: 0.5,
        spinX: 0,
        spinY: 0,
        calledPocket: null,
        clientShotId: 'shot-unique-2',
        clientId: 'client-miko',
        firedAt: new Date().toISOString(),
      }),
    /BALLS_IN_MOTION/
  );

  // Aynı client_shot_id tekrar gönderilemez
  room.match.turn_phase = 'aiming';
  assert.throws(
    () =>
      room.submitShot('user-miko', {
        angle: 0,
        power: 0.5,
        spinX: 0,
        spinY: 0,
        calledPocket: null,
        clientShotId: 'shot-unique-1',
        clientId: 'client-miko',
        firedAt: new Date().toISOString(),
      }),
    /DUPLICATE_SHOT/
  );
  results.push('2. Sıra dışı vuruş, hareket halinde atış ve çift kayıt engeli: BAŞARILI');
}

// SENARYO 3: Beyaz top faulü (Scratch -> Faul + Rakibe Ball in Hand)
{
  const room = new MockAuthoritativeMatchRoom('user-miko', 'user-ferv');
  room.respondInvite('user-ferv', 'accept');
  room.match.is_break_shot = false;
  room.match.table_open = false;
  room.match.player1_group = 'solids';
  room.match.player2_group = 'stripes';

  // Beyaz topu doğrudan sağ üst cebe (POCKETS[1]) yönelt
  const p1 = POCKETS[1];
  const cue = createBall(0, p1.x - 0.25, p1.z + 0.25);
  const obj1 = createBall(1, -0.4, 0.2);
  const obj9 = createBall(9, -0.2, -0.2);
  const eight = createBall(8, 0.1, 0.0);
  room.match.balls_json = makeEmptyTableWith([cue, obj1, obj9, eight]);

  const angleToPocket = Math.atan2(p1.z - cue.z, p1.x - cue.x);
  const { evalRes } = room.executeAndResolve('user-miko', {
    angle: angleToPocket,
    power: 0.55,
    spinX: 0,
    spinY: 0,
    calledPocket: null,
    clientShotId: 'shot-scratch-1',
    clientId: 'client-miko',
    firedAt: new Date().toISOString(),
  });

  assert.equal(evalRes.isFoul, true);
  assert.equal(evalRes.ballInHand, true);
  assert.equal(room.match.current_turn_user_id, 'user-ferv');
  assert.equal(room.match.turn_phase, 'ball_in_hand');
  assert.equal(room.match.player1_fouls, 1);
  // Beyaz top masaya geri konmuş ve geçerli koordinatta olmalı
  const cueAfter = room.match.balls_json.find((b) => b.id === 0)!;
  assert.equal(cueAfter.pocketed, false);
  assert.equal(isCueBallPlacementValid(cueAfter.x, cueAfter.z, room.match.balls_json, false), true);
  results.push('3. Beyaz top faulü (Scratch + rakibe Ball-in-Hand): BAŞARILI');
}

// SENARYO 4: Siyah 8-topu erken sokma (Kendi topları bitmeden -> anında mağlubiyet)
{
  const room = new MockAuthoritativeMatchRoom('user-miko', 'user-ferv');
  room.respondInvite('user-ferv', 'accept');
  room.match.is_break_shot = false;
  room.match.table_open = false;
  room.match.player1_group = 'solids';
  room.match.player2_group = 'stripes';

  // user-miko'nun hâlâ 1 numaralı düz topu masada duruyor ama siyah 8-topu sağ üst cebe sokuyor
  const pk = POCKETS[1];
  const eight = createBall(8, pk.x - 0.14, pk.z + 0.14);
  const cue = createBall(0, eight.x - 0.18, eight.z + 0.18);
  const solidRemaining = createBall(1, -0.5, 0.25);
  const stripeRemaining = createBall(9, -0.5, -0.25);
  room.match.balls_json = makeEmptyTableWith([cue, eight, solidRemaining, stripeRemaining]);

  const angleToEight = Math.atan2(eight.z - cue.z, eight.x - cue.x);
  const { evalRes } = room.executeAndResolve('user-miko', {
    angle: angleToEight,
    power: 0.65,
    spinX: 0,
    spinY: 0,
    calledPocket: null,
    clientShotId: 'shot-early-8',
    clientId: 'client-miko',
    firedAt: new Date().toISOString(),
  });

  assert.equal(evalRes.matchFinished, true);
  assert.equal(room.match.status, 'finished');
  assert.equal(room.match.winner_id, 'user-ferv');
  assert.equal(room.match.win_reason, 'opponent_early_eight_ball');
  results.push('4. Siyah 8-topu erken sokma (anında mağlubiyet): BAŞARILI');
}

// SENARYO 5: Topların tamamen durmasıyla sıra geçişi + Top-top iç içe geçmeme + Falso (Spin) doğrulaması
{
  const room = new MockAuthoritativeMatchRoom('user-miko', 'user-ferv');
  room.respondInvite('user-ferv', 'accept');

  // Tam güç Break vuruşu (sıfır tünelleme + tüm toplar tamamen durur)
  const { sim } = room.executeAndResolve('user-miko', {
    angle: 0.01,
    power: 0.95,
    spinX: 0,
    spinY: 0.3,
    calledPocket: null,
    clientShotId: 'shot-break-full',
    clientId: 'client-miko',
    firedAt: new Date().toISOString(),
  });

  // Hiçbir canlı top birbirinin içinden geçmemiş veya masa dışına çıkmamış olmalı
  const activeBalls = sim.finalBalls.filter((b) => !b.pocketed);
  for (let i = 0; i < activeBalls.length; i += 1) {
    const a = activeBalls[i];
    assert.equal(a.vx, 0);
    assert.equal(a.vz, 0);
    assert.ok(Math.abs(a.x) <= HALF_L - BALL_RADIUS + 0.02);
    assert.ok(Math.abs(a.z) <= HALF_W - BALL_RADIUS + 0.02);
    for (let j = i + 1; j < activeBalls.length; j += 1) {
      const b = activeBalls[j];
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(d >= BALL_DIAMETER - 0.002, `Toplar iç içe geçti: ${a.id}-${b.id} dist=${d}`);
    }
  }

  // Sıradan bir top sokamayan legal vuruşta sıra diğer oyuncuya geçer
  const room2 = new MockAuthoritativeMatchRoom('user-miko', 'user-ferv');
  room2.respondInvite('user-ferv', 'accept');
  room2.match.is_break_shot = false;
  room2.match.table_open = false;
  room2.match.player1_group = 'solids';
  room2.match.player2_group = 'stripes';
  const cue = createBall(0, -0.4, 0);
  const solid = createBall(1, 0.2, 0.05);
  const stripe = createBall(9, -0.2, 0.35);
  const eight = createBall(8, -0.2, -0.35);
  room2.match.balls_json = makeEmptyTableWith([cue, solid, stripe, eight]);

  room2.executeAndResolve('user-miko', {
    angle: Math.atan2(solid.z - cue.z, solid.x - cue.x),
    power: 0.45,
    spinX: 0,
    spinY: 0,
    calledPocket: null,
    clientShotId: 'shot-turn-switch',
    clientId: 'client-miko',
    firedAt: new Date().toISOString(),
  });
  assert.equal(room2.match.current_turn_user_id, 'user-ferv');
  assert.equal(room2.match.turn_phase, 'aiming');

  // Falso (Üst/Alt & Sağ/Sol) fizik etkisi kontrolü:
  // Aynı bant vuruşunda sağ falso ve sol falso belirgin farklı Z konumuna seker
  const railTestTable = makeEmptyTableWith([createBall(0, 0, 0)]);
  const rightEng = simulateFullShot(railTestTable, {
    angle: 0, // sağ banda dik vuruş (+X)
    power: 0.6,
    spinX: 0.9,
    spinY: 0,
  });
  const leftEng = simulateFullShot(railTestTable, {
    angle: 0,
    power: 0.6,
    spinX: -0.9,
    spinY: 0,
  });
  const cueRight = rightEng.finalBalls.find((b) => b.id === 0)!;
  const cueLeft = leftEng.finalBalls.find((b) => b.id === 0)!;
  assert.ok(
    Math.abs(cueRight.z - cueLeft.z) > 0.15,
    `Sağ/sol falso bant sekmesinde yeterince ayrışmadı: rightZ=${cueRight.z}, leftZ=${cueLeft.z}`
  );

  // Üst falso (follow) vs Alt falso (draw): kafa kafaya çarpışma sonrası beyaz top konum farkı
  const followDrawTable = makeEmptyTableWith([createBall(0, -0.35, 0), createBall(1, 0.05, 0)]);
  const followSim = simulateFullShot(followDrawTable, { angle: 0, power: 0.5, spinX: 0, spinY: 0.95 });
  const drawSim = simulateFullShot(followDrawTable, { angle: 0, power: 0.5, spinX: 0, spinY: -0.95 });
  const followCueX = followSim.finalBalls.find((b) => b.id === 0)!.x;
  const drawCueX = drawSim.finalBalls.find((b) => b.id === 0)!.x;
  assert.ok(
    followCueX - drawCueX > 0.25,
    `Üst/alt falso ayrışmadı: followX=${followCueX}, drawX=${drawCueX}`
  );

  results.push('5. Topların durmasıyla sıra geçişi, çarpışma bütünlüğü ve falso fiziği: BAŞARILI');
}

// SENARYO 6: Bağlantı kesilip tekrar bağlanma (Güncel masa durumu & sıra eksiksiz senkron)
{
  const room = new MockAuthoritativeMatchRoom('user-miko', 'user-ferv');
  room.respondInvite('user-ferv', 'accept');
  room.match.is_break_shot = false;
  room.match.table_open = false;
  room.match.player1_group = 'solids';
  room.match.player2_group = 'stripes';

  const cue = createBall(0, -0.3, 0);
  const solid = createBall(1, 0.2, 0.02);
  const stripe = createBall(9, -0.4, 0.3);
  const eight = createBall(8, 0.0, -0.3);
  room.match.balls_json = makeEmptyTableWith([cue, solid, stripe, eight]);

  // user-ferv geçici kopukken user-miko atışını tamamlar
  room.executeAndResolve('user-miko', {
    angle: Math.atan2(solid.z - cue.z, solid.x - cue.x),
    power: 0.5,
    spinX: 0,
    spinY: 0,
    calledPocket: null,
    clientShotId: 'shot-while-offline',
    clientId: 'client-miko',
    firedAt: new Date().toISOString(),
  });

  // user-ferv tekrar bağlanır ve sunucu snapshot'ını alır
  const reconnected = room.reconnectSnapshot();
  assert.equal(reconnected.status, 'active');
  assert.equal(reconnected.turn_number, 2);
  assert.equal(reconnected.current_turn_user_id, 'user-ferv');
  assert.equal(reconnected.balls_json.length, 16);
  assert.deepEqual(reconnected.balls_json, room.match.balls_json);
  results.push('6. Bağlantı kesilip tekrar bağlanma (tam masa senkronu): BAŞARILI');
}

// SENARYO 7: Maç bitişi (8-top hedef cebe sokma) + geçmiş & profil istatistik kaydı
{
  const room = new MockAuthoritativeMatchRoom('user-miko', 'user-ferv');
  room.respondInvite('user-ferv', 'accept');
  room.match.is_break_shot = false;
  room.match.table_open = false;
  room.match.player1_group = 'solids';
  room.match.player2_group = 'stripes';

  // user-miko'nun tüm düz topları (1..7) zaten cepte -> sıra siyah 8-topta!
  // Hafif alt falso (stun-draw) ile beyaz top cebe düşmeden 8-topu hedef cebe sokar
  const targetPocket = POCKETS[1]; // Sağ Üst
  const eight = createBall(8, targetPocket.x - 0.14, targetPocket.z + 0.14);
  const cue = createBall(0, eight.x - 0.22, eight.z + 0.22);
  const oppStripe = createBall(10, -0.6, 0.3);
  room.match.balls_json = makeEmptyTableWith([cue, eight, oppStripe]);

  const angleToEight = Math.atan2(eight.z - cue.z, eight.x - cue.x);
  const { evalRes } = room.executeAndResolve('user-miko', {
    angle: angleToEight,
    power: 0.48,
    spinX: 0,
    spinY: -0.35,
    calledPocket: targetPocket.id,
    clientShotId: 'shot-win-eight-ball',
    clientId: 'client-miko',
    firedAt: new Date().toISOString(),
  });

  assert.equal(evalRes.matchFinished, true);
  assert.equal(room.match.status, 'finished');
  assert.equal(room.match.winner_id, 'user-miko');
  assert.equal(room.match.win_reason, 'eight_ball_pocketed');
  assert.equal(room.history.length, 1);
  assert.equal(room.history[0].winner_id, 'user-miko');
  assert.equal(room.history[0].loser_id, 'user-ferv');
  assert.equal(room.stats.get('user-miko')?.wins, 1);
  assert.equal(room.stats.get('user-miko')?.current_streak, 1);
  assert.equal(room.stats.get('user-ferv')?.losses, 1);
  results.push('7. Maç bitişi, hedef cep 8-top galibiyeti, geçmiş ve istatistik kaydı: BAŞARILI');
}

// SENARYO 8: Elde Top (Ball-in-Hand) cep ağzı koruması, engel etrafından kayma ve Antrenman scratch akışı
{
  const blocker = createBall(1, 0, 0);
  const table = makeEmptyTableWith([createBall(0, -0.5, 0), blocker]);

  // Tüm 6 cep ağzının hemen içi ve kenarı geçersiz sayılmalı; resolveCueBallDragPosition güvenli yere kaydırmalı
  for (const pk of POCKETS) {
    assert.equal(
      isCueBallPlacementValid(pk.x, pk.z, table, false),
      false,
      `Cep içi geçerli sayılmamalı: ${pk.label}`
    );
    const slid = resolveCueBallDragPosition(pk.x, pk.z, table, false);
    assert.equal(slid.valid, true, `Cep kenarından güvenli yere kaymalı: ${pk.label}`);
    assert.ok(Math.abs(slid.x) <= 1.1 && Math.abs(slid.z) <= 0.54, 'SQL sınırları içinde olmalı');
    assert.equal(isCueBallPlacementValid(slid.x, slid.z, table, false), true);
  }

  // Başka topun tam üzerine sürüklendiğinde engel etrafından çakışmasız geçerli konuma kaymalı
  const slidAroundBall = resolveCueBallDragPosition(blocker.x + 0.005, blocker.z - 0.003, table, false);
  assert.equal(slidAroundBall.valid, true);
  assert.ok(
    Math.hypot(slidAroundBall.x - blocker.x, slidAroundBall.z - blocker.z) >= BALL_DIAMETER + 0.0035
  );

  // Yerleştirilen noktadan masa içine doğru hafif vuruşta beyaz top cep dudağına takılıp düşmemeli
  const cornerSlid = resolveCueBallDragPosition(POCKETS[0].x, POCKETS[0].z, table, false);
  const afterSlideShot = simulateFullShot(table, {
    angle: Math.PI / 6,
    power: 0.08,
    spinX: 0,
    spinY: 0,
    cueBallX: cornerSlid.x,
    cueBallZ: cornerSlid.z,
  });
  const cueAfterShot = afterSlideShot.finalBalls.find((b) => b.id === 0)!;
  assert.equal(cueAfterShot.pocketed, false, 'Cep kenarından güvenli yere yerleştirilen top deliğe düşmemeli');

  // Antrenman modunda beyaz top deliğe girince ball_in_hand açılmalı
  const pk = POCKETS[1];
  const pracCue = createBall(0, pk.x - 0.22, pk.z + 0.22);
  const pracObj = createBall(2, -0.4, 0.2);
  const pracTable = makeEmptyTableWith([pracCue, pracObj]);
  const pracSim = simulateFullShot(pracTable, {
    angle: Math.atan2(pk.z - pracCue.z, pk.x - pracCue.x),
    power: 0.55,
    spinX: 0,
    spinY: 0,
  });
  const pracState: BilliardsRulesState = {
    mode: 'practice',
    player1Id: 'p1',
    player2Id: 'practice-table',
    currentTurnUserId: 'p1',
    turnNumber: 1,
    turnPhase: 'aiming',
    tableOpen: true,
    player1Group: null,
    player2Group: null,
    isBreakShot: false,
    calledPocket: null,
    player1Score: 0,
    player2Score: 0,
    player1Fouls: 0,
    player2Fouls: 0,
    winnerId: null,
    winReason: null,
  };
  const pracEval = evaluateShotOutcome(pracState, pracTable, pracSim, 'p1', null);
  assert.equal(pracEval.ballInHand, true);
  assert.equal(pracEval.nextState.turnPhase, 'ball_in_hand');
  const pracCueAfter = pracEval.updatedBalls.find((b) => b.id === 0)!;
  assert.equal(pracCueAfter.pocketed, false);
  assert.equal(isCueBallPlacementValid(pracCueAfter.x, pracCueAfter.z, pracEval.updatedBalls, false), true);

  results.push('8. Elde top cep koruması, engel etrafından kayma ve Antrenman yerleşim akışı: BAŞARILI');
}

console.log('\n=== REKA 3D BİLARDO OTOMATİK TEST SONUÇLARI ===');
for (const line of results) {
  console.log('✓', line);
}
console.log(`\nToplam ${results.length}/8 senaryo hatasız geçti.\n`);
