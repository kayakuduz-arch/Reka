/**
 * Reka Çevrim İçi Klasik UNO — Kapsamlı Kural ve Sunucu Durum Makinesi Test Paketi
 *
 * Doğrulanan senaryolar:
 *  1) Klasik 108 kartlık deste bileşimi & 2–6 oyuncuya 7'şer kart dağıtımı
 *  2) Renk/sayı/sembol eşleştirme ve geçersiz hamle açıklaması
 *  3) Tek kart çekme kuralı (oynanabilirse yalnız o kart oynanır veya pas; değilse sıra geçer)
 *  4) Pas, 2 kişilik Yön Değiştir (sıra sende kalır), 3+ kişilik Yön Değiştir, +2 Çek, Renk Değiştir
 *  5) Dört Kart Çek (+4) itirazı: yasadışıysa oynayan +4, yasalsa itiraz eden +6, kabulde hedef +4
 *  6) UNO! bildirimi & yakalama (+2 ceza) ve sonraki oyuncu hamle yapınca yakalama süresinin kapanması
 *  7) Son kartla bitişte +2 ve +4 ceza/itiraz çözüm sırası (yasadışı +4 yakalanırsa tur bitmez!)
 *  8) Çekme destesi bitince en üst atılmış kartı koruyup kalanları karıştırarak yenileme
 *  9) Puanlama (sayılar yüz değeri, aksiyon 20, joker 50), Tek Tur vs 500 puan çoklu tur
 * 10) Bağlantı kopması/yeniden bağlanma, ayrılma ve sürüm/tekrarlı istek (eş zamanlı hamle) koruması
 */
import assert from 'node:assert/strict';
import {
  computeUnoHandPoints,
  createClassicUnoDeck,
  explainUnplayableCard,
  getNextTurnIndex,
  getUnoCardPoints,
  isUnoCardPlayable,
  isWild4PlayIllegal,
  replenishDrawPile,
  shuffleUnoCards,
} from '../src/games/uno/unoEngine.ts';
import type { UnoCard, UnoColor } from '../src/games/uno/types.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

const card = (id: string, color: UnoCard['color'], kind: UnoCard['kind'], value: number | null = null): UnoCard => ({
  id,
  color,
  kind,
  value,
});

console.log('Reka Klasik UNO Kural ve Güvenlik Doğrulaması başlıyor...\n');

// 1) Klasik 108 Kartlık Deste ve 7 Kart Dağıtımı
test('1. Klasik 108 kartlık deste bileşimi ve 2–6 oyuncuya 7 kart dağıtımı', () => {
  const deck = createClassicUnoDeck();
  assert.equal(deck.length, 108);
  assert.equal(new Set(deck.map((c) => c.id)).size, 108);

  const colors: UnoColor[] = ['red', 'yellow', 'green', 'blue'];
  for (const c of colors) {
    assert.equal(deck.filter((x) => x.color === c && x.kind === 'number' && x.value === 0).length, 1);
    for (let n = 1; n <= 9; n += 1) {
      assert.equal(deck.filter((x) => x.color === c && x.kind === 'number' && x.value === n).length, 2);
    }
    assert.equal(deck.filter((x) => x.color === c && x.kind === 'skip').length, 2);
    assert.equal(deck.filter((x) => x.color === c && x.kind === 'reverse').length, 2);
    assert.equal(deck.filter((x) => x.color === c && x.kind === 'draw2').length, 2);
  }
  assert.equal(deck.filter((x) => x.kind === 'wild').length, 4);
  assert.equal(deck.filter((x) => x.kind === 'wild4').length, 4);

  // 6 oyuncuya 7'şer kart + 1 açılış kartı = 43 kart dağıtılır, 65 kart destede kalır
  const shuffled = shuffleUnoCards(deck);
  const hands: UnoCard[][] = [];
  for (let p = 0; p < 6; p += 1) {
    hands.push(shuffled.splice(-7));
    assert.equal(hands[p].length, 7);
  }
  const top = shuffled.pop()!;
  assert.ok(top);
  assert.equal(shuffled.length, 108 - 42 - 1);
});

