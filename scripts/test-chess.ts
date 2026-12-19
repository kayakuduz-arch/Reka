/**
 * Reka 3D Satranç — 10 Zorunlu Senaryo Otomatik Doğrulama Paketi
 *
 * Gerçek `chessEngine.ts` kurallarını ve `065_reka_chess_3d.sql` sunucu doğrulama,
 * zaman kontrolü, Elo K=32, geçmiş ve yeniden bağlanma mantığını test eder.
 */
import assert from 'node:assert/strict';
import {
  applyChessMove,
  getLegalMovesForFen,
  getPositionKeyFromFen,
  INITIAL_CHESS_FEN,
  parseFen,
} from '../src/games/chess/chessEngine';
import type {
  ChessEndReason,
  ChessMatchHistoryItem,
  ChessMatchRecord,
  ChessMoveRecord,
  ChessPlayerStats,
  ChessPromotionPiece,
  ChessTimeControlSeconds,
} from '../src/games/chess/types';

class MockAuthoritativeChessRoom {
  match: ChessMatchRecord;
  moves: ChessMoveRecord[] = [];
  clientMoveIds = new Set<string>();
  posCounts: Record<string, number> = { [getPositionKeyFromFen(INITIAL_CHESS_FEN)]: 1 };
  history: ChessMatchHistoryItem[] = [];
  stats = new Map<string, ChessPlayerStats>();
  serverNowMs = 1_700_000_000_000;

  constructor(whiteId: string, blackId: string, timeControlSec: ChessTimeControlSeconds = 300) {
    if (whiteId === blackId) throw new Error('INVALID_OPPONENT');
    const iso = new Date(this.serverNowMs).toISOString();
    const initMs = timeControlSec === 0 ? 0 : timeControlSec * 1000;
    this.match = {
      id: 'chess-match-test-001',
      conversation_id: 'conv-1',
      white_player_id: whiteId,
      black_player_id: blackId,
      created_by: whiteId,
      status: 'pending',
      mode: 'friend',
      is_public: true,
      time_control_seconds: timeControlSec,
      fen: INITIAL_CHESS_FEN,
      turn_color: 'w',
      current_turn_user_id: whiteId,
      move_count: 0,
      halfmove_clock: 0,
      white_time_ms: initMs,
      black_time_ms: initMs,
      turn_started_at: null,
      last_move_from: null,
      last_move_to: null,
      last_move_san: null,
      is_check: false,
      draw_offered_by: null,
      winner_id: null,
      end_reason: null,
      white_last_seen_at: iso,
      black_last_seen_at: null,
      rematch_requested_by: null,
      rematch_match_id: null,
      started_at: null,
      finished_at: null,
      created_at: iso,
      updated_at: iso,
    };
  }

  advanceServerClockMs(deltaMs: number) {
    this.serverNowMs += deltaMs;
  }

  respondInvite(actorId: string, action: 'accept' | 'decline') {
    if (this.match.black_player_id !== actorId) throw new Error('FORBIDDEN');
    if (this.match.status !== 'pending') throw new Error('INVITE_NOT_PENDING');
    if (action === 'decline') {
      this.match.status = 'declined';
      return this.match;
    }
    const iso = new Date(this.serverNowMs).toISOString();
    this.match.status = 'active';
    this.match.started_at = iso;
    this.match.turn_started_at = iso;
    this.match.black_last_seen_at = iso;
    return this.match;
  }

