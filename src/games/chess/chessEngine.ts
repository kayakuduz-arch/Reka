import type {
  ChessColor,
  ChessEndReason,
  ChessMoveCandidate,
  ChessMoveOutcome,
  ChessParsedState,
  ChessPiece,
  ChessPieceType,
  ChessPromotionPiece,
} from './types';

export const INITIAL_CHESS_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export function oppositeColor(color: ChessColor): ChessColor {
  return color === 'w' ? 'b' : 'w';
}

/**
 * Kare adı ('a8'..'h1') <-> 0..63 dizin dönüşümü
 * row 0 = rank 8 (Siyah arka sıra), row 7 = rank 1 (Beyaz arka sıra)
 * col 0 = file a .. col 7 = file h
 */
export function squareToIndex(sq: string): number {
  if (!sq || sq.length !== 2) return -1;
  const col = sq.charCodeAt(0) - 97; // 'a' = 97
  const rank = Number(sq[1]);
  if (col < 0 || col > 7 || !Number.isInteger(rank) || rank < 1 || rank > 8) return -1;
  const row = 8 - rank;
  return row * 8 + col;
}

export function indexToSquare(idx: number): string {
  if (idx < 0 || idx > 63) return '';
  const row = Math.floor(idx / 8);
  const col = idx % 8;
  return `${FILES[col]}${8 - row}`;
}

export function indexToRowCol(idx: number): { row: number; col: number } {
  return { row: Math.floor(idx / 8), col: idx % 8 };
}

export function rowColToIndex(row: number, col: number): number {
  if (row < 0 || row > 7 || col < 0 || col > 7) return -1;
  return row * 8 + col;
}

export function parseFen(fen: string): ChessParsedState {
  const parts = (fen || INITIAL_CHESS_FEN).trim().split(/\s+/);
  const placement = parts[0] || INITIAL_CHESS_FEN.split(' ')[0];
  const turn: ChessColor = parts[1] === 'b' ? 'b' : 'w';
  const castlingStr = parts[2] || '-';
  const epStr = parts[3] && parts[3] !== '-' && squareToIndex(parts[3]) >= 0 ? parts[3] : null;
  const halfMoveClock = Math.max(0, Number.parseInt(parts[4] || '0', 10) || 0);
  const fullMoveNumber = Math.max(1, Number.parseInt(parts[5] || '1', 10) || 1);

  const board: Array<ChessPiece | null> = new Array(64).fill(null);
  const ranks = placement.split('/');
  for (let r = 0; r < 8 && r < ranks.length; r += 1) {
    let c = 0;
    for (const ch of ranks[r]) {
      if (ch >= '1' && ch <= '8') {
        c += Number(ch);
      } else {
        const lower = ch.toLowerCase() as ChessPieceType;
        if ('pnbrqk'.includes(lower) && c < 8) {
          board[r * 8 + c] = {
            color: ch === ch.toUpperCase() ? 'w' : 'b',
            type: lower,
          };
          c += 1;
        }
      }
    }
  }

  return {
    board,
    turn,
    castling: {
      wK: castlingStr.includes('K'),
      wQ: castlingStr.includes('Q'),
      bK: castlingStr.includes('k'),
      bQ: castlingStr.includes('q'),
    },
    enPassantSquare: epStr,
    halfMoveClock,
    fullMoveNumber,
  };
}

export function serializeFen(state: ChessParsedState): string {
  const rankStrings: string[] = [];
  for (let r = 0; r < 8; r += 1) {
    let rowStr = '';
    let empty = 0;
    for (let c = 0; c < 8; c += 1) {
      const p = state.board[r * 8 + c];
      if (!p) {
        empty += 1;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += p.color === 'w' ? p.type.toUpperCase() : p.type;
      }
    }
    if (empty > 0) rowStr += String(empty);
    rankStrings.push(rowStr);
  }

  const castling =
    `${state.castling.wK ? 'K' : ''}${state.castling.wQ ? 'Q' : ''}${state.castling.bK ? 'k' : ''}${state.castling.bQ ? 'q' : ''}` ||
    '-';

  return `${rankStrings.join('/')} ${state.turn} ${castling} ${state.enPassantSquare || '-'} ${state.halfMoveClock} ${state.fullMoveNumber}`;
}