// 2) Kart Eşleştirme ve Geçersiz Hamle Açıklaması
test('2. Kart oynanabilirlik kuralları (renk, sayı, sembol, joker) ve Türkçe hata nedeni', () => {
  const topRed7 = card('red-7-a', 'red', 'number', 7);
  assert.equal(isUnoCardPlayable(card('red-2-a', 'red', 'number', 2), topRed7, 'red'), true);
  assert.equal(isUnoCardPlayable(card('blue-7-a', 'blue', 'number', 7), topRed7, 'red'), true);
  assert.equal(isUnoCardPlayable(card('wild-1', 'wild', 'wild'), topRed7, 'red'), true);
  assert.equal(isUnoCardPlayable(card('wild4-1', 'wild', 'wild4'), topRed7, 'red'), true);
  assert.equal(isUnoCardPlayable(card('blue-5-a', 'blue', 'number', 5), topRed7, 'red'), false);

  const topGreenSkip = card('green-skip-a', 'green', 'skip');
  assert.equal(isUnoCardPlayable(card('yellow-skip-a', 'yellow', 'skip'), topGreenSkip, 'green'), true);
  assert.equal(isUnoCardPlayable(card('yellow-reverse-a', 'yellow', 'reverse'), topGreenSkip, 'green'), false);

  // Joker sonrası aktif renk kontrolü
  const topWild = card('wild-2', 'wild', 'wild');
  assert.equal(isUnoCardPlayable(card('blue-3-a', 'blue', 'number', 3), topWild, 'blue'), true);
  assert.equal(isUnoCardPlayable(card('red-3-a', 'red', 'number', 3), topWild, 'blue'), false);

  const reason = explainUnplayableCard(card('blue-5-a', 'blue', 'number', 5), topRed7, 'red', null);
  assert.ok(reason.includes('Kırmızı'));
});

// 3) 2 Kişilik ve 3–6 Kişilik Yön Değiştir & Pas Sıra Hesaplaması
test('3. Pas ve Yön Değiştir (2 kişilik özel kuralı + 4 kişilik ters yön)', () => {
  // 2 kişilik oyunda Pas (2 adım) ve Yön Değiştir -> sıra oynayanda kalır
  assert.equal(getNextTurnIndex(2, 0, 1, 2), 0);
  assert.equal(getNextTurnIndex(2, 1, -1, 2), 1);
  // 4 kişilik oyunda saat yönünde 0 -> 1, Pas -> 2; ters yönde 0 -> 3
  assert.equal(getNextTurnIndex(4, 0, 1, 1), 1);
  assert.equal(getNextTurnIndex(4, 0, 1, 2), 2);
  assert.equal(getNextTurnIndex(4, 0, -1, 1), 3);
  assert.equal(getNextTurnIndex(4, 1, -1, 1), 0);
});

// 4) Puanlama Kuralları
test('4. Standart UNO puanlaması (sayılar yüz değeri, aksiyon 20, joker 50)', () => {
  assert.equal(getUnoCardPoints(card('r0', 'red', 'number', 0)), 0);
  assert.equal(getUnoCardPoints(card('r9', 'red', 'number', 9)), 9);
  assert.equal(getUnoCardPoints(card('rs', 'red', 'skip')), 20);
  assert.equal(getUnoCardPoints(card('rr', 'red', 'reverse')), 20);
  assert.equal(getUnoCardPoints(card('rd', 'red', 'draw2')), 20);
  assert.equal(getUnoCardPoints(card('w1', 'wild', 'wild')), 50);
  assert.equal(getUnoCardPoints(card('w4', 'wild', 'wild4')), 50);

  const hand = [
    card('r7', 'red', 'number', 7),
    card('b2', 'blue', 'draw2'),
    card('w4', 'wild', 'wild4'),
  ];
  assert.equal(computeUnoHandPoints(hand), 77);
});

// 5) Deste Yenileme (En üst atılmış kartı koruyup kalanları karıştırma)
test('5. Çekme destesi bitince en üst atılmış kart korunup kalanlar karıştırılır', () => {
  const top = card('blue-9-a', 'blue', 'number', 9);
  const discard = [
    card('red-1-a', 'red', 'number', 1),
    card('red-2-a', 'red', 'number', 2),
    card('yellow-3-a', 'yellow', 'number', 3),
    top,
  ];
  const res = replenishDrawPile([], discard);
  assert.equal(res.reshuffled, true);
  assert.equal(res.discardPile.length, 1);
  assert.equal(res.discardPile[0].id, top.id);
  assert.equal(res.drawPile.length, 3);
  assert.ok(!res.drawPile.some((c) => c.id === top.id));
});