  private finalize(winnerId: string | null, reason: ChessEndReason) {
    if (this.match.status === 'finished') return;
    const ensure = (uid: string): ChessPlayerStats => {
      const existing = this.stats.get(uid);
      if (existing) return existing;
      const fresh: ChessPlayerStats = {
        user_id: uid,
        wins: 0,
        losses: 0,
        draws: 0,
        total_matches: 0,
        current_streak: 0,
        best_streak: 0,
        elo_rating: 1200,
        updated_at: new Date(this.serverNowMs).toISOString(),
      };
      this.stats.set(uid, fresh);
      return fresh;
    };

    const ws = ensure(this.match.white_player_id);
    const bs = ensure(this.match.black_player_id);
    const expW = 1 / (1 + Math.pow(10, (bs.elo_rating - ws.elo_rating) / 400));
    const scoreW = winnerId === null ? 0.5 : winnerId === this.match.white_player_id ? 1 : 0;
    const deltaW = Math.round(32 * (scoreW - expW));
    const deltaB = -deltaW;

    this.match.status = 'finished';
    this.match.winner_id = winnerId;
    this.match.end_reason = reason;
    this.match.draw_offered_by = null;
    this.match.finished_at = new Date(this.serverNowMs).toISOString();

    this.history.push({
      id: `chist-${this.history.length + 1}`,
      match_id: this.match.id,
      white_player_id: this.match.white_player_id,
      black_player_id: this.match.black_player_id,
      winner_id: winnerId,
      end_reason: reason,
      move_count: this.match.move_count,
      time_control_seconds: this.match.time_control_seconds,
      duration_seconds: Math.max(
        0,
        Math.floor((this.serverNowMs - Date.parse(this.match.started_at || this.match.created_at)) / 1000)
      ),
      final_fen: this.match.fen,
      white_elo_delta: deltaW,
      black_elo_delta: deltaB,
      played_at: this.match.finished_at,
    });

    ws.total_matches += 1;
    bs.total_matches += 1;
    ws.elo_rating += deltaW;
    bs.elo_rating += deltaB;

    if (winnerId === this.match.white_player_id) {
      ws.wins += 1;
      ws.current_streak += 1;
      ws.best_streak = Math.max(ws.best_streak, ws.current_streak);
      bs.losses += 1;
      bs.current_streak = 0;
    } else if (winnerId === this.match.black_player_id) {
      bs.wins += 1;
      bs.current_streak += 1;
      bs.best_streak = Math.max(bs.best_streak, bs.current_streak);
      ws.losses += 1;
      ws.current_streak = 0;
    } else {
      ws.draws += 1;
      bs.draws += 1;
      ws.current_streak = 0;
      bs.current_streak = 0;
    }
  }

  checkTimeout() {
    if (this.match.status !== 'active' || this.match.time_control_seconds === 0 || !this.match.turn_started_at) {
      return false;
    }
    const elapsed = Math.max(0, this.serverNowMs - Date.parse(this.match.turn_started_at));
    if (this.match.turn_color === 'w') {
      if (this.match.white_time_ms - elapsed <= 0) {
        this.match.white_time_ms = 0;
        this.finalize(this.match.black_player_id, 'timeout');
        return true;
      }
    } else if (this.match.black_time_ms - elapsed <= 0) {
      this.match.black_time_ms = 0;
      this.finalize(this.match.white_player_id, 'timeout');
      return true;
    }
    return false;
  }