/** Üç konum tekrarı anahtarı (ilk 4 FEN alanı: taşlar + sıra + rok hakları + en passant) */
export function getPositionKeyFromFen(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

export function findKingIndex(board: ReadonlyArray<ChessPiece | null>, color: ChessColor): number {
  for (let i = 0; i < 64; i += 1) {
    const p = board[i];
    if (p && p.color === color && p.type === 'k') return i;
  }
  return -1;
}

export function isSquareAttackedBy(
  board: ReadonlyArray<ChessPiece | null>,
  targetIdx: number,
  byColor: ChessColor
): boolean {
  const { row, col } = indexToRowCol(targetIdx);

  // 1) Piyon saldırıları
  const pawnSourceRow = byColor === 'w' ? row + 1 : row - 1;
  if (pawnSourceRow >= 0 && pawnSourceRow <= 7) {
    for (const dc of [-1, 1]) {
      const c = col + dc;
      if (c >= 0 && c <= 7) {
        const p = board[pawnSourceRow * 8 + c];
        if (p && p.color === byColor && p.type === 'p') return true;
      }
    }
  }

  // 2) At saldırıları
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const idx = rowColToIndex(row + dr, col + dc);
    if (idx >= 0) {
      const p = board[idx];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // 3) Şah saldırıları
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const idx = rowColToIndex(row + dr, col + dc);
      if (idx >= 0) {
        const p = board[idx];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }

  // 4) Kale / Vezir düz hatları
  const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of orthoDirs) {
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r <= 7 && c >= 0 && c <= 7) {
      const p = board[r * 8 + c];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // 5) Fil / Vezir çapraz hatları
  const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diagDirs) {
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r <= 7 && c >= 0 && c <= 7) {
      const p = board[r * 8 + c];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

export function isKingInCheck(board: ReadonlyArray<ChessPiece | null>, color: ChessColor): boolean {
  const kingIdx = findKingIndex(board, color);
  if (kingIdx < 0) return false;
  return isSquareAttackedBy(board, kingIdx, oppositeColor(color));
}

function applyRawMoveToBoard(
  board: ReadonlyArray<ChessPiece | null>,
  move: ChessMoveCandidate
): Array<ChessPiece | null> {
  const next = board.slice();
  const fromIdx = squareToIndex(move.from);
  const toIdx = squareToIndex(move.to);
  const moving = next[fromIdx];
  if (!moving) return next;

  next[fromIdx] = null;

  if (move.isEnPassant) {
    const { col: toCol } = indexToRowCol(toIdx);
    const { row: fromRow } = indexToRowCol(fromIdx);
    next[fromRow * 8 + toCol] = null;
  }

  if (move.isCastleKingSide) {
    const rankRow = move.color === 'w' ? 7 : 0;
    next[rankRow * 8 + 7] = null;
    next[rankRow * 8 + 5] = { color: move.color, type: 'r' };
  } else if (move.isCastleQueenSide) {
    const rankRow = move.color === 'w' ? 7 : 0;
    next[rankRow * 8 + 0] = null;
    next[rankRow * 8 + 3] = { color: move.color, type: 'r' };
  }

  next[toIdx] = {
    color: moving.color,
    type: move.promotion || moving.type,
  };

  return next;
}

function generatePseudoLegalMovesFromSquare(
  state: ChessParsedState,
  fromIdx: number
): ChessMoveCandidate[] {
  const piece = state.board[fromIdx];
  if (!piece || piece.color !== state.turn) return [];

  const { row, col } = indexToRowCol(fromIdx);
  const fromSq = indexToSquare(fromIdx);
  const enemy = oppositeColor(piece.color);
  const moves: ChessMoveCandidate[] = [];

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRow = piece.color === 'w' ? 6 : 1;
    const promoRow = piece.color === 'w' ? 0 : 7;

    const pushPawn = (toIdx: number, captured: ChessPieceType | null, isEnPassant = false) => {
      const toSq = indexToSquare(toIdx);
      const { row: tr } = indexToRowCol(toIdx);
      if (tr === promoRow) {
        const promos: ChessPromotionPiece[] = ['q', 'r', 'b', 'n'];
        for (const pr of promos) {
          moves.push({
            from: fromSq,
            to: toSq,
            piece: 'p',
            color: piece.color,
            captured,
            promotion: pr,
            isEnPassant,
          });
        }
      } else {
        moves.push({
          from: fromSq,
          to: toSq,
          piece: 'p',
          color: piece.color,
          captured,
          isEnPassant,
        });
      }
    };

    // 1 kare ileri
    const oneStep = rowColToIndex(row + dir, col);
    if (oneStep >= 0 && !state.board[oneStep]) {
      pushPawn(oneStep, null);
      // Başlangıç sırasından 2 kare ileri
      if (row === startRow) {
        const twoStep = rowColToIndex(row + dir * 2, col);
        if (twoStep >= 0 && !state.board[twoStep]) {
          pushPawn(twoStep, null);
        }
      }
    }

    // Çapraz yeme + En Passant
    const epIdx = state.enPassantSquare ? squareToIndex(state.enPassantSquare) : -1;
    for (const dc of [-1, 1]) {
      const diagIdx = rowColToIndex(row + dir, col + dc);
      if (diagIdx < 0) continue;
      const target = state.board[diagIdx];
      if (target && target.color === enemy) {
        pushPawn(diagIdx, target.type);
      } else if (diagIdx === epIdx) {
        const epVictim = state.board[row * 8 + (col + dc)];
        if (epVictim && epVictim.color === enemy && epVictim.type === 'p') {
          pushPawn(diagIdx, 'p', true);
        }
      }
    }
  } else if (piece.type === 'n') {
    const offsets = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1],
    ];
    for (const [dr, dc] of offsets) {
      const toIdx = rowColToIndex(row + dr, col + dc);
      if (toIdx < 0) continue;
      const t = state.board[toIdx];
      if (!t || t.color === enemy) {
        moves.push({
          from: fromSq,
          to: indexToSquare(toIdx),
          piece: 'n',
          color: piece.color,
          captured: t ? t.type : null,
        });
      }
    }
  } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
    const dirs: Array<[number, number]> = [];
    if (piece.type === 'b' || piece.type === 'q') {
      dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    }
    if (piece.type === 'r' || piece.type === 'q') {
      dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    }
    for (const [dr, dc] of dirs) {
      let r = row + dr;
      let c = col + dc;
      while (r >= 0 && r <= 7 && c >= 0 && c <= 7) {
        const toIdx = r * 8 + c;
        const t = state.board[toIdx];
        if (!t) {
          moves.push({
            from: fromSq,
            to: indexToSquare(toIdx),
            piece: piece.type,
            color: piece.color,
            captured: null,
          });
        } else {
          if (t.color === enemy) {
            moves.push({
              from: fromSq,
              to: indexToSquare(toIdx),
              piece: piece.type,
              color: piece.color,
              captured: t.type,
            });
          }
          break;
        }
        r += dr;
        c += dc;
      }
    }
  } else if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const toIdx = rowColToIndex(row + dr, col + dc);
        if (toIdx < 0) continue;
        const t = state.board[toIdx];
        if (!t || t.color === enemy) {
          moves.push({
            from: fromSq,
            to: indexToSquare(toIdx),
            piece: 'k',
            color: piece.color,
            captured: t ? t.type : null,
          });
        }
      }
    }

    // ROK (Kısa Rok O-O & Uzun Rok O-O-O)
    const homeRow = piece.color === 'w' ? 7 : 0;
    const kingHomeIdx = homeRow * 8 + 4;
    if (fromIdx === kingHomeIdx && !isSquareAttackedBy(state.board, kingHomeIdx, enemy)) {
      const canK = piece.color === 'w' ? state.castling.wK : state.castling.bK;
      const canQ = piece.color === 'w' ? state.castling.wQ : state.castling.bQ;

      // Kısa rok: f & g boş ve saldırı altında değil, h kalesi yerinde
      const rookK = state.board[homeRow * 8 + 7];
      if (
        canK &&
        rookK &&
        rookK.color === piece.color &&
        rookK.type === 'r' &&
        !state.board[homeRow * 8 + 5] &&
        !state.board[homeRow * 8 + 6] &&
        !isSquareAttackedBy(state.board, homeRow * 8 + 5, enemy) &&
        !isSquareAttackedBy(state.board, homeRow * 8 + 6, enemy)
      ) {
        moves.push({
          from: fromSq,
          to: indexToSquare(homeRow * 8 + 6),
          piece: 'k',
          color: piece.color,
          captured: null,
          isCastleKingSide: true,
        });
      }

      // Uzun rok: b, c, d boş; d & c saldırı altında değil, a kalesi yerinde
      const rookQ = state.board[homeRow * 8 + 0];
      if (
        canQ &&
        rookQ &&
        rookQ.color === piece.color &&
        rookQ.type === 'r' &&
        !state.board[homeRow * 8 + 1] &&
        !state.board[homeRow * 8 + 2] &&
        !state.board[homeRow * 8 + 3] &&
        !isSquareAttackedBy(state.board, homeRow * 8 + 3, enemy) &&
        !isSquareAttackedBy(state.board, homeRow * 8 + 2, enemy)
      ) {
        moves.push({
          from: fromSq,
          to: indexToSquare(homeRow * 8 + 2),
          piece: 'k',
          color: piece.color,
          captured: null,
          isCastleQueenSide: true,
        });
      }
    }
  }

  return moves;
}