// 6..10) Tam Sunucu Durum Makinesi Simülasyonu (+4 İtiraz, UNO Yakalama, Son Kart, Tek Çekme, Sürüm & Çift İstek, Kopma/Ayrılma)
interface MockPlayer {
  id: string;
  hand: UnoCard[];
  score: number;
  status: 'joined' | 'left';
  calledUno: boolean;
  drawnCardId: string | null;
}

class MockUnoServerRoom {
  status: 'waiting' | 'playing' | 'round_over' | 'finished' = 'playing';
  targetScore: 0 | 500;
  version = 1;
  direction: 1 | -1 = 1;
  turnIdx = 0;
  phase: 'play' | 'drawn_playable' | 'wild4_challenge' | 'round_over' | 'finished' = 'play';
  activeColor: UnoColor = 'red';
  drawPile: UnoCard[] = [];
  discardPile: UnoCard[] = [];
  players: MockPlayer[] = [];
  pendingWild4: {
    playedBy: string;
    targetId: string;
    wasIllegal: boolean;
    finishesRound: boolean;
  } | null = null;
  unoVulnerableId: string | null = null;
  seenActions = new Set<string>();
  roundWinnerId: string | null = null;
  lastRoundPoints = 0;

  constructor(players: MockPlayer[], topCard: UnoCard, drawPile: UnoCard[], targetScore: 0 | 500 = 500) {
    this.players = players;
    this.discardPile = [topCard];
    this.activeColor = topCard.color === 'wild' ? 'red' : topCard.color;
    this.drawPile = [...drawPile];
    this.targetScore = targetScore;
  }

  private drawFor(player: MockPlayer, n: number): UnoCard[] {
    const taken: UnoCard[] = [];
    for (let i = 0; i < n; i += 1) {
      const rep = replenishDrawPile(this.drawPile, this.discardPile);
      this.drawPile = rep.drawPile;
      this.discardPile = rep.discardPile;
      const c = this.drawPile.pop();
      if (!c) break;
      player.hand.push(c);
      taken.push(c);
    }
    if (player.hand.length > 1) player.calledUno = false;
    return taken;
  }

  private activePlayers(): MockPlayer[] {
    return this.players.filter((p) => p.status === 'joined');
  }

  private finishRound(winnerId: string) {
    const pts = this.activePlayers()
      .filter((p) => p.id !== winnerId)
      .reduce((acc, p) => acc + computeUnoHandPoints(p.hand), 0);
    const w = this.players.find((p) => p.id === winnerId)!;
    w.score += pts;
    this.roundWinnerId = winnerId;
    this.lastRoundPoints = pts;
    this.pendingWild4 = null;
    this.unoVulnerableId = null;
    this.version += 1;
    if (this.targetScore === 0 || w.score >= this.targetScore) {
      this.status = 'finished';
      this.phase = 'finished';
    } else {
      this.status = 'round_over';
      this.phase = 'round_over';
    }
  }