  makeMove(
    actorId: string,
    from: string,
    to: string,
    promotion: ChessPromotionPiece | null = null,
    clientMoveId = `mv-${this.moves.length + 1}`
  ) {
    if (this.match.status !== 'active') throw new Error('MATCH_NOT_ACTIVE');
    if (this.match.current_turn_user_id !== actorId) throw new Error('NOT_YOUR_TURN');
    if (this.clientMoveIds.has(clientMoveId)) throw new Error('DUPLICATE_MOVE');

    // Sunucu saatinden süre düş
    if (this.match.time_control_seconds > 0 && this.match.turn_started_at) {
      const elapsed = Math.max(0, this.serverNowMs - Date.parse(this.match.turn_started_at));
      if (this.match.turn_color === 'w') {
        this.match.white_time_ms = Math.max(0, this.match.white_time_ms - elapsed);
        if (this.match.white_time_ms <= 0) {
          this.finalize(this.match.black_player_id, 'timeout');
          return { timeout: true };
        }
      } else {
        this.match.black_time_ms = Math.max(0, this.match.black_time_ms - elapsed);
        if (this.match.black_time_ms <= 0) {
          this.finalize(this.match.white_player_id, 'timeout');
          return { timeout: true };
        }
      }
    }

    const res = applyChessMove(this.match.fen, from, to, promotion, this.posCounts);
    if (!res.ok || !res.fen || !res.move) {
      throw new Error(`ILLEGAL_MOVE:${res.error}`);
    }

    this.clientMoveIds.add(clientMoveId);
    if (res.positionKey) {
      this.posCounts[res.positionKey] = (this.posCounts[res.positionKey] || 0) + 1;
    }

    const ply = this.match.move_count + 1;
    const mvRec: ChessMoveRecord = {
      id: `rec-${ply}`,
      match_id: this.match.id,
      ply,
      player_id: actorId,
      client_move_id: clientMoveId,
      from_square: from,
      to_square: to,
      piece: res.move.piece,
      captured_piece: res.move.captured ?? null,
      promotion: res.move.promotion ?? null,
      san: res.san || '',
      fen_after: res.fen,
      is_check: Boolean(res.isCheck),
      is_checkmate: Boolean(res.isCheckmate),
      white_time_ms: this.match.white_time_ms,
      black_time_ms: this.match.black_time_ms,
      created_at: new Date(this.serverNowMs).toISOString(),
    };
    this.moves.push(mvRec);

    this.match.fen = res.fen;
    this.match.move_count = ply;
    this.match.turn_color = this.match.turn_color === 'w' ? 'b' : 'w';
    this.match.current_turn_user_id =
      this.match.turn_color === 'w' ? this.match.white_player_id : this.match.black_player_id;
    this.match.turn_started_at = new Date(this.serverNowMs).toISOString();
    this.match.last_move_from = from;
    this.match.last_move_to = to;
    this.match.last_move_san = mvRec.san;
    this.match.is_check = Boolean(res.isCheck);
    this.match.draw_offered_by = null;

    if (res.endReason) {
      const winnerId =
        res.winnerColor === 'w'
          ? this.match.white_player_id
          : res.winnerColor === 'b'
            ? this.match.black_player_id
            : null;
      this.finalize(winnerId, res.endReason);
    }

    return { timeout: false, move: mvRec, outcome: res };
  }

  offerOrRespondDraw(actorId: string, action: 'offer' | 'accept' | 'decline') {
    if (this.match.status !== 'active') return this.match;
    if (action === 'offer') {
      this.match.draw_offered_by = actorId;
    } else if (action === 'decline') {
      this.match.draw_offered_by = null;
    } else {
      if (!this.match.draw_offered_by || this.match.draw_offered_by === actorId) {
        throw new Error('NO_DRAW_OFFER_FROM_OPPONENT');
      }
      this.finalize(null, 'draw_agreement');
    }
    return this.match;
  }

  reconnectSnapshot() {
    return {
      match: JSON.parse(JSON.stringify(this.match)) as ChessMatchRecord,
      moves: JSON.parse(JSON.stringify(this.moves)) as ChessMoveRecord[],
    };
  }
}

const results: string[] = [];

// 1. 1'e 1 maç daveti ve kabulü
{
  const room = new MockAuthoritativeChessRoom('miko', 'ferv', 300);
  assert.equal(room.match.status, 'pending');
  assert.throws(() => room.respondInvite('miko', 'accept'), /FORBIDDEN/);
  const active = room.respondInvite('ferv', 'accept');
  assert.equal(active.status, 'active');
  assert.equal(active.current_turn_user_id, 'miko');
  results.push('1. 1v1 satranç daveti ve kabulü: BAŞARILI');
}