/**
 * Şah çekmeden çıkma kuralı dahil TÜM yasal hamleleri üretir.
 */
export function getLegalMovesForFen(fen: string, fromSquare?: string): ChessMoveCandidate[] {
  const state = parseFen(fen);
  const candidates: ChessMoveCandidate[] = [];

  if (fromSquare) {
    const idx = squareToIndex(fromSquare);
    if (idx < 0) return [];
    candidates.push(...generatePseudoLegalMovesFromSquare(state, idx));
  } else {
    for (let i = 0; i < 64; i += 1) {
      const p = state.board[i];
      if (p && p.color === state.turn) {
        candidates.push(...generatePseudoLegalMovesFromSquare(state, i));
      }
    }
  }

  // Kendi şahını şah altında bırakan hamleleri kesin olarak ele!
  return candidates.filter((m) => {
    const afterBoard = applyRawMoveToBoard(state.board, m);
    return !isKingInCheck(afterBoard, state.turn);
  });
}

/** Yetersiz materyal (FIDE): Ş+Ş, Ş+F vs Ş, Ş+A vs Ş, aynı renkli karelerde Ş+F vs Ş+F */
export function isInsufficientMaterial(board: ReadonlyArray<ChessPiece | null>): boolean {
  const minors: Array<{ color: ChessColor; type: 'b' | 'n'; squareColor: number }> = [];
  for (let i = 0; i < 64; i += 1) {
    const p = board[i];
    if (!p || p.type === 'k') continue;
    if (p.type === 'p' || p.type === 'r' || p.type === 'q') return false;
    const { row, col } = indexToRowCol(i);
    minors.push({ color: p.color, type: p.type, squareColor: (row + col) % 2 });
  }
  if (minors.length <= 1) return true;
  if (minors.length === 2 && minors[0].type === 'b' && minors[1].type === 'b') {
    if (minors[0].color !== minors[1].color && minors[0].squareColor === minors[1].squareColor) {
      return true;
    }
  }
  return false;
}