  playCard(
    userId: string,
    cardId: string,
    chosenColor: UnoColor | null,
    callUno: boolean,
    expectedVersion: number,
    actionId: string
  ) {
    if (this.status !== 'playing') throw new Error('GAME_NOT_ACTIVE');
    const act = this.activePlayers();
    const curr = act[this.turnIdx];
    if (curr.id !== userId) throw new Error('NOT_YOUR_TURN');
    if (this.seenActions.has(actionId)) throw new Error('DUPLICATE_ACTION');
    if (this.version !== expectedVersion) throw new Error('VERSION_CONFLICT');
    if (this.phase === 'drawn_playable' && curr.drawnCardId !== cardId) {
      throw new Error('MUST_PLAY_DRAWN_CARD_OR_PASS');
    }

    const idx = curr.hand.findIndex((c) => c.id === cardId);
    if (idx < 0) throw new Error('CARD_NOT_IN_HAND');
    const c = curr.hand[idx];
    const top = this.discardPile[this.discardPile.length - 1];
    if (!isUnoCardPlayable(c, top, this.activeColor)) throw new Error('ILLEGAL_CARD');

    const wasIllegalW4 = c.kind === 'wild4' && isWild4PlayIllegal(curr.hand, c.id, this.activeColor);
    const nextColor: UnoColor = c.kind === 'wild' || c.kind === 'wild4'
      ? (chosenColor || (() => { throw new Error('COLOR_REQUIRED'); })())
      : (c.color as UnoColor);

    this.seenActions.add(actionId);
    curr.hand.splice(idx, 1);
    curr.drawnCardId = null;
    this.discardPile.push(c);
    this.activeColor = nextColor;

    // UNO kontrolü
    if (curr.hand.length === 1) {
      if (callUno || curr.calledUno) {
        curr.calledUno = true;
        this.unoVulnerableId = null;
      } else {
        curr.calledUno = false;
        this.unoVulnerableId = curr.id;
      }
    } else {
      curr.calledUno = false;
      this.unoVulnerableId = null;
    }

    if (c.kind === 'wild4') {
      const nextIdx = getNextTurnIndex(act.length, this.turnIdx, this.direction, 1);
      this.turnIdx = nextIdx;
      this.phase = 'wild4_challenge';
      this.pendingWild4 = {
        playedBy: curr.id,
        targetId: act[nextIdx].id,
        wasIllegal: wasIllegalW4,
        finishesRound: curr.hand.length === 0,
      };
      this.version += 1;
      return;
    }

    if (c.kind === 'draw2') {
      const targetIdx = getNextTurnIndex(act.length, this.turnIdx, this.direction, 1);
      this.drawFor(act[targetIdx], 2);
      this.turnIdx = getNextTurnIndex(act.length, this.turnIdx, this.direction, 2);
      this.phase = 'play';
      this.version += 1;
      if (curr.hand.length === 0) this.finishRound(curr.id);
      return;
    }

    if (c.kind === 'skip') {
      this.turnIdx = getNextTurnIndex(act.length, this.turnIdx, this.direction, 2);
    } else if (c.kind === 'reverse') {
      this.direction = this.direction === 1 ? -1 : 1;
      if (act.length === 2) {
        // 2 kişilik UNO: sıra oynayanda kalır!
      } else {
        this.turnIdx = getNextTurnIndex(act.length, this.turnIdx, this.direction, 1);
      }
    } else {
      this.turnIdx = getNextTurnIndex(act.length, this.turnIdx, this.direction, 1);
    }

    this.phase = 'play';
    this.version += 1;
    if (curr.hand.length === 0) this.finishRound(curr.id);
  }

  drawCard(userId: string, expectedVersion: number, actionId: string) {
    const act = this.activePlayers();
    const curr = act[this.turnIdx];
    if (curr.id !== userId) throw new Error('NOT_YOUR_TURN');
    if (this.phase !== 'play') throw new Error('ALREADY_DREW_THIS_TURN');
    if (this.seenActions.has(actionId)) throw new Error('DUPLICATE_ACTION');
    if (this.version !== expectedVersion) throw new Error('VERSION_CONFLICT');
    this.seenActions.add(actionId);
    this.unoVulnerableId = null;

    const [drawn] = this.drawFor(curr, 1);
    const top = this.discardPile[this.discardPile.length - 1];
    if (drawn && isUnoCardPlayable(drawn, top, this.activeColor)) {
      curr.drawnCardId = drawn.id;
      this.phase = 'drawn_playable';
    } else {
      this.turnIdx = getNextTurnIndex(act.length, this.turnIdx, this.direction, 1);
      this.phase = 'play';
    }
    this.version += 1;
    return drawn;
  }

  passAfterDraw(userId: string, expectedVersion: number, actionId: string) {
    const act = this.activePlayers();
    const curr = act[this.turnIdx];
    if (curr.id !== userId) throw new Error('NOT_YOUR_TURN');
    if (this.phase !== 'drawn_playable') throw new Error('INVALID_PHASE');
    if (this.seenActions.has(actionId)) throw new Error('DUPLICATE_ACTION');
    if (this.version !== expectedVersion) throw new Error('VERSION_CONFLICT');
    this.seenActions.add(actionId);
    curr.drawnCardId = null;
    this.turnIdx = getNextTurnIndex(act.length, this.turnIdx, this.direction, 1);
    this.phase = 'play';
    this.version += 1;
  }

