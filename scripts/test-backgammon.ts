/**
 * Reka Çevrim İçi Tavla — Standart Kural ve Sunucu Durum Makinesi Doğrulama Paketi
 *
 * Doğrulanan senaryolar:
 *  1) Standart başlangıç dizilimi (15+15 taş, 167 pip, doğru haneler)
 *  2) Normal hamleler ve 2+ rakip taşı bloğu (p1 & p2 zıt yönleri)
 *  3) Çift zar (4 hamle) ve kısmi blok sonrası kalan zarların geçmesi
 *  4) Kırma (blot hit) ve bar girişi önceliği + bar tamamen kapalıyken otomatik pas
 *  5) Mümkün olan tüm zarları kullanma zorunluluğu (stranding engeli)
 *  6) Tek zar oynanabiliyorsa BÜYÜK ZAR zorunluluğu (ve büyük kapalıysa küçük zar)
 *  7) Taş toplama: iç saha koşulu, kırılınca toplama kilidi, tam zar & taşma yüksek hane kuralı (p1 & p2)
 *  8) Puanlama: Normal (1p), Mars (2p), Katmerli Mars (3p — bar ve rakip iç saha durumları)
 *  9) Otoriter sunucu durum makinesi: hazır olmadan başlamama, sürüm çakışması, çift istek reddi, yetkisiz erişim engeli
 */
import assert from 'node:assert/strict';
import {
  applySingleStep,
  BAR_POINT,
  BEAR_OFF_POINT,
  canBearOff,
  computePipCount,
  countPlayerCheckers,
  createInitialBackgammonBoard,
  evaluateWinType,
  explainIllegalMove,
  getLegalMoves,
  getMaxPlayableDice,
  removeOneDie,
  validateSingleStep,
} from '../src/games/backgammon/backgammonEngine.ts';
import type { BackgammonBoardState, BackgammonPlayerKey } from '../src/games/backgammon/types.ts';