function buildSanNotation(
  move: ChessMoveCandidate,
  allLegalMoves: ChessMoveCandidate[],
  givesCheck: boolean,
  givesMate: boolean
): string {
  const suffix = givesMate ? '#' : givesCheck ? '+' : '';
  if (move.isCastleKingSide) return `O-O${suffix}`;
  if (move.isCastleQueenSide) return `O-O-O${suffix}`;

  const pieceLetter = move.piece === 'p' ? '' : move.piece.toUpperCase();
  const isCapture = Boolean(move.captured || move.isEnPassant);
  let disambig = '';

  if (move.piece !== 'p') {
    const others = allLegalMoves.filter(
      (m) => m.piece === move.piece && m.to === move.to && m.from !== move.from
    );
    if (others.length > 0) {
      const sameFile = others.some((m) => m.from[0] === move.from[0]);
      const sameRank = others.some((m) => m.from[1] === move.from[1]);
      if (!sameFile) disambig = move.from[0];
      else if (!sameRank) disambig = move.from[1];
      else disambig = move.from;
    }
  } else if (isCapture) {
    disambig = move.from[0];
  }

  const promoPart = move.promotion ? `=${move.promotion.toUpperCase()}` : '';
  return `${pieceLetter}${disambig}${isCapture ? 'x' : ''}${move.to}${promoPart}${suffix}`;
}

/**
 * Hamleyi eksiksiz kurallarla uygular ve yeni FEN + şah/mat/pat/beraberlik durumunu döner.
 */