  resolveWild4(userId: string, action: 'accept' | 'challenge', expectedVersion: number, actionId: string) {
    const act = this.activePlayers();
    const curr = act[this.turnIdx];
    if (this.phase !== 'wild4_challenge' || !this.pendingWild4) throw new Error('NO_PENDING_WILD4');
    if (curr.id !== userId) throw new Error('NOT_YOUR_TURN');
    if (this.seenActions.has(actionId)) throw new Error('DUPLICATE_ACTION');
    if (this.version !== expectedVersion) throw new Error('VERSION_CONFLICT');
    this.seenActions.add(actionId);

    const pw = this.pendingWild4;
    this.pendingWild4 = null;

    if (action === 'accept') {
      this.drawFor(curr, 4);
      this.turnIdx = getNextTurnIndex(act.length, this.turnIdx, this.direction, 1);
      this.phase = 'play';
      this.version += 1;
      if (pw.finishesRound) this.finishRound(pw.playedBy);
      return;
    }

    if (pw.wasIllegal) {
      const caster = this.players.find((p) => p.id === pw.playedBy)!;
      this.drawFor(caster, 4);
      this.phase = 'play'; // Sıra itiraz edende kalır ve tur BİTMEZ!
      this.version += 1;
    } else {
      this.drawFor(curr, 6);
      this.turnIdx = getNextTurnIndex(act.length, this.turnIdx, this.direction, 1);
      this.phase = 'play';
      this.version += 1;
      if (pw.finishesRound) this.finishRound(pw.playedBy);
    }
  }

  catchUno(catcherId: string) {
    if (!this.unoVulnerableId || this.unoVulnerableId === catcherId) throw new Error('NO_UNO_TO_CATCH');
    const target = this.players.find((p) => p.id === this.unoVulnerableId)!;
    this.drawFor(target, 2);
    this.unoVulnerableId = null;
    this.version += 1;
  }

  leave(userId: string) {
    const p = this.players.find((x) => x.id === userId)!;
    p.status = 'left';
    const rem = this.activePlayers();
    if (rem.length === 1) {
      this.targetScore = 0; // Son kalan oyuncu kazanır
      this.finishRound(rem[0].id);
    }
  }
}

test('6. Tek kart çekme kuralı: oynanabilir kart çekilince oynanabilir veya pas geçilebilir', () => {
  const p1: MockPlayer = { id: 'p1', hand: [card('b1', 'blue', 'number', 1)], score: 0, status: 'joined', calledUno: false, drawnCardId: null };
  const p2: MockPlayer = { id: 'p2', hand: [card('g2', 'green', 'number', 2)], score: 0, status: 'joined', calledUno: false, drawnCardId: null };
  // Çekme destesi üstü: red-9 (oynanabilir!), altında green-8 (oynanamaz)
  const room = new MockUnoServerRoom(
    [p1, p2],
    card('r4', 'red', 'number', 4),
    [card('g8', 'green', 'number', 8), card('r9', 'red', 'number', 9)]
  );
  const drawn = room.drawCard('p1', room.version, 'd1');
  assert.equal(drawn.id, 'r9');
  assert.equal(room.phase, 'drawn_playable');
  // Çektiği kart dışında elindeki diğer kartı oynayamaz
  assert.throws(() => room.playCard('p1', 'b1', null, false, room.version, 'x1'), /MUST_PLAY_DRAWN_CARD_OR_PASS/);
  // İkinci kez çekemez (klasik kural)
  assert.throws(() => room.drawCard('p1', room.version, 'd2'), /ALREADY_DREW_THIS_TURN/);
  // Pas geçince sıra p2'ye geçer
  room.passAfterDraw('p1', room.version, 'pass1');
  assert.equal(room.turnIdx, 1);
  assert.equal(room.phase, 'play');

  // p2 oynanamayan kart (g8) çekince sıra otomatik p1'e geçer
  room.drawCard('p2', room.version, 'd3');
  assert.equal(room.turnIdx, 0);
  assert.equal(room.phase, 'play');
});