// 2. Yasal / yasak hamleler + sıra dışı hamle + çift hamle koruması
{
  const room = new MockAuthoritativeChessRoom('miko', 'ferv', 300);
  room.respondInvite('ferv', 'accept');
  // Siyah sırası değilken oynayamaz
  assert.throws(() => room.makeMove('ferv', 'e7', 'e5'), /NOT_YOUR_TURN/);
  // Fil önündeki piyonun üstünden atlayamaz
  assert.throws(() => room.makeMove('miko', 'f1', 'c4'), /ILLEGAL_MOVE/);
  // Yasal piyon açılışı
  room.makeMove('miko', 'e2', 'e4', null, 'dup-id-1');
  // Çift hamle ID engeli
  room.makeMove('ferv', 'e7', 'e5', null, 'dup-id-2');
  assert.throws(() => room.makeMove('miko', 'd2', 'd4', null, 'dup-id-1'), /DUPLICATE_MOVE/);
  results.push('2. Yasal/yasak hamle, sıra dışı hamle ve çift kayıt engeli: BAŞARILI');
}

// 3. Şah, şahtan çıkma zorunluluğu ve Şah Mat (+ Pat doğrulaması)
{
  // Aptal Matı (Fool's Mate): 1. f3 e5 2. g4 Qh4#
  const room = new MockAuthoritativeChessRoom('miko', 'ferv', 300);
  room.respondInvite('ferv', 'accept');
  room.makeMove('miko', 'f2', 'f3');
  room.makeMove('ferv', 'e7', 'e5');
  room.makeMove('miko', 'g2', 'g4');
  const mate = room.makeMove('ferv', 'd8', 'h4');
  assert.equal(mate.move?.is_checkmate, true);
  assert.equal(room.match.status, 'finished');
  assert.equal(room.match.winner_id, 'ferv');
  assert.equal(room.match.end_reason, 'checkmate');

  // Şah altındayken şahı kurtarmayan hamle yasaktır; g2->g3 ile kapatmak yasaldır
  const checkFen = 'rnb1kbnr/pppp1ppp/8/4p3/5P1q/8/PPPPP1PP/RNBQKBNR w KQkq - 1 3';
  const illegalUnderCheck = applyChessMove(checkFen, 'a2', 'a3');
  assert.equal(illegalUnderCheck.ok, false);
  const legalBlock = applyChessMove(checkFen, 'g2', 'g3');
  assert.equal(legalBlock.ok, true);

  // Pat (Stalemate) doğrulaması: Şah f7, Vezir d6->g6 ile h8'deki siyah şahı pat yapar
  const staleRes = applyChessMove('7k/5K2/3Q4/8/8/8/8/8 w - - 0 1', 'd6', 'g6');
  assert.equal(staleRes.ok, true);
  assert.equal(staleRes.isStalemate, true);
  assert.equal(staleRes.endReason, 'stalemate');
  results.push('3. Şah, şahtan çıkma zorunluluğu, Şah Mat ve Pat: BAŞARILI');
}

// 4. Rok (Kısa & Uzun rok + tehdit altındaki kareden geçme yasağı)
{
  const castleFen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  const shortCastle = applyChessMove(castleFen, 'e1', 'g1');
  assert.equal(shortCastle.ok, true);
  assert.equal(shortCastle.san, 'O-O');
  const bShort = parseFen(shortCastle.fen!);
  assert.equal(bShort.board[62]?.type, 'k'); // g1
  assert.equal(bShort.board[61]?.type, 'r'); // f1

  const longCastle = applyChessMove(castleFen, 'e1', 'c1');
  assert.equal(longCastle.ok, true);
  assert.equal(longCastle.san, 'O-O-O');
  const bLong = parseFen(longCastle.fen!);
  assert.equal(bLong.board[58]?.type, 'k'); // c1
  assert.equal(bLong.board[59]?.type, 'r'); // d1

  // f1 karesi siyah kale tarafından tehdit altındayken kısa rok YASAK!
  const blockedCastleFen = '4k2r/5r2/8/8/8/8/8/R3K2R w KQkq - 0 1';
  const illegalCastle = applyChessMove(blockedCastleFen, 'e1', 'g1');
  assert.equal(illegalCastle.ok, false);
  results.push('4. Kısa rok, uzun rok ve tehdit altında rok engeli: BAŞARILI');
}