export function applyChessMove(
  fen: string,
  fromSquare: string,
  toSquare: string,
  promotion?: ChessPromotionPiece | null,
  previousPositionCounts?: Record<string, number>
): ChessMoveOutcome {
  const state = parseFen(fen);
  const fromIdx = squareToIndex(fromSquare);
  const toIdx = squareToIndex(toSquare);

  if (fromIdx < 0 || toIdx < 0) {
    return { ok: false, error: 'Geçersiz kare seçimi.' };
  }

  const piece = state.board[fromIdx];
  if (!piece) {
    return { ok: false, error: 'Başlangıç karesinde taş bulunmuyor.' };
  }
  if (piece.color !== state.turn) {
    return { ok: false, error: 'Şu an hamle sırası bu renkte değil.' };
  }

  const allLegal = getLegalMovesForFen(fen);
  const matching = allLegal.filter((m) => m.from === fromSquare && m.to === toSquare);
  if (matching.length === 0) {
    const inCheck = isKingInCheck(state.board, state.turn);
    return {
      ok: false,
      error: inCheck
        ? 'Şah altındasın! Yalnızca şahı koruyan yasal bir hamle yapabilirsin.'
        : 'Bu taş seçilen kareye yasal olarak hareket edemez.',
    };
  }

  const needsPromo = matching.some((m) => Boolean(m.promotion));
  const chosenPromo: ChessPromotionPiece | null = needsPromo ? promotion || 'q' : null;
  const move = needsPromo
    ? matching.find((m) => m.promotion === chosenPromo) || matching[0]
    : matching[0];

  const nextBoard = applyRawMoveToBoard(state.board, move);
  const nextTurn = oppositeColor(state.turn);

  // Rok haklarını güncelle
  const nextCastling = { ...state.castling };
  if (move.piece === 'k') {
    if (state.turn === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (fromSquare === 'a1' || toSquare === 'a1') nextCastling.wQ = false;
  if (fromSquare === 'h1' || toSquare === 'h1') nextCastling.wK = false;
  if (fromSquare === 'a8' || toSquare === 'a8') nextCastling.bQ = false;
  if (fromSquare === 'h8' || toSquare === 'h8') nextCastling.bK = false;

  // En passant hedef karesi (piyon 2 kare ilerlediyse aradaki kare)
  let nextEp: string | null = null;
  if (move.piece === 'p') {
    const { row: fr, col: fc } = indexToRowCol(fromIdx);
    const { row: tr } = indexToRowCol(toIdx);
    if (Math.abs(tr - fr) === 2) {
      nextEp = indexToSquare(((fr + tr) / 2) * 8 + fc);
    }
  }

  const nextHalfMove =
    move.piece === 'p' || move.captured || move.isEnPassant ? 0 : state.halfMoveClock + 1;
  const nextFullMove = state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;

  const nextState: ChessParsedState = {
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassantSquare: nextEp,
    halfMoveClock: nextHalfMove,
    fullMoveNumber: nextFullMove,
  };

  const nextFen = serializeFen(nextState);
  const posKey = getPositionKeyFromFen(nextFen);

  const oppInCheck = isKingInCheck(nextBoard, nextTurn);
  const oppLegalMoves = getLegalMovesForFen(nextFen);
  const isCheckmate = oppInCheck && oppLegalMoves.length === 0;
  const isStalemate = !oppInCheck && oppLegalMoves.length === 0;
  const insufficient = isInsufficientMaterial(nextBoard);
  const fiftyMove = nextHalfMove >= 100; // 50 tam hamle = 100 yarım hamle
  const prevCount = previousPositionCounts ? previousPositionCounts[posKey] || 0 : 0;
  const threefold = prevCount + 1 >= 3;

  const san = buildSanNotation(move, allLegal, oppInCheck, isCheckmate);

  let endReason: ChessEndReason | null = null;
  let winnerColor: ChessColor | null = null;
  if (isCheckmate) {
    endReason = 'checkmate';
    winnerColor = state.turn;
  } else if (isStalemate) {
    endReason = 'stalemate';
  } else if (insufficient) {
    endReason = 'insufficient_material';
  } else if (fiftyMove) {
    endReason = 'fifty_move_rule';
  } else if (threefold) {
    endReason = 'threefold_repetition';
  }

  return {
    ok: true,
    move: { ...move, san },
    san,
    fen: nextFen,
    positionKey: posKey,
    isCheck: oppInCheck,
    isCheckmate,
    isStalemate,
    isInsufficientMaterial: insufficient,
    isFiftyMoveRule: fiftyMove,
    isThreefoldRepetition: threefold,
    endReason,
    winnerColor,
  };
}

export function isPromotionMove(fen: string, fromSquare: string, toSquare: string): boolean {
  const legal = getLegalMovesForFen(fen, fromSquare);
  return legal.some((m) => m.to === toSquare && Boolean(m.promotion));
}

export function formatChessEndReason(reason: ChessEndReason | null): string {
  switch (reason) {
    case 'checkmate':
      return 'Şah mat';
    case 'timeout':
      return 'Süre dolması';
    case 'draw_agreement':
      return 'Anlaşmalı beraberlik';
    case 'stalemate':
      return 'Pat (Beraberlik)';
    case 'threefold_repetition':
      return 'Üç konum tekrarı (Beraberlik)';
    case 'fifty_move_rule':
      return '50 hamle kuralı (Beraberlik)';
    case 'insufficient_material':
      return 'Yetersiz materyal (Beraberlik)';
    case 'resignation':
      return 'Teslim olma';
    case 'opponent_disconnected':
      return 'Rakibin bağlantı süresi doldu';
    default:
      return 'Maç tamamlandı';
  }
}

export function formatChessClockMs(ms: number, unlimited = false): string {
  if (unlimited) return '∞';
  const clamped = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