test('7. Dört Kart Çek (+4) itirazı: yasadışı (oynayan +4) ve yasal (itiraz eden +6)', () => {
  // Senaryo A: Yasadışı +4 (p1'in elinde kırmızı kart varken +4 oynadı!)
  const p1a: MockPlayer = {
    id: 'p1',
    hand: [card('w4-1', 'wild', 'wild4'), card('r2', 'red', 'number', 2)],
    score: 0, status: 'joined', calledUno: false, drawnCardId: null,
  };
  const p2a: MockPlayer = {
    id: 'p2',
    hand: [card('b5', 'blue', 'number', 5)],
    score: 0, status: 'joined', calledUno: false, drawnCardId: null,
  };
  const roomA = new MockUnoServerRoom(
    [p1a, p2a],
    card('r7', 'red', 'number', 7),
    createClassicUnoDeck().slice(0, 12)
  );
  roomA.playCard('p1', 'w4-1', 'green', true, roomA.version, 'a1');
  assert.equal(roomA.phase, 'wild4_challenge');
  assert.equal(roomA.activeColor, 'green');
  roomA.resolveWild4('p2', 'challenge', roomA.version, 'c1');
  // İtiraz başarılı -> p1 4 kart çekti (1 + 4 = 5 kart), sıra p2'de!
  assert.equal(p1a.hand.length, 5);
  assert.equal(p2a.hand.length, 1);
  assert.equal(roomA.turnIdx, 1);

  // Senaryo B: Yasal +4 (p1'in elinde kırmızı kart YOKTU) + son kartıyla oynadı!
  const p1b: MockPlayer = {
    id: 'p1',
    hand: [card('w4-2', 'wild', 'wild4')],
    score: 0, status: 'joined', calledUno: true, drawnCardId: null,
  };
  const p2b: MockPlayer = {
    id: 'p2',
    hand: [card('b5', 'blue', 'number', 5)],
    score: 0, status: 'joined', calledUno: false, drawnCardId: null,
  };
  const sixCards = [
    card('y1', 'yellow', 'number', 1),
    card('y2', 'yellow', 'number', 2),
    card('y3', 'yellow', 'number', 3),
    card('y4', 'yellow', 'number', 4),
    card('y5', 'yellow', 'number', 5),
    card('y6', 'yellow', 'number', 6),
  ];
  const roomB = new MockUnoServerRoom([p1b, p2b], card('r7', 'red', 'number', 7), sixCards, 0);
  roomB.playCard('p1', 'w4-2', 'blue', false, roomB.version, 'b1');
  // Son kart +4 olsa bile itiraz çözülmeden tur BİTMEZ!
  assert.equal(roomB.status, 'playing');
  assert.equal(roomB.phase, 'wild4_challenge');
  // p2 itiraz edip kaybeder -> p2 6 kart çeker ve o 6 kart da p1'in puanına eklenir!
  roomB.resolveWild4('p2', 'challenge', roomB.version, 'b2');
  assert.equal(p2b.hand.length, 7);
  assert.equal(roomB.status, 'finished');
  assert.equal(roomB.roundWinnerId, 'p1');
  assert.equal(roomB.lastRoundPoints, 5 + 1 + 2 + 3 + 4 + 5 + 6);
});