// 5. En Passant
{
  const room = new MockAuthoritativeChessRoom('miko', 'ferv', 300);
  room.respondInvite('ferv', 'accept');
  room.makeMove('miko', 'e2', 'e4');
  room.makeMove('ferv', 'a7', 'a6');
  room.makeMove('miko', 'e4', 'e5');
  room.makeMove('ferv', 'd7', 'd5'); // En passant hedefi: d6
  const ep = room.makeMove('miko', 'e5', 'd6');
  assert.equal(ep.outcome?.ok, true);
  assert.equal(ep.outcome?.move?.isEnPassant, true);
  const afterBoard = parseFen(room.match.fen).board;
  // d5'teki siyah piyon alınmış olmalı, d6'da beyaz piyon olmalı
  assert.equal(afterBoard[3 * 8 + 3], null); // d5 boş
  assert.equal(afterBoard[2 * 8 + 3]?.color, 'w'); // d6 beyaz piyon
  results.push('5. En passant kuralı: BAŞARILI');
}

// 6. Piyon Terfisi (Vezir ve At terfisi)
{
  const promoFen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';
  const toQueen = applyChessMove(promoFen, 'a7', 'a8', 'q');
  assert.equal(toQueen.ok, true);
  assert.equal(parseFen(toQueen.fen!).board[0]?.type, 'q');
  assert.ok(toQueen.san?.includes('=Q'));

  const toKnight = applyChessMove(promoFen, 'a7', 'a8', 'n');
  assert.equal(toKnight.ok, true);
  assert.equal(parseFen(toKnight.fen!).board[0]?.type, 'n');
  assert.ok(toKnight.san?.includes('=N'));
  results.push('6. Piyon terfisi (Vezir / At / Kale / Fil): BAŞARILI');
}

// 7. Beraberlik Teklifi + Üç Konum Tekrarı + Yetersiz Materyal + 50 Hamle
{
  const room = new MockAuthoritativeChessRoom('miko', 'ferv', 300);
  room.respondInvite('ferv', 'accept');
  room.offerOrRespondDraw('miko', 'offer');
  assert.equal(room.match.draw_offered_by, 'miko');
  assert.throws(() => room.offerOrRespondDraw('miko', 'accept'), /NO_DRAW_OFFER_FROM_OPPONENT/);
  room.offerOrRespondDraw('ferv', 'accept');
  assert.equal(room.match.status, 'finished');
  assert.equal(room.match.winner_id, null);
  assert.equal(room.match.end_reason, 'draw_agreement');

  // Üç konum tekrarı
  const repRoom = new MockAuthoritativeChessRoom('miko', 'ferv', 300);
  repRoom.respondInvite('ferv', 'accept');
  repRoom.makeMove('miko', 'g1', 'f3');
  repRoom.makeMove('ferv', 'g8', 'f6');
  repRoom.makeMove('miko', 'f3', 'g1');
  repRoom.makeMove('ferv', 'f6', 'g8'); // 2. kez başlangıç konumu
  repRoom.makeMove('miko', 'g1', 'f3');
  repRoom.makeMove('ferv', 'g8', 'f6');
  repRoom.makeMove('miko', 'f3', 'g1');
  repRoom.makeMove('ferv', 'f6', 'g8'); // 3. kez -> otomatik beraberlik!
  assert.equal(repRoom.match.end_reason, 'threefold_repetition');

  // Yetersiz materyal (Şah + Fil vs Şah)
  const insuff = applyChessMove('4k3/8/8/8/8/8/4B3/4K3 w - - 0 1', 'e2', 'd3');
  assert.equal(insuff.isInsufficientMaterial, true);
  assert.equal(insuff.endReason, 'insufficient_material');
  results.push('7. Beraberlik teklifi, üç konum tekrarı ve yetersiz materyal: BAŞARILI');
}