function emptyBoard(): BackgammonBoardState {
  return {
    points: Array(24).fill(0),
    barP1: 0,
    barP2: 0,
    borneOffP1: 0,
    borneOffP2: 0,
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log('Reka Tavla Kural ve Güvenlik Doğrulaması başlıyor...\n');

// 1) Standart Başlangıç Dizilimi
test('1. Standart başlangıç dizilimi (15-15 taş, 167-167 pip, doğru haneler)', () => {
  const b = createInitialBackgammonBoard();
  assert.equal(b.points.length, 24);
  assert.equal(countPlayerCheckers(b, 'p1'), 15);
  assert.equal(countPlayerCheckers(b, 'p2'), 15);
  assert.equal(computePipCount(b, 'p1'), 167);
  assert.equal(computePipCount(b, 'p2'), 167);
  // p1 (+)
  assert.equal(b.points[24 - 1], 2);
  assert.equal(b.points[13 - 1], 5);
  assert.equal(b.points[8 - 1], 3);
  assert.equal(b.points[6 - 1], 5);
  // p2 (-)
  assert.equal(b.points[1 - 1], -2);
  assert.equal(b.points[12 - 1], -5);
  assert.equal(b.points[17 - 1], -3);
  assert.equal(b.points[19 - 1], -5);
  assert.equal(canBearOff(b, 'p1'), false);
  assert.equal(canBearOff(b, 'p2'), false);
});

// 2) Normal Hamle ve 2+ Rakip Taşı Bloğu
test('2. Normal hamle yönleri ve rakip 2+ taşı olan hanelerin bloklanması', () => {
  const b = createInitialBackgammonBoard();
  // p1 (24 -> 1): 24'ten 5 ile 19'a inemez çünkü 19'da p2'nin 5 taşı var!
  assert.equal(validateSingleStep(b, 'p1', 24, 19, 5), 'POINT_BLOCKED');
  // p1: 24'ten 4 ile 20'ye inebilir (boş)
  assert.equal(validateSingleStep(b, 'p1', 24, 20, 4), 'OK');
  // p2 (1 -> 24): 1'den 5 ile 6'ya inemez çünkü 6'da p1'in 5 taşı var!
  assert.equal(validateSingleStep(b, 'p2', 1, 6, 5), 'POINT_BLOCKED');
  // p2: 1'den 4 ile 5'e inebilir (boş)
  assert.equal(validateSingleStep(b, 'p2', 1, 5, 4), 'OK');
});

// 3) Çift Zar (4 Hamle)
test('3. Çift zar 4 hamle üretir ve kısmi blokta kalan zarlar tükenir', () => {
  const b = createInitialBackgammonBoard();
  const rem = [3, 3, 3, 3];
  assert.equal(getMaxPlayableDice(b, 'p1', rem), 4);
  const moves = getLegalMoves(b, 'p1', rem);
  assert.ok(moves.length > 0);
  assert.ok(moves.every((m) => m.die === 3));

  // Kısmi blok: p1'in tek taşı 10'da, 7 açık ama 4'te p2'nin 2 taşı var -> 3-3'te en fazla 1 hamle!
  const b2 = emptyBoard();
  b2.points[10 - 1] = 1;
  b2.borneOffP1 = 14;
  b2.points[4 - 1] = -2;
  b2.borneOffP2 = 13;
  assert.equal(getMaxPlayableDice(b2, 'p1', [3, 3, 3, 3]), 1);
  const m2 = getLegalMoves(b2, 'p1', [3, 3, 3, 3]);
  assert.equal(m2.length, 1);
  assert.equal(m2[0].from, 10);
  assert.equal(m2[0].to, 7);
});

// 4) Kırma (Hit) & Bar Girişi Önceliği & Kapalı Bar Pas
test('4. Tek taş kırma, bar girişi önceliği ve tüm bar girişleri kapalıyken pas', () => {
  const b = emptyBoard();
  b.points[10 - 1] = 2; // p1
  b.borneOffP1 = 13;
  b.points[7 - 1] = -1; // p2 tek taş (kırılabilir!)
  b.points[20 - 1] = -2; // p2
  b.borneOffP2 = 12;

  const { nextState, hit } = applySingleStep(b, 'p1', 10, 7);
  assert.equal(hit, true);
  assert.equal(nextState.points[7 - 1], 1);
  assert.equal(nextState.barP2, 1);
  assert.equal(countPlayerCheckers(nextState, 'p1'), 15);
  assert.equal(countPlayerCheckers(nextState, 'p2'), 15);

  // p2 barda 1 taşı varken tahtadaki 20. haneden oynayamaz (BAR_PRIORITY)
  assert.equal(validateSingleStep(nextState, 'p2', 20, 22, 2), 'BAR_PRIORITY');
  // p2 zarı 2 ile 2. haneden oyuna girebilir (1..6 = p1'in iç sahası)
  const p2Moves = getLegalMoves(nextState, 'p2', [2, 5]);
  assert.ok(p2Moves.every((m) => m.from === BAR_POINT));
  assert.ok(p2Moves.some((m) => m.to === 2 && m.die === 2));

  // p1'in 19..24 arası tamamen kapalıyken p1 bardan giremez -> 0 hamle (otomatik pas)
  const blockedBar = emptyBoard();
  blockedBar.barP1 = 1;
  blockedBar.points[6 - 1] = 14;
  for (let pt = 19; pt <= 24; pt += 1) blockedBar.points[pt - 1] = -2;
  blockedBar.borneOffP2 = 3;
  assert.equal(getLegalMoves(blockedBar, 'p1', [1, 6]).length, 0);
  assert.equal(getMaxPlayableDice(blockedBar, 'p1', [1, 6]), 0);
});

// 5) Mümkün Olan Tüm Zarları Kullanma Zorunluluğu
test('5. İki zar da oynanabiliyorsa diğer zarı kapatan tekil hamle yasaklanır', () => {
  // p1'in tek taşı 12'de; zar 4-2.
  // 12 - 4 = 8 açık, 8 - 2 = 6 açık (2 zar oynanır!)
  // 12 - 2 = 10 açık, ama 10 - 4 = 6 kapalı olsaydı -> 2 ile başlanamaz!
  // Kuralı test etmek için: 12'de 1 taş, 10'da boş, 8'de boş, 6'da p2'nin 2 taşı (kapalı),
  // ama 4'te boş değil -> farklı kurgulayalım:
  // p1'in taşları: 20'de 1 taş (tek). Zar: [5, 2].
  // 20-5=15 açık, 15-2=13 KAPALI (-2). -> 5 oynarsan 2 oynanamaz!
  // 20-2=18 açık, 18-5=13 KAPALI (-2) -> bu da 13.
  // İki farklı taşla test:
  // p1'in taşları: 12'de 1 taş, 7'de 1 taş. Zar: [5, 3].
  // 12-5=7, 7-3=4.
  // p1: 10'da 1 taş, 6'da 0 taş. Rakip blokları: 7(-2), 5(-2), 3(-2), 2(-2).
  // Bar'da 1 p1 taşı olsun! 19(-2), 21(-2), 23(-2), 24(-2). Açık girişler: 22 (zar 3) ve 20 (zar 5).
  // Tahtada 11'de 1 p1 taşı var: 11-5=6 açık, 11-3=8 KAPALI (-2)! 20-3=17 KAPALI (-2)!
  // Zar [5, 3]:
  //   - 3 ile bara gir (22), sonra 11->6 (5 ile) => 2 ZAR KULLANILIR!
  //   - 5 ile bara gir (20), sonra 20-3=17 kapalı, 11-3=8 kapalı => SADECE 1 ZAR!
  const b = emptyBoard();
  b.barP1 = 1;
  b.points[11 - 1] = 1;
  b.borneOffP1 = 13;
  // Bloklar: 17, 8, 19, 21, 23, 24 kapalı
  b.points[17 - 1] = -2;
  b.points[8 - 1] = -2;
  b.points[19 - 1] = -2;
  b.points[21 - 1] = -2;
  b.points[23 - 1] = -2;
  b.points[24 - 1] = -2;
  b.borneOffP2 = 3;

  assert.equal(getMaxPlayableDice(b, 'p1', [5, 3]), 2);
  const moves = getLegalMoves(b, 'p1', [5, 3]);
  // SADECE zar 3 ile 22'ye giriş yasal olmalı; zar 5 ile 20'ye giriş yasaklanmalı!
  assert.equal(moves.length, 1);
  assert.equal(moves[0].from, BAR_POINT);
  assert.equal(moves[0].to, 22);
  assert.equal(moves[0].die, 3);
});

// 6) İki Zardan Yalnızca Biri Oynanabiliyorsa BÜYÜK ZAR Zorunluluğu
test('6. İki zardan yalnızca biri oynanabiliyorsa büyük zar zorunludur', () => {
  // p1'in tek taşı 10'da; zar [6, 3].
  // 10-6=4 açık, 4-3=1 KAPALI (-2) -> max 1 zar (6 ile)
  // 10-3=7 açık, 7-6=1 KAPALI (-2) -> max 1 zar (3 ile)
  // Kural: yalnızca 6 oynanabilir, 3 yasak!
  const b = emptyBoard();
  b.points[10 - 1] = 1;
  b.borneOffP1 = 14;
  b.points[1 - 1] = -2;
  b.borneOffP2 = 13;

  assert.equal(getMaxPlayableDice(b, 'p1', [6, 3]), 1);
  const moves = getLegalMoves(b, 'p1', [6, 3]);
  assert.equal(moves.length, 1);
  assert.equal(moves[0].from, 10);
  assert.equal(moves[0].to, 4);
  assert.equal(moves[0].die, 6);

  const why = explainIllegalMove(b, 'p1', [6, 3], 10, 7);
  assert.ok(why.includes('büyük zar (6)'), `Beklenen açıklama gelmedi: ${why}`);

  // Büyük zar (6) kapalıysa küçük zar (3) oynanabilmeli!
  b.points[4 - 1] = -2;
  b.borneOffP2 = 11;
  const movesSmall = getLegalMoves(b, 'p1', [6, 3]);
  assert.equal(movesSmall.length, 1);
  assert.equal(movesSmall[0].die, 3);
  assert.equal(movesSmall[0].to, 7);
});

// 7) Taş Toplama (Bear-Off), Bar Kilidi ve Yüksek Hane Taşma Kuralı (p1 & p2)
test('7. Taş toplama: iç saha, kırılınca kilit, tam zar ve yüksek hane kuralı', () => {
  const b = emptyBoard();
  // p1'in 14 taşı iç sahada, 1 taşı 7'de -> toplama YASAK
  b.points[7 - 1] = 1;
  b.points[4 - 1] = 14;
  b.points[24 - 1] = -15;
  assert.equal(canBearOff(b, 'p1'), false);
  assert.equal(validateSingleStep(b, 'p1', 4, BEAR_OFF_POINT, 4), 'CANNOT_BEAR_OFF');

  // 7'deki taş içeri (5'e) girince toplama açılır
  b.points[7 - 1] = 0;
  b.points[5 - 1] = 1;
  assert.equal(canBearOff(b, 'p1'), true);
  // Zar 6 ile 4'ten toplama YASAK çünkü 5'te daha yüksek taş var!
  assert.equal(validateSingleStep(b, 'p1', 4, BEAR_OFF_POINT, 6), 'MUST_BEAR_OFF_HIGHEST');
  // Zar 6 ile 5'ten (en yüksek taş) toplama SERBEST!
  assert.equal(validateSingleStep(b, 'p1', 5, BEAR_OFF_POINT, 6), 'OK');
  // Zar 4 ile 4'ten (tam denk) toplama SERBEST (5'te taş olsa bile)!
  assert.equal(validateSingleStep(b, 'p1', 4, BEAR_OFF_POINT, 4), 'OK');

  // Kırılıp bara düşen taş varken toplama KİLİTLENİR!
  b.points[5 - 1] = 0;
  b.barP1 = 1;
  assert.equal(canBearOff(b, 'p1'), false);
  assert.equal(validateSingleStep(b, 'p1', 4, BEAR_OFF_POINT, 4), 'BAR_PRIORITY');

  // p2 simetrik kontrolü (iç saha 19..24; en yüksek/uzak hane 19)
  const b2 = emptyBoard();
  b2.points[20 - 1] = -1; // mesafe 5
  b2.points[22 - 1] = -14; // mesafe 3
  b2.points[1 - 1] = 15;
  assert.equal(canBearOff(b2, 'p2'), true);
  assert.equal(validateSingleStep(b2, 'p2', 22, BEAR_OFF_POINT, 6), 'MUST_BEAR_OFF_HIGHEST');
  assert.equal(validateSingleStep(b2, 'p2', 20, BEAR_OFF_POINT, 6), 'OK');
  assert.equal(validateSingleStep(b2, 'p2', 22, BEAR_OFF_POINT, 3), 'OK');
});

// 8) Mars & Katmerli Mars Puanlaması
test('8. Normal (1p), Mars (2p) ve Katmerli Mars (3p) puanlaması', () => {
  // Normal: p1 15 topladı, p2 1 taş toplamış
  const sNormal = emptyBoard();
  sNormal.borneOffP1 = 15;
  sNormal.borneOffP2 = 1;
  sNormal.points[20 - 1] = -14;
  assert.deepEqual(evaluateWinType(sNormal, 'p1'), {
    winType: 'normal',
    points: 1,
    endReason: 'borne_off',
  });

  // Mars (Gammon): p2 0 toplamış, tüm taşları kendi sahasında/dış sahada (bar=0, p1 iç sahasında=0)
  const sGammon = emptyBoard();
  sGammon.borneOffP1 = 15;
  sGammon.borneOffP2 = 0;
  sGammon.points[19 - 1] = -10;
  sGammon.points[12 - 1] = -5;
  assert.deepEqual(evaluateWinType(sGammon, 'p1'), {
    winType: 'gammon',
    points: 2,
    endReason: 'gammon',
  });

  // Katmerli Mars (Backgammon — rakip taşı barda!)
  const sBgBar = emptyBoard();
  sBgBar.borneOffP1 = 15;
  sBgBar.barP2 = 1;
  sBgBar.points[20 - 1] = -14;
  assert.deepEqual(evaluateWinType(sBgBar, 'p1'), {
    winType: 'backgammon',
    points: 3,
    endReason: 'backgammon',
  });

  // Katmerli Mars (Backgammon — rakip taşı kazananın iç sahasında: p1 için 1..6)
  const sBgHome = emptyBoard();
  sBgHome.borneOffP1 = 15;
  sBgHome.points[3 - 1] = -1;
  sBgHome.points[20 - 1] = -14;
  assert.deepEqual(evaluateWinType(sBgHome, 'p1'), {
    winType: 'backgammon',
    points: 3,
    endReason: 'backgammon',
  });

  // p2 kazanınca p1'in taşı p2'nin iç sahasında (19..24) kaldıysa Katmerli Mars!
  const sBgP2 = emptyBoard();
  sBgP2.borneOffP2 = 15;
  sBgP2.points[24 - 1] = 1;
  sBgP2.points[5 - 1] = 14;
  assert.deepEqual(evaluateWinType(sBgP2, 'p2'), {
    winType: 'backgammon',
    points: 3,
    endReason: 'backgammon',
  });
});

// 9) Sunucu Durum Makinesi (Hazır, Sürüm Çakışması, Çift İstek, Yetki)
test('9. Otoriter sunucu kuralları: hazır başlangıç, sürüm çakışması ve çift istek engeli', () => {
  interface MockRoom {
    p1: string;
    p2: string;
    ready1: boolean;
    ready2: boolean;
    status: 'waiting' | 'active' | 'finished';
    version: number;
    turn: BackgammonPlayerKey;
    phase: 'rolling' | 'moving';
    board: BackgammonBoardState;
    remDice: number[];
    actions: Set<string>;
  }

  const room: MockRoom = {
    p1: 'user-a',
    p2: 'user-b',
    ready1: false,
    ready2: false,
    status: 'waiting',
    version: 1,
    turn: 'p1',
    phase: 'rolling',
    board: createInitialBackgammonBoard(),
    remDice: [],
    actions: new Set(),
  };

  const setReady = (uid: string) => {
    if (uid === room.p1) room.ready1 = true;
    else if (uid === room.p2) room.ready2 = true;
    else throw new Error('FORBIDDEN');
    room.version += 1;
    if (room.ready1 && room.ready2) {
      room.status = 'active';
    }
  };

  const roll = (uid: string, expectedVersion: number, actionId: string, forcedDice: [number, number]) => {
    if (room.status !== 'active') throw new Error('MATCH_NOT_ACTIVE');
    const activeUid = room.turn === 'p1' ? room.p1 : room.p2;
    if (uid !== activeUid) throw new Error('NOT_YOUR_TURN');
    if (room.phase !== 'rolling') throw new Error('ALREADY_ROLLED');
    if (room.actions.has(actionId)) throw new Error('DUPLICATE_ACTION');
    if (room.version !== expectedVersion) throw new Error('VERSION_CONFLICT');
    room.actions.add(actionId);
    room.remDice = forcedDice[0] === forcedDice[1]
      ? [forcedDice[0], forcedDice[0], forcedDice[0], forcedDice[0]]
      : [forcedDice[0], forcedDice[1]];
    room.phase = 'moving';
    room.version += 1;
  };

  const move = (uid: string, from: number, to: number, die: number, expectedVersion: number, actionId: string) => {
    if (room.status !== 'active') throw new Error('MATCH_NOT_ACTIVE');
    const activeUid = room.turn === 'p1' ? room.p1 : room.p2;
    if (uid !== activeUid) throw new Error('NOT_YOUR_TURN');
    if (room.phase !== 'moving') throw new Error('MUST_ROLL_FIRST');
    if (room.actions.has(actionId)) throw new Error('DUPLICATE_ACTION');
    if (room.version !== expectedVersion) throw new Error('VERSION_CONFLICT');
    const legal = getLegalMoves(room.board, room.turn, room.remDice);
    if (!legal.some((m) => m.from === from && m.to === to && m.die === die)) {
      throw new Error('ILLEGAL_MOVE');
    }
    room.actions.add(actionId);
    room.board = applySingleStep(room.board, room.turn, from, to).nextState;
    room.remDice = removeOneDie(room.remDice, die);
    room.version += 1;
  };

  // İki oyuncu hazır olmadan zar atılamaz
  assert.throws(() => roll('user-a', 1, 'a1', [3, 1]), /MATCH_NOT_ACTIVE/);
  setReady('user-a');
  assert.equal(room.status, 'waiting');
  assert.throws(() => setReady('intruder'), /FORBIDDEN/);
  setReady('user-b');
  assert.equal(room.status, 'active');

  // Zar atmadan hamle yapılamaz
  assert.throws(() => move('user-a', 6, 3, 3, room.version, 'm0'), /MUST_ROLL_FIRST/);
  // Sıra dışı oyuncu zar atamaz
  assert.throws(() => roll('user-b', room.version, 'r0', [5, 2]), /NOT_YOUR_TURN/);
  // Eski sürüm numarası reddedilir
  assert.throws(() => roll('user-a', room.version - 1, 'r1', [5, 2]), /VERSION_CONFLICT/);

  // Geçerli zar atımı
  const vBeforeRoll = room.version;
  roll('user-a', vBeforeRoll, 'roll-1', [3, 1]);
  // Aynı zar tekrar atılamaz
  assert.throws(() => roll('user-a', room.version, 'roll-2', [6, 6]), /ALREADY_ROLLED/);
  // Aynı actionId ile tekrar istek reddedilir
  assert.throws(() => move('user-a', 8, 5, 3, room.version, 'roll-1'), /DUPLICATE_ACTION/);

  // Geçerli hamle (8 -> 5, zar 3) ve tekrar gönderim koruması
  const vBeforeMove = room.version;
  move('user-a', 8, 5, 3, vBeforeMove, 'move-1');
  assert.throws(() => move('user-a', 8, 5, 3, vBeforeMove, 'move-1'), /DUPLICATE_ACTION/);
  assert.throws(() => move('user-a', 6, 5, 1, vBeforeMove, 'move-2'), /VERSION_CONFLICT/);
  // Güncel sürümle ikinci hamle (6 -> 5, zar 1) geçer!
  move('user-a', 6, 5, 1, room.version, 'move-2');
  assert.equal(room.remDice.length, 0);
  assert.equal(room.board.points[5 - 1], 2);
});

console.log(`\nTüm ${passed} Tavla kural ve güvenlik testi başarıyla geçti! ✅`);