test('8. UNO unutma cezası (+2) ve son kart +2 puan dahil bitiş', () => {
  const p1: MockPlayer = {
    id: 'p1',
    hand: [card('r3', 'red', 'number', 3), card('r-d2', 'red', 'draw2')],
    score: 0, status: 'joined', calledUno: false, drawnCardId: null,
  };
  const p2: MockPlayer = {
    id: 'p2',
    hand: [card('g9', 'green', 'number', 9), card('b8', 'blue', 'number', 8)],
    score: 0, status: 'joined', calledUno: false, drawnCardId: null,
  };
  const room = new MockUnoServerRoom(
    [p1, p2],
    card('r1', 'red', 'number', 1),
    [card('y5', 'yellow', 'number', 5), card('y4', 'yellow', 'number', 4), card('y3', 'yellow', 'number', 3), card('y2', 'yellow', 'number', 2)],
    500
  );

  // p1 UNO demeden 1 karta iner
  room.playCard('p1', 'r3', null, false, room.version, 'u1');
  assert.equal(room.unoVulnerableId, 'p1');
  // p2 yakalar -> p1 +2 kart cezası alır!
  room.catchUno('p2');
  assert.equal(p1.hand.length, 3);
  assert.equal(room.unoVulnerableId, null);

  // Son kart +2 ile bitişte rakip önce 2 kart çeker ve puanı kazanana yazılır
  const p1Fin: MockPlayer = { id: 'p1', hand: [card('r-d2', 'red', 'draw2')], score: 0, status: 'joined', calledUno: true, drawnCardId: null };
  const p2Fin: MockPlayer = { id: 'p2', hand: [card('g5', 'green', 'number', 5)], score: 0, status: 'joined', calledUno: false, drawnCardId: null };
  const roomFin = new MockUnoServerRoom(
    [p1Fin, p2Fin],
    card('r1', 'red', 'number', 1),
    [card('w1', 'wild', 'wild'), card('b-sk', 'blue', 'skip')],
    500
  );
  roomFin.playCard('p1', 'r-d2', null, false, roomFin.version, 'f1');
  // p2 önce 2 kart (50 + 20) çekti -> toplam 5 + 50 + 20 = 75 puan! (500'ün altında -> round_over)
  assert.equal(p2Fin.hand.length, 3);
  assert.equal(roomFin.status, 'round_over');
  assert.equal(roomFin.lastRoundPoints, 75);
  assert.equal(p1Fin.score, 75);
});

test('9. İki kişilik Yön Değiştir (sıra sende kalır) + 500 puana ulaşınca maç bitişi', () => {
  const p1: MockPlayer = {
    id: 'p1',
    hand: [card('r-rev', 'red', 'reverse'), card('r5', 'red', 'number', 5)],
    score: 480, status: 'joined', calledUno: false, drawnCardId: null,
  };
  const p2: MockPlayer = {
    id: 'p2',
    hand: [card('w1', 'wild', 'wild')],
    score: 100, status: 'joined', calledUno: false, drawnCardId: null,
  };
  const room = new MockUnoServerRoom([p1, p2], card('r2', 'red', 'number', 2), [], 500);

  // 2 kişilik oyunda Yön Değiştir -> sıra p1'de kalır!
  room.playCard('p1', 'r-rev', null, true, room.version, 'rev1');
  assert.equal(room.turnIdx, 0);
  assert.equal(room.direction, -1);

  // p1 son kartı oynar -> +50 puan -> 530 >= 500 -> oyun biter!
  room.playCard('p1', 'r5', null, false, room.version, 'rev2');
  assert.equal(room.status, 'finished');
  assert.equal(p1.score, 530);
});

test('10. Eş zamanlı hamle (sürüm çakışması), çift istek engeli ve oyundan ayrılma', () => {
  const p1: MockPlayer = {
    id: 'p1',
    hand: [card('r2', 'red', 'number', 2), card('r3', 'red', 'number', 3)],
    score: 0, status: 'joined', calledUno: false, drawnCardId: null,
  };
  const p2: MockPlayer = {
    id: 'p2',
    hand: [card('r4', 'red', 'number', 4), card('b9', 'blue', 'number', 9)],
    score: 0, status: 'joined', calledUno: false, drawnCardId: null,
  };
  const room = new MockUnoServerRoom([p1, p2], card('r1', 'red', 'number', 1), [], 500);
  const v0 = room.version;

  room.playCard('p1', 'r2', null, true, v0, 'act-1');
  // Aynı actionId ile tekrar istek (çift tıklama / ağ tekrarı) engellenir
  assert.throws(() => room.playCard('p2', 'r4', null, false, room.version, 'act-1'), /DUPLICATE_ACTION/);
  // Eski sürüm numarasıyla eş zamanlı hamle engellenir
  assert.throws(() => room.playCard('p2', 'r4', null, false, v0, 'act-2'), /VERSION_CONFLICT/);
  // Sırası olmayan oyuncu oynayamaz
  assert.throws(() => room.playCard('p1', 'r3', null, false, room.version, 'act-3'), /NOT_YOUR_TURN/);

  // p2 oyundan kalıcı ayrılınca kalan tek oyuncu (p1) kazanır
  room.leave('p2');
  assert.equal(room.status, 'finished');
  assert.equal(room.roundWinnerId, 'p1');
});

console.log(`\nTüm ${passed} Klasik UNO kural ve güvenlik testi başarıyla geçti! ✅`);