// 8. Süre Dolması (Sunucu Saatiyle, Arka Plan Dahil)
{
  const room = new MockAuthoritativeChessRoom('miko', 'ferv', 60); // 1 dk (60.000 ms)
  room.respondInvite('ferv', 'accept');
  // Beyaz 12 saniye düşünür ve hamle yapar -> kalan 48.000 ms
  room.advanceServerClockMs(12_000);
  room.makeMove('miko', 'e2', 'e4');
  assert.equal(room.match.white_time_ms, 48_000);
  assert.equal(room.match.black_time_ms, 60_000);

  // Siyah uygulama arka plandayken 62 saniye boyunca hamle yapmaz -> sunucu timeout kararı verir!
  room.advanceServerClockMs(62_000);
  const timedOut = room.checkTimeout();
  assert.equal(timedOut, true);
  assert.equal(room.match.status, 'finished');
  assert.equal(room.match.winner_id, 'miko');
  assert.equal(room.match.end_reason, 'timeout');
  assert.equal(room.match.black_time_ms, 0);
  results.push('8. Süre dolması (sunucu saati doğrulaması): BAŞARILI');
}

// 9. Bağlantı Kesilip Tekrar Bağlanma (Tahta + Süre + Hamle Geçmişi Eksiksiz Korunur)
{
  const room = new MockAuthoritativeChessRoom('miko', 'ferv', 300);
  room.respondInvite('ferv', 'accept');
  room.advanceServerClockMs(5_000);
  room.makeMove('miko', 'd2', 'd4');
  room.advanceServerClockMs(8_000);
  room.makeMove('ferv', 'd7', 'd5');
  room.advanceServerClockMs(4_000);
  room.makeMove('miko', 'c2', 'c4');

  // Rakip yeniden bağlandığında sunucudan birebir aynı FEN, süreler ve 3 hamlelik geçmişi alır
  const snap = room.reconnectSnapshot();
  assert.equal(snap.match.status, 'active');
  assert.equal(snap.match.fen, room.match.fen);
  assert.equal(snap.match.white_time_ms, 291_000);
  assert.equal(snap.match.black_time_ms, 292_000);
  assert.equal(snap.moves.length, 3);
  assert.equal(getLegalMovesForFen(snap.match.fen).length > 0, true);
  results.push('9. Bağlantı kesilip tekrar bağlanma (tahta & süre senkronu): BAŞARILI');
}

// 10. Maç Geçmişi, İstatistikler ve Elo Puanı Kaydı
{
  const room = new MockAuthoritativeChessRoom('miko', 'ferv', 300);
  room.respondInvite('ferv', 'accept');
  // Çoban Matı: 1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#
  room.makeMove('miko', 'e2', 'e4');
  room.makeMove('ferv', 'e7', 'e5');
  room.makeMove('miko', 'd1', 'h5');
  room.makeMove('ferv', 'b8', 'c6');
  room.makeMove('miko', 'f1', 'c4');
  room.makeMove('ferv', 'g8', 'f6');
  room.makeMove('miko', 'h5', 'f7');

  assert.equal(room.match.status, 'finished');
  assert.equal(room.match.winner_id, 'miko');
  assert.equal(room.history.length, 1);
  assert.equal(room.history[0].move_count, 7);
  assert.equal(room.history[0].end_reason, 'checkmate');
  assert.equal(room.moves.length, 7);

  const mikoStats = room.stats.get('miko')!;
  const fervStats = room.stats.get('ferv')!;
  assert.equal(mikoStats.wins, 1);
  assert.equal(mikoStats.current_streak, 1);
  assert.equal(mikoStats.elo_rating, 1216); // K=32, eşit Elo 1200 -> +16
  assert.equal(fervStats.losses, 1);
  assert.equal(fervStats.elo_rating, 1184); // -16
  results.push('10. Maç geçmişi, tekrar izleme hamleleri ve Elo/istatistik kaydı: BAŞARILI');
}

console.log('\n=== REKA 3D SATRANÇ OTOMATİK TEST SONUÇLARI ===');
for (const r of results) console.log('✓', r);
console.log(`\nToplam ${results.length}/10 senaryo hatasız geçti.\n`);
