import { useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import {
  BAR_POINT,
  BEAR_OFF_POINT,
  computePipCount,
  formatPointLabel,
  getTargetMoveChains,
  type BackgammonMoveChain,
} from './backgammonEngine';
import type {
  BackgammonBoardState,
  BackgammonLastMove,
  BackgammonMoveOption,
  BackgammonPlayerKey,
} from './types';

export interface BackgammonMoveAnimation {
  key: string;
  player: BackgammonPlayerKey;
  from: number;
  to: number;
  hit: boolean;
}

interface BackgammonBoardProps {
  board: BackgammonBoardState;
  perspective: BackgammonPlayerKey;
  canInteract: boolean;
  canRoll: boolean;
  activePlayer: BackgammonPlayerKey;
  legalMoves: BackgammonMoveOption[];
  selectedFrom: number | null;
  preferredDie: number | null;
  lastMove: BackgammonLastMove | null;
  dice: number[];
  remainingDice: number[];
  rollingAnim: boolean;
  diceSwapAnim: number;
  animatingMove: BackgammonMoveAnimation | null;
  shakeKey: number;
  showPointNumbers?: boolean;
  cubeValue?: number;
  onSelectFrom: (from: number | null) => void;
  onCommitChain: (chain: BackgammonMoveChain) => void;
  onQuickMove: (from: number) => void;
  onInvalidAttempt: (from: number, to: number) => void;
  onRollDice?: () => void;
  onSwapDice?: () => void;
}

// Yüksek çözünürlüklü klasik ahşap tavla koordinat sistemi (1120 x 720)
const VB_W = 1120;
const VB_H = 720;

// Dış çerçeve & Yan bölmeler
const LEFT_BAY_X = 28;
const LEFT_BAY_W = 78;
const LEFT_X0 = 122;
const PT_W = 67; // 6 * 67 = 402 -> 122..524
const BAR_X = 524;
const BAR_W = 72; // 524..596 (merkez = 560)
const RIGHT_X0 = 596; // 6 * 67 = 402 -> 596..998
const TRAY_X = 1014;
const TRAY_W = 78; // 1014..1092

const TOP_BASE_Y = 30;
const TOP_TIP_Y = 308;
const BOT_BASE_Y = 690;
const BOT_TIP_Y = 412;

const CHECKER_R = 28;
const CHECKER_STEP = 53.5;
const MAX_VISIBLE_STACK = 5;

interface PointGeometry {
  point: number;
  isTop: boolean;
  colIndex: number; // 0..11
  x: number;
  cx: number;
}

function getPointGeometries(perspective: BackgammonPlayerKey): PointGeometry[] {
  const topLeft = perspective === 'p1' ? [13, 14, 15, 16, 17, 18] : [12, 11, 10, 9, 8, 7];
  const topRight = perspective === 'p1' ? [19, 20, 21, 22, 23, 24] : [6, 5, 4, 3, 2, 1];
  const botLeft = perspective === 'p1' ? [12, 11, 10, 9, 8, 7] : [13, 14, 15, 16, 17, 18];
  const botRight = perspective === 'p1' ? [6, 5, 4, 3, 2, 1] : [19, 20, 21, 22, 23, 24];

  const list: PointGeometry[] = [];
  topLeft.forEach((pt, idx) => {
    const x = LEFT_X0 + idx * PT_W;
    list.push({ point: pt, isTop: true, colIndex: idx, x, cx: x + PT_W / 2 });
  });
  topRight.forEach((pt, idx) => {
    const x = RIGHT_X0 + idx * PT_W;
    list.push({ point: pt, isTop: true, colIndex: 6 + idx, x, cx: x + PT_W / 2 });
  });
  botLeft.forEach((pt, idx) => {
    const x = LEFT_X0 + idx * PT_W;
    list.push({ point: pt, isTop: false, colIndex: idx, x, cx: x + PT_W / 2 });
  });
  botRight.forEach((pt, idx) => {
    const x = RIGHT_X0 + idx * PT_W;
    list.push({ point: pt, isTop: false, colIndex: 6 + idx, x, cx: x + PT_W / 2 });
  });
  return list;
}

function getStackY(isTop: boolean, idx: number): number {
  const clamped = Math.min(idx, MAX_VISIBLE_STACK - 1);
  return isTop
    ? TOP_BASE_Y + CHECKER_R + 5 + clamped * CHECKER_STEP
    : BOT_BASE_Y - CHECKER_R - 5 - clamped * CHECKER_STEP;
}

function getZoneAnchor(
  zone: number,
  player: BackgammonPlayerKey,
  perspective: BackgammonPlayerKey,
  geoMap: Map<number, PointGeometry>
): { x: number; y: number } {
  const isMine = player === perspective;
  if (zone === BAR_POINT) {
    return { x: BAR_X + BAR_W / 2, y: isMine ? 468 : 252 };
  }
  if (zone === BEAR_OFF_POINT) {
    return { x: TRAY_X + TRAY_W / 2, y: isMine ? 570 : 150 };
  }
  const g = geoMap.get(zone);
  if (!g) return { x: VB_W / 2, y: VB_H / 2 };
  return { x: g.cx, y: g.isTop ? TOP_BASE_Y + 78 : BOT_BASE_Y - 78 };
}

/**
 * Ahşap yüzeyin ortasındaki klasik yakma/kakma süsleme (kilit taşı & yaprak madalyon)
 */
function CenterFiligreeSvg({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g transform={`translate(${cx}, ${cy})`} opacity={0.62} style={{ pointerEvents: 'none' }}>
      {/* Sol ve sağ zarif kavisli yaprak okları */}
      <path
        d="M -154 0 C -112 -7 -78 -24 -44 -34 C -68 -12 -68 12 -44 34 C -78 24 -112 7 -154 0 Z"
        fill="none"
        stroke="#8d4111"
        strokeWidth={2}
      />
      <path
        d="M -140 0 C -106 -3 -78 -14 -54 -22 M -140 0 C -106 3 -78 14 -54 22"
        fill="none"
        stroke="#9f4d18"
        strokeWidth={1.3}
      />
      <path
        d="M 154 0 C 112 -7 78 -24 44 -34 C 68 -12 68 12 44 34 C 78 24 112 7 154 0 Z"
        fill="none"
        stroke="#8d4111"
        strokeWidth={2}
      />
      <path
        d="M 140 0 C 106 -3 78 -14 54 -22 M 140 0 C 106 3 78 14 54 22"
        fill="none"
        stroke="#9f4d18"
        strokeWidth={1.3}
      />
      {/* Merkez daire madalyonu */}
      <circle cx={0} cy={0} r={34} fill="rgba(163, 78, 22, 0.1)" stroke="#8d4111" strokeWidth={2} />
      <circle cx={0} cy={0} r={27} fill="none" stroke="#9f4d18" strokeWidth={1.2} />
      {/* İç kıvrımlı anahtar / lale motifi */}
      <path
        d="M 0 -20 C 11 -20 16 -10 12 -1 C 9 4 6 6 9 14 C 11 19 6 22 0 22 C -6 22 -11 19 -9 14 C -6 6 -9 4 -12 -1 C -16 -10 -11 -20 0 -20 Z"
        fill="rgba(150, 68, 17, 0.12)"
        stroke="#8d4111"
        strokeWidth={1.8}
      />
      <circle cx={0} cy={-7} r={5} fill="none" stroke="#8d4111" strokeWidth={1.5} />
    </g>
  );
}

/**
 * 4 köşeli ışıltı yıldızı (ahşap kenar ve menteşedeki altın parlamalar)
 */
function SparkleStarSvg({ x, y, size = 18 }: { x: number; y: number; size?: number }) {
  const s = size;
  const i = size * 0.16;
  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }} opacity={0.9}>
      <circle cx={0} cy={0} r={s * 0.42} fill="rgba(255, 236, 170, 0.36)" />
      <path
        d={`M 0 ${-s} Q ${i} ${-i} ${s} 0 Q ${i} ${i} 0 ${s} Q ${-i} ${i} ${-s} 0 Q ${-i} ${-i} 0 ${-s} Z`}
        fill="#fffdf5"
      />
    </g>
  );
}

/**
 * Menteşe (pirinç/altın kakma detaylı orta katlama menteşesi)
 */
function BrassHingeSvg({ cx, cy, height = 74 }: { cx: number; cy: number; height?: number }) {
  const w = 32;
  const x = cx - w / 2;
  const y = cy - height / 2;
  return (
    <g style={{ pointerEvents: 'none' }}>
      {/* Menteşe gölgesi */}
      <rect x={x + 2} y={y + 3} width={w} height={height} rx={3} fill="rgba(18, 6, 2, 0.55)" />
      {/* Sol ve sağ pirinç kanat */}
      <rect
        x={x}
        y={y}
        width={w}
        height={height}
        rx={3}
        fill="url(#tvBrassHingeGrad)"
        stroke="#63401c"
        strokeWidth={1.3}
      />
      {/* Orta mil pimi */}
      <rect
        x={cx - 4.5}
        y={y - 2}
        width={9}
        height={height + 4}
        rx={4}
        fill="url(#tvBrassPinGrad)"
        stroke="#573514"
        strokeWidth={1}
      />
      {/* Mil boğumları */}
      <line x1={cx - 4} y1={y + height * 0.28} x2={cx + 4} y2={y + height * 0.28} stroke="#63401c" strokeWidth={1.2} />
      <line x1={cx - 4} y1={y + height * 0.72} x2={cx + 4} y2={y + height * 0.72} stroke="#63401c" strokeWidth={1.2} />
      {/* 4 vida başı */}
      {[
        [x + 6.5, y + 12],
        [x + w - 6.5, y + 12],
        [x + 6.5, y + height - 12],
        [x + w - 6.5, y + height - 12],
      ].map(([sx, sy], idx) => (
        <g key={idx}>
          <circle cx={sx} cy={sy} r={2.8} fill="#7d5628" stroke="#fff3c9" strokeWidth={0.7} />
          <line x1={sx - 1.6} y1={sy - 1} x2={sx + 1.6} y2={sy + 1} stroke="#3c2208" strokeWidth={0.9} />
        </g>
      ))}
    </g>
  );
}

/**
 * Tahta üzerindeki 3D perspektifli, eğimli, parlak zar
 */
function BoardDie3DSvg({
  value,
  cx,
  cy,
  size = 54,
  angle = -12,
  used = false,
  rolling = false,
  highlight = false,
}: {
  value: number;
  cx: number;
  cy: number;
  size?: number;
  angle?: number;
  used?: boolean;
  rolling?: boolean;
  highlight?: boolean;
}) {
  const half = size / 2;
  const r = size * 0.088;
  const q1 = -size * 0.25;
  const q2 = 0;
  const q3 = size * 0.25;

  const pipCoords: Record<number, Array<[number, number]>> = {
    1: [[q2, q2]],
    2: [
      [q1, q1],
      [q3, q3],
    ],
    3: [
      [q1, q1],
      [q2, q2],
      [q3, q3],
    ],
    4: [
      [q1, q1],
      [q3, q1],
      [q1, q3],
      [q3, q3],
    ],
    5: [
      [q1, q1],
      [q3, q1],
      [q2, q2],
      [q1, q3],
      [q3, q3],
    ],
    6: [
      [q1, q1],
      [q3, q1],
      [q1, q2],
      [q3, q2],
      [q1, q3],
      [q3, q3],
    ],
  };

  const pips = pipCoords[value] || [];

  return (
    <g
      transform={`translate(${cx}, ${cy})`}
      opacity={used ? 0.42 : 1}
      className={rolling ? 'reka-bg-dice-rolling' : undefined}
    >
      <g transform={`rotate(${angle})`}>
        {/* Yumuşak ahşap gölgesi */}
        <rect
          x={-half + 4}
          y={-half + 10}
          width={size}
          height={size}
          rx={11}
          fill="rgba(22, 8, 2, 0.46)"
        />
        {/* 3D yan/alt gövde (kalınlık hissi) */}
        <rect
          x={-half}
          y={-half + 7}
          width={size}
          height={size}
          rx={11}
          fill="url(#tvDieSideGrad)"
          stroke="#19282c"
          strokeWidth={1.6}
        />
        {/* Üst parlak inci-buz zar yüzeyi (Android WebView uyumlu sağlam taban + parıltı) */}
        <rect
          x={-half}
          y={-half}
          width={size}
          height={size}
          rx={10}
          fill={used ? '#cfd8dc' : '#f7fcfc'}
          stroke={highlight ? '#72ff8e' : '#355056'}
          strokeWidth={highlight ? 2.4 : 1.5}
        />
        {!used && (
          <rect
            x={-half + 1.5}
            y={-half + 1.5}
            width={size - 3}
            height={size - 3}
            rx={8.5}
            fill="url(#tvDieFaceGrad)"
            opacity={0.78}
          />
        )}
        {/* İç parlama çerçevesi */}
        <rect
          x={-half + 3}
          y={-half + 3}
          width={size - 6}
          height={size - 6}
          rx={8}
          fill="none"
          stroke="rgba(255, 255, 255, 0.72)"
          strokeWidth={1.2}
        />
        {/* Zar noktaları (pips) */}
        {pips.map(([px, py], i) => (
          <g key={i}>
            <circle cx={px} cy={py + 0.9} r={r} fill="rgba(255, 255, 255, 0.65)" />
            <circle cx={px} cy={py} r={r} fill={value === 1 ? '#8b1e24' : '#132026'} />
          </g>
        ))}
      </g>
    </g>
  );
}

/**
 * Klasik parlak 3D Tavla Pulu (Saf Beyaz vs Siyah) + Oynanabilir Parlak Yeşil Vurgu.
 * Android WebView / Skia GPU'da radialGradient kararma hatasını tamamen önlemek için
 * doğrudan yüksek kontrastlı katmanlı solid vektör dolguları kullanılır.
 */
function CheckerSvg({
  cx,
  cy,
  owner,
  selected,
  movableGlow,
  countBadge,
  isGhost,
}: {
  cx: number;
  cy: number;
  owner: BackgammonPlayerKey;
  selected?: boolean;
  movableGlow?: boolean;
  countBadge?: number | null;
  isGhost?: boolean;
}) {
  const isLight = owner === 'p1';
  const liftY = selected ? -6 : 0;

  // 3D alt kenar kalınlığı, ana disk ve iç parlak yüz renkleri
  const rimFill = movableGlow ? '#15803d' : isLight ? '#bfb7ab' : '#050608';
  const bodyFill = movableGlow ? '#36d658' : isLight ? '#f4f2ec' : '#14171d';
  const outerStroke = movableGlow ? '#e6ffea' : isLight ? '#4f463d' : '#eef3f9';
  const innerFaceFill = movableGlow ? '#74f784' : isLight ? '#ffffff' : '#232831';
  const centerDishFill = movableGlow ? '#52e86d' : isLight ? '#ffffff' : '#12151b';
  const outerGrooveStroke = movableGlow ? '#d9ffde' : isLight ? '#cfc7bc' : '#586374';
  const innerGrooveStroke = movableGlow ? '#15803d' : isLight ? '#ffffff' : '#080a0d';
  const specularFill = movableGlow
    ? 'rgba(255, 255, 255, 0.52)'
    : isLight
      ? 'rgba(255, 255, 255, 0.92)'
      : 'rgba(255, 255, 255, 0.24)';

  const textFill = movableGlow ? '#063312' : isLight ? '#1c2229' : '#ffffff';

  return (
    <g
      transform={`translate(${cx}, ${cy + liftY})`}
      style={{ pointerEvents: 'none' }}
      opacity={isGhost ? 0.94 : 1}
    >
      {/* Oynanabilir yeşil aura (görseldeki neon yeşil parlama!) */}
      {movableGlow && (
        <circle
          cx={0}
          cy={0}
          r={CHECKER_R + 5.5}
          fill="rgba(74, 245, 118, 0.34)"
          className="reka-tavla-green-pulse"
        />
      )}

      {/* Seçili taş altın/beyaz halo */}
      {selected && (
        <circle
          cx={0}
          cy={0}
          r={CHECKER_R + 7}
          fill="rgba(255, 232, 125, 0.34)"
          stroke="#ffe98a"
          strokeWidth={3.2}
        />
      )}

      {/* 3D alt gölge */}
      <ellipse
        cx={1.5}
        cy={selected ? 8.5 : 4.2}
        rx={CHECKER_R}
        ry={CHECKER_R * 0.95}
        fill="rgba(16, 6, 2, 0.5)"
      />

      {/* Pul kenar kalınlığı (3D rim) */}
      <circle cx={0} cy={2.4} r={CHECKER_R} fill={rimFill} />

      {/* Ana pul diski */}
      <circle cx={0} cy={0} r={CHECKER_R} fill={bodyFill} stroke={outerStroke} strokeWidth={2.3} />

      {/* Parlak üst yüzey katmanı (beyaz taşta saf porselen beyaz, siyahta parlak obsidyen) */}
      <circle cx={0} cy={-0.6} r={CHECKER_R - 3.6} fill={innerFaceFill} />

      {/* Konsantrik oyma çemberler (gerçekçi tavla taşı yüzeyi) */}
      <circle cx={0} cy={0} r={CHECKER_R - 6.2} fill="none" stroke={outerGrooveStroke} strokeWidth={1.8} />
      <circle cx={0} cy={0} r={CHECKER_R - 8.4} fill={centerDishFill} stroke={innerGrooveStroke} strokeWidth={1.1} />

      {/* Üst sol parlama yansıması */}
      <ellipse
        cx={-7}
        cy={-10}
        rx={11.5}
        ry={5.6}
        transform="rotate(-24 -7 -10)"
        fill={specularFill}
      />

      {/* 5'ten fazla taş yığını için net sayı rozeti */}
      {countBadge && countBadge > MAX_VISIBLE_STACK ? (
        <text
          x={0}
          y={6}
          textAnchor="middle"
          fontSize={18}
          fontWeight={900}
          fill={textFill}
          style={{ textShadow: isLight || movableGlow ? 'none' : '0 1px 3px rgba(0,0,0,0.8)' }}
        >
          {countBadge}
        </text>
      ) : null}
    </g>
  );
}

/**
 * Seçili taşın inebileceği hedef noktadaki parlak neon-yeşil hedef pulu
 */
function TargetGhostCheckerSvg({
  cx,
  cy,
  chain,
  hovered,
}: {
  cx: number;
  cy: number;
  chain: BackgammonMoveChain;
  hovered: boolean;
}) {
  const isHit = chain.isHit;
  const isMulti = chain.steps.length > 1;
  const label = isHit
    ? `×${chain.totalPips}`
    : isMulti
      ? `+${chain.totalPips}`
      : `${chain.steps[0].die}`;

  return (
    <g
      transform={`translate(${cx}, ${cy})`}
      style={{ pointerEvents: 'none' }}
      className="reka-tavla-target-ghost"
    >
      <circle
        cx={0}
        cy={0}
        r={CHECKER_R + (hovered ? 7 : 4)}
        fill={isHit ? 'rgba(239, 68, 68, 0.34)' : 'rgba(74, 245, 118, 0.36)'}
      />
      <circle
        cx={0}
        cy={0}
        r={CHECKER_R - 1}
        fill={isHit ? '#dc2626' : '#32cf54'}
        stroke={hovered ? '#ffffff' : isHit ? '#fecaca' : '#ecffea'}
        strokeWidth={hovered ? 3.2 : 2.3}
        opacity={hovered ? 0.98 : 0.9}
      />
      <circle
        cx={0}
        cy={-1}
        r={CHECKER_R - 5.5}
        fill={isHit ? '#f87171' : '#74f784'}
        opacity={0.78}
      />
      <circle
        cx={0}
        cy={0}
        r={CHECKER_R - 8}
        fill="none"
        stroke="rgba(255, 255, 255, 0.62)"
        strokeWidth={1.4}
      />
      <text
        x={0}
        y={6}
        textAnchor="middle"
        fontSize={isMulti || isHit ? 15 : 17}
        fontWeight={900}
        fill={isHit ? '#ffffff' : '#063312'}
      >
        {label}
      </text>
    </g>
  );
}

export function BackgammonBoard({
  board,
  perspective,
  canInteract,
  canRoll,
  activePlayer,
  legalMoves,
  selectedFrom,
  preferredDie,
  lastMove,
  dice,
  remainingDice,
  rollingAnim,
  diceSwapAnim,
  animatingMove,
  shakeKey,
  showPointNumbers = false,
  cubeValue = 64,
  onSelectFrom,
  onCommitChain,
  onQuickMove,
  onInvalidAttempt,
  onRollDice,
  onSwapDice,
}: BackgammonBoardProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const justDraggedRef = useRef(false);

  const [dragState, setDragState] = useState<{
    from: number;
    startX: number;
    startY: number;
    svgX: number;
    svgY: number;
    dragging: boolean;
    hoverZone: number | null;
  } | null>(null);

  const geometries = useMemo(() => getPointGeometries(perspective), [perspective]);
  const geoMap = useMemo(() => {
    const m = new Map<number, PointGeometry>();
    geometries.forEach((g) => m.set(g.point, g));
    return m;
  }, [geometries]);

  const legalSourceSet = useMemo(() => {
    const s = new Set<number>();
    if (!canInteract) return s;
    for (const m of legalMoves) s.add(m.from);
    return s;
  }, [canInteract, legalMoves]);

  // Seçili veya sürüklenen kaynaktan gidilebilecek TÜM hedefler (tek zar + çoklu zar birleşik yollar!)
  const effectiveSource = dragState?.dragging ? dragState.from : selectedFrom;
  const targetChainsMap = useMemo(() => {
    if (!canInteract || effectiveSource === null) {
      return new Map<number, BackgammonMoveChain>();
    }
    return getTargetMoveChains(board, activePlayer, remainingDice, effectiveSource, preferredDie);
  }, [canInteract, effectiveSource, board, activePlayer, remainingDice, preferredDie]);

  // Tahtadaki 2 fiziksel zarın kullanım durumu (çiftte en az 1 kalan varsa parlak görünür)
  const boardDicePair = useMemo(() => {
    if (dice.length < 2) return [];
    const isDouble = dice[0] === dice[1];
    if (isDouble) {
      const remCount = remainingDice.length;
      return [
        { key: 'd0', value: dice[0], used: remCount <= 0 },
        { key: 'd1', value: dice[1], used: remCount <= 1 },
      ];
    }
    const ordered =
      preferredDie && dice[1] === preferredDie && dice[0] !== preferredDie
        ? [dice[1], dice[0]]
        : [dice[0], dice[1]];
    const remPool = [...remainingDice];
    return ordered.map((val, idx) => {
      const i = remPool.indexOf(val);
      if (i >= 0) {
        remPool.splice(i, 1);
        return { key: `d${idx}`, value: val, used: false };
      }
      return { key: `d${idx}`, value: val, used: true };
    });
  }, [dice, remainingDice, preferredDie]);

  const clientToSvg = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const el = svgRef.current;
    if (!el) return null;
    try {
      const ctm = el.getScreenCTM();
      if (ctm) {
        const inv = ctm.inverse();
        const pt = el.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const mapped = pt.matrixTransform(inv);
        if (Number.isFinite(mapped.x) && Number.isFinite(mapped.y)) {
          return { x: mapped.x, y: mapped.y };
        }
      }
    } catch {
      // fallback below
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * VB_W,
      y: ((clientY - rect.top) / rect.height) * VB_H,
    };
  };

  const hitTestZone = (svgX: number, svgY: number): number | null => {
    // Sağ alt toplama yuvası
    if (svgX >= TRAY_X - 10 && svgX <= TRAY_X + TRAY_W + 14) {
      if (svgY >= 410) return BEAR_OFF_POINT;
      return null;
    }
    // Orta bar
    if (svgX >= BAR_X - 4 && svgX <= BAR_X + BAR_W + 4) {
      return BAR_POINT;
    }
    // 24 Hane
    const isTopHalf = svgY < VB_H / 2;
    for (const g of geometries) {
      if (g.isTop !== isTopHalf) continue;
      if (svgX >= g.x && svgX <= g.x + PT_W) {
        return g.point;
      }
    }
    return null;
  };

  const handleZoneTap = (zone: number) => {
    if (justDraggedRef.current) {
      justDraggedRef.current = false;
      return;
    }
    if (!canInteract) {
      if (canRoll && onRollDice) {
        onRollDice();
      }
      return;
    }

    // Bir kaynak zaten seçiliyse
    if (selectedFrom !== null) {
      // Aynı seçili taşa tekrar dokunuldu -> hızlı hamle (çift dokunuş / tek elle oynanış!)
      if (zone === selectedFrom) {
        onQuickMove(zone);
        return;
      }
      // Yasal hedef (tek zar veya çoklu zar birleşik zincir!)
      const chain = targetChainsMap.get(zone);
      if (chain) {
        onCommitChain(chain);
        return;
      }
      // Başka bir oynanabilir kaynağa dokunuldu -> seçimi oraya geçir
      if (legalSourceSet.has(zone)) {
        onSelectFrom(zone);
        return;
      }
      // Boş/geçersiz alana dokunuldu -> seçimi kaldır veya nedenini bildir
      if (zone >= 1 && zone <= 24) {
        const occ = board.points[zone - 1] || 0;
        const isOppBlocked = perspective === 'p1' ? occ < -1 : occ > 1;
        if (isOppBlocked) {
          onInvalidAttempt(selectedFrom, zone);
          return;
        }
      }
      onSelectFrom(null);
      return;
    }

    // Henüz kaynak seçili değilken oynanabilir kaynağa dokunuldu
    if (legalSourceSet.has(zone)) {
      onSelectFrom(zone);
      return;
    }

    // Barda taş varken başka yere dokunuldu
    const myBar = perspective === 'p1' ? board.barP1 : board.barP2;
    if (myBar > 0 && zone !== BAR_POINT) {
      onInvalidAttempt(zone, zone);
      return;
    }

    // Kendi taşına dokundu ama o taşın yasal hamlesi yok
    if (zone >= 1 && zone <= 24) {
      const occ = board.points[zone - 1] || 0;
      const isMyChecker = perspective === 'p1' ? occ > 0 : occ < 0;
      if (isMyChecker) {
        onInvalidAttempt(zone, zone);
      }
    }
  };

  const handleZonePointerDown = (zone: number, e: ReactPointerEvent<SVGGElement>) => {
    if (!canInteract) return;
    if (!legalSourceSet.has(zone)) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    if (!pt) return;
    setDragState({
      from: zone,
      startX: e.clientX,
      startY: e.clientY,
      svgX: pt.x,
      svgY: pt.y,
      dragging: false,
      hoverZone: null,
    });
  };

  const handleSvgPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
    const pt = clientToSvg(e.clientX, e.clientY);
    if (!pt) return;
    if (dist > 9 || dragState.dragging) {
      const hoverZone = hitTestZone(pt.x, pt.y);
      setDragState((prev) =>
        prev
          ? { ...prev, svgX: pt.x, svgY: pt.y, dragging: true, hoverZone }
          : null
      );
    }
  };

  const handleSvgPointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    const wasDragging = dragState.dragging;
    const fromZone = dragState.from;
    setDragState(null);

    if (!wasDragging) {
      return;
    }

    justDraggedRef.current = true;
    window.setTimeout(() => {
      justDraggedRef.current = false;
    }, 80);

    const pt = clientToSvg(e.clientX, e.clientY);
    if (!pt) return;
    const dropZone = hitTestZone(pt.x, pt.y);
    if (dropZone === null || dropZone === fromZone) {
      return;
    }

    const chains = getTargetMoveChains(board, activePlayer, remainingDice, fromZone, preferredDie);
    const chosen = chains.get(dropZone);
    if (chosen) {
      onCommitChain(chosen);
    } else {
      onInvalidAttempt(fromZone, dropZone);
    }
  };

  const oppKey: BackgammonPlayerKey = perspective === 'p1' ? 'p2' : 'p1';
  const myBarCount = perspective === 'p1' ? board.barP1 : board.barP2;
  const oppBarCount = oppKey === 'p1' ? board.barP1 : board.barP2;
  const myBorneOff = perspective === 'p1' ? board.borneOffP1 : board.borneOffP2;
  const oppBorneOff = oppKey === 'p1' ? board.borneOffP1 : board.borneOffP2;

  const myPips = useMemo(() => computePipCount(board, perspective), [board, perspective]);
  const oppPips = useMemo(() => computePipCount(board, oppKey), [board, oppKey]);

  const bearOffChain = targetChainsMap.get(BEAR_OFF_POINT);

  // Uçuş animasyonu
  const flyData = useMemo(() => {
    if (!animatingMove) return null;
    const start = getZoneAnchor(animatingMove.from, animatingMove.player, perspective, geoMap);
    const end = getZoneAnchor(animatingMove.to, animatingMove.player, perspective, geoMap);
    const hitEnd = animatingMove.hit
      ? getZoneAnchor(
          BAR_POINT,
          animatingMove.player === 'p1' ? 'p2' : 'p1',
          perspective,
          geoMap
        )
      : null;
    return {
      ...animatingMove,
      start,
      end,
      dx: start.x - end.x,
      dy: start.y - end.y,
      hitEnd,
      hitDx: hitEnd ? end.x - hitEnd.x : 0,
      hitDy: hitEnd ? end.y - hitEnd.y : 0,
    };
  }, [animatingMove, perspective, geoMap]);

  return (
    <div
      key={`board-shake-${shakeKey}`}
      className={`reka-tavla-board-shell ${shakeKey > 0 ? 'is-shake' : ''}`}
    >
      <div className="reka-tavla-board-perspective">
        <svg
          ref={svgRef}
          className="reka-tavla-board-svg"
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          role="img"
          aria-label={`Çevrimiçi Tavla tahtası. Kendi pip sayın ${myPips}, rakip pip sayısı ${oppPips}.`}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
          onPointerCancel={() => setDragState(null)}
        >
          <defs>
            {/* Dış maun ahşap çerçeve */}
            <linearGradient id="tvOuterWood" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#8d4022" />
              <stop offset="28%" stopColor="#6b2912" />
              <stop offset="68%" stopColor="#521d0c" />
              <stop offset="100%" stopColor="#773217" />
            </linearGradient>

            {/* İç çerçeve duvarı (derin maun) */}
            <linearGradient id="tvInnerRim" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9d4b26" />
              <stop offset="50%" stopColor="#6a2912" />
              <stop offset="100%" stopColor="#46180a" />
            </linearGradient>

            {/* Orta katlama çubuğu (Bar) */}
            <linearGradient id="tvBarWood" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#4a190a" />
              <stop offset="26%" stopColor="#86391c" />
              <stop offset="48%" stopColor="#632510" />
              <stop offset="52%" stopColor="#2e0e05" />
              <stop offset="74%" stopColor="#86391c" />
              <stop offset="100%" stopColor="#4a190a" />
            </linearGradient>

            {/* Sıcak bal-turuncu ahşap oyun yüzeyi */}
            <linearGradient id="tvBoardWood" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#df7e24" />
              <stop offset="18%" stopColor="#f39d3b" />
              <stop offset="50%" stopColor="#f9ad4a" />
              <stop offset="82%" stopColor="#f19837" />
              <stop offset="100%" stopColor="#d9751d" />
            </linearGradient>

            {/* İnce dikey ahşap damar deseni */}
            <pattern id="tvWoodGrain" width="44" height="220" patternUnits="userSpaceOnUse">
              <path
                d="M 6 0 Q 9 110 5 220 M 17 0 Q 14 110 19 220 M 29 0 Q 33 110 28 220 M 39 0 Q 37 110 41 220"
                stroke="rgba(146, 63, 12, 0.12)"
                strokeWidth="1.2"
                fill="none"
              />
            </pattern>

            {/* Açık renkli akçaağaç / altın üçgen dil */}
            <linearGradient id="tvTriLight" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#e5b04d" />
              <stop offset="35%" stopColor="#fce29a" />
              <stop offset="68%" stopColor="#f7ce75" />
              <stop offset="100%" stopColor="#d99f3c" />
            </linearGradient>

            {/* Koyu kestane / maun üçgen dil */}
            <linearGradient id="tvTriDark" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#5c1f0a" />
              <stop offset="38%" stopColor="#8f3a18" />
              <stop offset="72%" stopColor="#772c10" />
              <stop offset="100%" stopColor="#4c1707" />
            </linearGradient>

            {/* Yan mavi kadife hazneler (Sol bölmeler & Sağ toplama yuvaları) */}
            <linearGradient id="tvBlueVelvet" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0e2752" />
              <stop offset="32%" stopColor="#265da8" />
              <stop offset="65%" stopColor="#1c4b8f" />
              <stop offset="100%" stopColor="#0a1e42" />
            </linearGradient>

            {/* Toplama aktifken parlak yeşil-mavi kadife */}
            <linearGradient id="tvBlueVelvetActive" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#167a54" />
              <stop offset="50%" stopColor="#22b06b" />
              <stop offset="100%" stopColor="#0f5e42" />
            </linearGradient>

            {/* Pirinç menteşe & yan kilit gradyanı */}
            <linearGradient id="tvBrassHingeGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#bfa070" />
              <stop offset="28%" stopColor="#fff3d4" />
              <stop offset="50%" stopColor="#c4a168" />
              <stop offset="74%" stopColor="#f7e4ba" />
              <stop offset="100%" stopColor="#9d7b47" />
            </linearGradient>
            <linearGradient id="tvBrassPinGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#876634" />
              <stop offset="45%" stopColor="#fff8e3" />
              <stop offset="100%" stopColor="#755527" />
            </linearGradient>

            {/* 3D Zar Yüzeyi & Yan Gövdesi */}
            <linearGradient id="tvDieFaceGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="60%" stopColor="#e5f9f8" />
              <stop offset="100%" stopColor="#bde6e4" />
            </linearGradient>
            <linearGradient id="tvDieSideGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4f6c72" />
              <stop offset="100%" stopColor="#213135" />
            </linearGradient>

            {/* Siyah 64 Vido Küpü */}
            <linearGradient id="tvCubeFaceGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#464b54" />
              <stop offset="48%" stopColor="#1a1d22" />
              <stop offset="100%" stopColor="#08090c" />
            </linearGradient>

            {/* İç ahşap gölge filtresi */}
            <linearGradient id="tvTopInnerShadow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(48, 16, 4, 0.44)" />
              <stop offset="100%" stopColor="rgba(48, 16, 4, 0)" />
            </linearGradient>
            <linearGradient id="tvBotInnerShadow" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="rgba(48, 16, 4, 0.44)" />
              <stop offset="100%" stopColor="rgba(48, 16, 4, 0)" />
            </linearGradient>
          </defs>

          {/* Yan pirinç sandık kilitleri (sol ve sağ kenarda 2'şer adet) */}
          {[148, 568].map((ly) => (
            <g key={`latches-${ly}`} style={{ pointerEvents: 'none' }}>
              <rect
                x={4}
                y={ly - 22}
                width={13}
                height={44}
                rx={3}
                fill="url(#tvBrassHingeGrad)"
                stroke="#4d2c10"
                strokeWidth={1.3}
              />
              <rect
                x={VB_W - 17}
                y={ly - 22}
                width={13}
                height={44}
                rx={3}
                fill="url(#tvBrassHingeGrad)"
                stroke="#4d2c10"
                strokeWidth={1.3}
              />
            </g>
          ))}

          {/* Ana Dış Maun Ahşap Gövde Gölgesi & Gövdesi */}
          <rect
            x={16}
            y={14}
            width={VB_W - 32}
            height={VB_H - 4}
            rx={16}
            fill="rgba(3, 8, 18, 0.56)"
            style={{ pointerEvents: 'none' }}
          />
          <rect
            x={14}
            y={4}
            width={VB_W - 28}
            height={VB_H - 8}
            rx={14}
            fill="url(#tvOuterWood)"
            stroke="#361106"
            strokeWidth={3}
          />
          {/* Dış parlak ahşap kenar vurgusu */}
          <rect
            x={18}
            y={8}
            width={VB_W - 36}
            height={VB_H - 16}
            rx={11}
            fill="none"
            stroke="rgba(255, 206, 152, 0.34)"
            strokeWidth={2}
          />

          {/* ================= SOL YAN BÖLME (MAVİ KADİFE + VİDO KÜPÜ 64) ================= */}
          <g style={{ pointerEvents: 'none' }}>
            {/* Sol üst mavi kadife hazne */}
            <rect
              x={LEFT_BAY_X + 4}
              y={26}
              width={LEFT_BAY_W - 8}
              height={254}
              rx={6}
              fill="url(#tvBlueVelvet)"
              stroke="#2a0d05"
              strokeWidth={2.5}
            />
            <rect
              x={LEFT_BAY_X + 8}
              y={30}
              width={LEFT_BAY_W - 16}
              height={246}
              rx={4}
              fill="none"
              stroke="rgba(128, 187, 255, 0.25)"
              strokeWidth={1.2}
            />

            {/* Sol orta ahşap blok & Siyah 64 Küp */}
            <rect
              x={LEFT_BAY_X + 2}
              y={288}
              width={LEFT_BAY_W - 4}
              height={144}
              rx={5}
              fill="url(#tvInnerRim)"
              stroke="#3a1306"
              strokeWidth={1.8}
            />
            {/* Küp yuvası çukuru */}
            <rect
              x={LEFT_BAY_X + 10}
              y={322}
              width={LEFT_BAY_W - 20}
              height={76}
              rx={7}
              fill="rgba(26, 9, 4, 0.55)"
              stroke="rgba(255, 198, 138, 0.2)"
              strokeWidth={1}
            />
            {/* 3D Siyah Parlak 64 Vido Küpü */}
            <g transform={`translate(${LEFT_BAY_X + LEFT_BAY_W / 2}, 360)`}>
              <rect x={-23} y={-20} width={46} height={48} rx={9} fill="rgba(0, 0, 0, 0.6)" />
              <rect
                x={-24}
                y={-26}
                width={48}
                height={48}
                rx={9}
                fill="url(#tvCubeFaceGrad)"
                stroke="#7c8594"
                strokeWidth={1.4}
              />
              <rect
                x={-20}
                y={-22}
                width={40}
                height={40}
                rx={7}
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth={1}
              />
              <text
                x={0}
                y={7}
                textAnchor="middle"
                fontSize={22}
                fontWeight={900}
                fill="#f8fafc"
                fontFamily="'Oswald', 'Barlow Condensed', system-ui, sans-serif"
              >
                {cubeValue}
              </text>
            </g>

            {/* Sol alt mavi kadife hazne */}
            <rect
              x={LEFT_BAY_X + 4}
              y={440}
              width={LEFT_BAY_W - 8}
              height={254}
              rx={6}
              fill="url(#tvBlueVelvet)"
              stroke="#2a0d05"
              strokeWidth={2.5}
            />
            <rect
              x={LEFT_BAY_X + 8}
              y={444}
              width={LEFT_BAY_W - 16}
              height={246}
              rx={4}
              fill="none"
              stroke="rgba(128, 187, 255, 0.25)"
              strokeWidth={1.2}
            />
          </g>

          {/* ================= SOL VE SAĞ SICAK AHŞAP OYUN ALANLARI ================= */}
          {/* Sol yarı ahşap zemin */}
          <rect
            x={LEFT_X0}
            y={TOP_BASE_Y}
            width={PT_W * 6}
            height={BOT_BASE_Y - TOP_BASE_Y}
            rx={4}
            fill="url(#tvBoardWood)"
            stroke="#3a1306"
            strokeWidth={2.6}
          />
          <rect
            x={LEFT_X0}
            y={TOP_BASE_Y}
            width={PT_W * 6}
            height={BOT_BASE_Y - TOP_BASE_Y}
            rx={4}
            fill="url(#tvWoodGrain)"
            style={{ pointerEvents: 'none' }}
          />
          {/* Sol üst/alt iç derinlik gölgesi */}
          <rect
            x={LEFT_X0 + 1}
            y={TOP_BASE_Y + 1}
            width={PT_W * 6 - 2}
            height={28}
            fill="url(#tvTopInnerShadow)"
            style={{ pointerEvents: 'none' }}
          />
          <rect
            x={LEFT_X0 + 1}
            y={BOT_BASE_Y - 29}
            width={PT_W * 6 - 2}
            height={28}
            fill="url(#tvBotInnerShadow)"
            style={{ pointerEvents: 'none' }}
          />
          <CenterFiligreeSvg cx={LEFT_X0 + PT_W * 3} cy={VB_H / 2} />

          {/* Sağ yarı ahşap zemin */}
          <rect
            x={RIGHT_X0}
            y={TOP_BASE_Y}
            width={PT_W * 6}
            height={BOT_BASE_Y - TOP_BASE_Y}
            rx={4}
            fill="url(#tvBoardWood)"
            stroke="#3a1306"
            strokeWidth={2.6}
          />
          <rect
            x={RIGHT_X0}
            y={TOP_BASE_Y}
            width={PT_W * 6}
            height={BOT_BASE_Y - TOP_BASE_Y}
            rx={4}
            fill="url(#tvWoodGrain)"
            style={{ pointerEvents: 'none' }}
          />
          {/* Sağ üst/alt iç derinlik gölgesi */}
          <rect
            x={RIGHT_X0 + 1}
            y={TOP_BASE_Y + 1}
            width={PT_W * 6 - 2}
            height={28}
            fill="url(#tvTopInnerShadow)"
            style={{ pointerEvents: 'none' }}
          />
          <rect
            x={RIGHT_X0 + 1}
            y={BOT_BASE_Y - 29}
            width={PT_W * 6 - 2}
            height={28}
            fill="url(#tvBotInnerShadow)"
            style={{ pointerEvents: 'none' }}
          />
          <CenterFiligreeSvg cx={RIGHT_X0 + PT_W * 3} cy={VB_H / 2} />

          {/* ================= ORTA MAUN BAR & PİRİNÇ MENTEŞELER ================= */}
          <rect
            x={BAR_X}
            y={12}
            width={BAR_W}
            height={VB_H - 24}
            rx={4}
            fill="url(#tvBarWood)"
            stroke="#320f05"
            strokeWidth={2}
          />
          {/* Katlama çizgisi */}
          <line
            x1={BAR_X + BAR_W / 2}
            y1={14}
            x2={BAR_X + BAR_W / 2}
            y2={VB_H - 14}
            stroke="rgba(18, 5, 2, 0.72)"
            strokeWidth={2.4}
          />
          <BrassHingeSvg cx={BAR_X + BAR_W / 2} cy={78} height={68} />
          <BrassHingeSvg cx={BAR_X + BAR_W / 2} cy={562} height={82} />

          {/* ================= 24 AHŞAP KAKMA ÜÇGEN HANE & TAŞLAR ================= */}
          {geometries.map((g) => {
            const occ = board.points[g.point - 1] || 0;
            const owner: BackgammonPlayerKey | null = occ > 0 ? 'p1' : occ < 0 ? 'p2' : null;
            const count = Math.abs(occ);

            // Klasik kontrast dizilimi (görseldeki gibi sol üst açık-koyu, sol alt koyu-açık)
            const isLightTri = g.isTop ? g.colIndex % 2 === 0 : g.colIndex % 2 === 1;
            const triFill = isLightTri ? 'url(#tvTriLight)' : 'url(#tvTriDark)';
            const triStroke = isLightTri ? '#9f6a20' : '#3a1205';

            const isLegalSource = legalSourceSet.has(g.point);
            const isSelected = effectiveSource === g.point;
            const targetChain = targetChainsMap.get(g.point);
            const isHoveredTarget = dragState?.dragging && dragState.hoverZone === g.point && Boolean(targetChain);
            const isLastFrom = lastMove?.from === g.point;
            const isLastTo = lastMove?.to === g.point;

            // Yuvarlatılmış zarif üçgen path (görseldeki ince kakma diller)
            const padX = 3.5;
            const xL = g.x + padX;
            const xR = g.x + PT_W - padX;
            const tipR = 4;
            const triPath = g.isTop
              ? `M ${xL} ${TOP_BASE_Y} L ${xR} ${TOP_BASE_Y} L ${g.cx + tipR} ${TOP_TIP_Y - 3} Q ${g.cx} ${TOP_TIP_Y + 2} ${g.cx - tipR} ${TOP_TIP_Y - 3} Z`
              : `M ${xL} ${BOT_BASE_Y} L ${xR} ${BOT_BASE_Y} L ${g.cx + tipR} ${BOT_TIP_Y + 3} Q ${g.cx} ${BOT_TIP_Y - 2} ${g.cx - tipR} ${BOT_TIP_Y + 3} Z`;

            const visibleCount = Math.min(count, MAX_VISIBLE_STACK);
            // Görseldeki gibi: henüz taş seçilmemişken oynanabilir tüm yığınların en üst taşı yeşil parlar!
            const showGreenMovableTop =
              canInteract && isLegalSource && effectiveSource === null;

            // Hedef hayalet pulun oturacağı yığın pozisyonu
            const ghostStackIdx =
              owner === activePlayer ? Math.min(count, MAX_VISIBLE_STACK - 1) : 0;
            const ghostCy = getStackY(g.isTop, ghostStackIdx);

            return (
              <g
                key={g.point}
                role="button"
                tabIndex={canInteract && (isLegalSource || Boolean(targetChain)) ? 0 : -1}
                aria-label={`${formatPointLabel(g.point)}${
                  owner
                    ? `, ${count} ${owner === 'p1' ? 'Beyaz' : 'Siyah'} taş`
                    : ', boş'
                }${
                  targetChain
                    ? `, ${targetChain.totalPips} adım ile hamle yapılabilir${targetChain.isHit ? ' (Kırma)' : ''}`
                    : ''
                }`}
                style={{
                  cursor:
                    canInteract && (isLegalSource || Boolean(targetChain))
                      ? 'pointer'
                      : canRoll
                        ? 'pointer'
                        : 'default',
                }}
                onClick={() => handleZoneTap(g.point)}
                onPointerDown={(e) => handleZonePointerDown(g.point, e)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleZoneTap(g.point);
                  }
                }}
              >
                {/* Geniş dokunma alanı */}
                <rect
                  x={g.x}
                  y={g.isTop ? TOP_BASE_Y - 12 : BOT_TIP_Y - 28}
                  width={PT_W}
                  height={318}
                  fill="transparent"
                />

                {/* Üçgen Dil */}
                <path
                  d={triPath}
                  fill={triFill}
                  stroke={
                    isHoveredTarget
                      ? '#ffffff'
                      : targetChain
                        ? targetChain.isHit
                          ? '#ff6b6b'
                          : '#6aff87'
                        : isSelected
                          ? '#ffe98a'
                          : triStroke
                  }
                  strokeWidth={isHoveredTarget ? 3.5 : targetChain ? 2.6 : isSelected ? 2.5 : 1.3}
                />

                {/* Son hamle hafif sıcak vurgusu */}
                {(isLastFrom || isLastTo) && !targetChain && (
                  <path
                    d={triPath}
                    fill={
                      isLastTo
                        ? 'rgba(255, 240, 150, 0.22)'
                        : 'rgba(255, 230, 170, 0.11)'
                    }
                    style={{ pointerEvents: 'none' }}
                  />
                )}

                {/* Hedef üçgen parlak dolgu vurgusu */}
                {targetChain && (
                  <path
                    d={triPath}
                    fill={
                      targetChain.isHit
                        ? 'rgba(239, 68, 68, 0.24)'
                        : isHoveredTarget
                          ? 'rgba(92, 255, 130, 0.34)'
                          : 'rgba(74, 245, 118, 0.18)'
                    }
                    style={{ pointerEvents: 'none' }}
                  />
                )}

                {/* İsteğe bağlı hane numarası (menüden açılıp kapatılabilir) */}
                {showPointNumbers && (
                  <text
                    x={g.cx}
                    y={g.isTop ? 16 : 714}
                    textAnchor="middle"
                    fontSize={12}
                    fontWeight={800}
                    fill={targetChain ? '#8effa4' : '#f7d8a8'}
                    style={{ pointerEvents: 'none' }}
                  >
                    {g.point}
                  </text>
                )}

                {/* Taş Yığını */}
                {owner &&
                  Array.from({ length: visibleCount }).map((_, idx) => {
                    const cy = getStackY(g.isTop, idx);
                    const isTopOfStack = idx === visibleCount - 1;
                    const beingDragged =
                      dragState?.dragging && dragState.from === g.point && isTopOfStack;
                    return (
                      <g key={idx} opacity={beingDragged ? 0.3 : 1}>
                        <CheckerSvg
                          cx={g.cx}
                          cy={cy}
                          owner={owner}
                          selected={isSelected && isTopOfStack}
                          movableGlow={showGreenMovableTop && isTopOfStack}
                          countBadge={isTopOfStack && count > MAX_VISIBLE_STACK ? count : null}
                        />
                      </g>
                    );
                  })}

                {/* Seçili taşın inebileceği parlak neon-yeşil hedef hayalet pulu */}
                {targetChain && (
                  <TargetGhostCheckerSvg
                    cx={g.cx}
                    cy={ghostCy}
                    chain={targetChain}
                    hovered={Boolean(isHoveredTarget)}
                  />
                )}
              </g>
            );
          })}

          {/* ================= ORTA BAR: KIRIK TAŞLAR ================= */}
          {/* Kendi kırık taşlarım (Alt yarı) */}
          <g
            role="button"
            tabIndex={canInteract && legalSourceSet.has(BAR_POINT) ? 0 : -1}
            aria-label={`Bar bölgesi, ${myBarCount} kırık taşın var`}
            style={{
              cursor: canInteract && legalSourceSet.has(BAR_POINT) ? 'pointer' : 'default',
            }}
            onClick={() => handleZoneTap(BAR_POINT)}
            onPointerDown={(e) => handleZonePointerDown(BAR_POINT, e)}
          >
            <rect
              x={BAR_X + 2}
              y={368}
              width={BAR_W - 4}
              height={298}
              rx={6}
              fill={
                myBarCount > 0 && canInteract
                  ? 'rgba(239, 68, 68, 0.22)'
                  : 'transparent'
              }
              stroke={
                effectiveSource === BAR_POINT
                  ? '#ffe98a'
                  : myBarCount > 0 && canInteract
                    ? '#78ff94'
                    : 'none'
              }
              strokeWidth={2.5}
            />
            {myBarCount > 0 &&
              Array.from({ length: Math.min(myBarCount, 4) }).map((_, idx) => {
                const isTop = idx === Math.min(myBarCount, 4) - 1;
                return (
                  <CheckerSvg
                    key={`my-bar-${idx}`}
                    cx={BAR_X + BAR_W / 2}
                    cy={414 + idx * 50}
                    owner={perspective}
                    selected={effectiveSource === BAR_POINT && isTop}
                    movableGlow={
                      canInteract && legalSourceSet.has(BAR_POINT) && effectiveSource === null && isTop
                    }
                    countBadge={isTop && myBarCount > 4 ? myBarCount : null}
                  />
                );
              })}
            {myBarCount > 0 && (
              <text
                x={BAR_X + BAR_W / 2}
                y={658}
                textAnchor="middle"
                fontSize={12}
                fontWeight={900}
                fill="#ffe599"
                style={{ pointerEvents: 'none' }}
              >
                BAR {myBarCount}
              </text>
            )}
          </g>

          {/* Rakibin kırık taşları (Üst yarı) */}
          <g aria-label={`Rakibin barda ${oppBarCount} taşı var`} style={{ pointerEvents: 'none' }}>
            {oppBarCount > 0 &&
              Array.from({ length: Math.min(oppBarCount, 4) }).map((_, idx) => {
                const isTop = idx === Math.min(oppBarCount, 4) - 1;
                return (
                  <CheckerSvg
                    key={`opp-bar-${idx}`}
                    cx={BAR_X + BAR_W / 2}
                    cy={304 - idx * 50}
                    owner={oppKey}
                    countBadge={isTop && oppBarCount > 4 ? oppBarCount : null}
                  />
                );
              })}
            {oppBarCount > 0 && (
              <text
                x={BAR_X + BAR_W / 2}
                y={136}
                textAnchor="middle"
                fontSize={12}
                fontWeight={900}
                fill="#f5d9a8"
              >
                BAR {oppBarCount}
              </text>
            )}
          </g>

          {/* ================= SAĞ YAN BÖLME: TOPLAMA YUVALARI + PIP SAYAÇLARI ================= */}
          {/* Sağ Üst: Rakip Toplama Alanı (Mavi Kadife) */}
          <g aria-label={`Rakip toplanan taşlar: ${oppBorneOff} / 15`}>
            <rect
              x={TRAY_X + 4}
              y={26}
              width={TRAY_W - 8}
              height={244}
              rx={6}
              fill="url(#tvBlueVelvet)"
              stroke="#2a0d05"
              strokeWidth={2.5}
            />
            <rect
              x={TRAY_X + 8}
              y={30}
              width={TRAY_W - 16}
              height={236}
              rx={4}
              fill="none"
              stroke="rgba(128, 187, 255, 0.25)"
              strokeWidth={1.2}
            />
            {Array.from({ length: oppBorneOff }).map((_, i) => (
              <rect
                key={`opp-off-${i}`}
                x={TRAY_X + 12}
                y={36 + i * 14.8}
                width={TRAY_W - 24}
                height={11.5}
                rx={4}
                fill={oppKey === 'p1' ? '#ffffff' : '#171b22'}
                stroke={oppKey === 'p1' ? '#574e45' : '#e2e8f0'}
                strokeWidth={1.3}
              />
            ))}
          </g>

          {/* Sağ Orta Ahşap Blok: PIP SAYAÇLARI (163 / 176 — Görselin birebir aynısı!) */}
          <g style={{ pointerEvents: 'none' }}>
            <rect
              x={TRAY_X + 2}
              y={276}
              width={TRAY_W - 4}
              height={168}
              rx={5}
              fill="url(#tvInnerRim)"
              stroke="#3a1306"
              strokeWidth={1.8}
            />
            {/* Rakip Pip Sayısı (Üst) */}
            <text
              x={TRAY_X + TRAY_W / 2}
              y={310}
              textAnchor="middle"
              fontSize={29}
              fontWeight={800}
              fill="#fff3d6"
              fontFamily="'Oswald', 'Barlow Condensed', system-ui, sans-serif"
              style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))' }}
            >
              {oppPips}
            </text>
            {/* Orta oyma ahşap yuva */}
            <rect
              x={TRAY_X + 14}
              y={324}
              width={TRAY_W - 28}
              height={72}
              rx={5}
              fill="rgba(36, 14, 6, 0.48)"
              stroke="rgba(255, 206, 152, 0.25)"
              strokeWidth={1.4}
            />
            <rect
              x={TRAY_X + 19}
              y={329}
              width={TRAY_W - 38}
              height={62}
              rx={3}
              fill="rgba(116, 54, 24, 0.28)"
              stroke="rgba(0, 0, 0, 0.28)"
              strokeWidth={1}
            />
            {/* Kendi Pip Sayım (Alt) */}
            <text
              x={TRAY_X + TRAY_W / 2}
              y={430}
              textAnchor="middle"
              fontSize={29}
              fontWeight={800}
              fill="#fff3d6"
              fontFamily="'Oswald', 'Barlow Condensed', system-ui, sans-serif"
              style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))' }}
            >
              {myPips}
            </text>
          </g>

          {/* Sağ Alt: Kendi Toplama Alanım (Mavi Kadife — Etkileşimli Hedef) */}
          <g
            role="button"
            tabIndex={canInteract && Boolean(bearOffChain) ? 0 : -1}
            aria-label={`Toplama alanın: ${myBorneOff} / 15${
              bearOffChain ? `. Taş toplayabilirsin` : ''
            }`}
            style={{ cursor: canInteract && bearOffChain ? 'pointer' : 'default' }}
            onClick={() => handleZoneTap(BEAR_OFF_POINT)}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && bearOffChain) {
                e.preventDefault();
                onCommitChain(bearOffChain);
              }
            }}
          >
            <rect
              x={TRAY_X + 4}
              y={450}
              width={TRAY_W - 8}
              height={244}
              rx={6}
              fill={bearOffChain ? 'url(#tvBlueVelvetActive)' : 'url(#tvBlueVelvet)'}
              stroke={
                dragState?.dragging && dragState.hoverZone === BEAR_OFF_POINT && bearOffChain
                  ? '#ffffff'
                  : bearOffChain
                    ? '#84ff9e'
                    : '#2a0d05'
              }
              strokeWidth={bearOffChain ? 3.5 : 2.5}
            />
            <rect
              x={TRAY_X + 8}
              y={454}
              width={TRAY_W - 16}
              height={236}
              rx={4}
              fill="none"
              stroke={bearOffChain ? 'rgba(220, 255, 224, 0.55)' : 'rgba(128, 187, 255, 0.25)'}
              strokeWidth={1.3}
            />
            {Array.from({ length: myBorneOff }).map((_, i) => (
              <rect
                key={`my-off-${i}`}
                x={TRAY_X + 12}
                y={672 - i * 14.8}
                width={TRAY_W - 24}
                height={11.5}
                rx={4}
                fill={perspective === 'p1' ? '#ffffff' : '#171b22'}
                stroke={perspective === 'p1' ? '#574e45' : '#e2e8f0'}
                strokeWidth={1.3}
              />
            ))}
            {bearOffChain && (
              <g className="reka-tavla-green-pulse" style={{ pointerEvents: 'none' }}>
                <rect
                  x={TRAY_X + 9}
                  y={522}
                  width={TRAY_W - 18}
                  height={56}
                  rx={10}
                  fill="#44df65"
                  stroke="#ffffff"
                  strokeWidth={2}
                />
                <text
                  x={TRAY_X + TRAY_W / 2}
                  y={547}
                  textAnchor="middle"
                  fontSize={13}
                  fontWeight={900}
                  fill="#063312"
                >
                  TOPLA
                </text>
                <text
                  x={TRAY_X + TRAY_W / 2}
                  y={566}
                  textAnchor="middle"
                  fontSize={12}
                  fontWeight={800}
                  fill="#094a1c"
                >
                  Zar {bearOffChain.steps.map((s) => s.die).join('+')}
                </text>
              </g>
            )}
          </g>

          {/* ================= TAHTA ÜZERİNDEKİ 3D EĞİMLİ ZARLAR ================= */}
          {!(canRoll && !rollingAnim) && boardDicePair.length >= 2 && (
            <g
              key={`board-dice-${diceSwapAnim}`}
              role={canInteract && dice[0] !== dice[1] && remainingDice.length >= 2 ? 'button' : undefined}
              aria-label={`Tahtadaki zarlar: ${dice[0]} ve ${dice[1]}`}
              style={{
                cursor:
                  canInteract && dice[0] !== dice[1] && remainingDice.length >= 2
                    ? 'pointer'
                    : canRoll
                      ? 'pointer'
                      : 'default',
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (canRoll && onRollDice) {
                  onRollDice();
                } else if (
                  canInteract &&
                  dice[0] !== dice[1] &&
                  remainingDice.length >= 2 &&
                  onSwapDice
                ) {
                  onSwapDice();
                }
              }}
            >
              {(() => {
                const onRightSide = activePlayer === perspective;
                const d1x = onRightSide ? RIGHT_X0 + 132 : LEFT_X0 + 178;
                const d1y = 326;
                const d2x = onRightSide ? RIGHT_X0 + 144 : LEFT_X0 + 236;
                const d2y = onRightSide ? 396 : 386;
                return (
                  <>
                    <BoardDie3DSvg
                      value={boardDicePair[0].value}
                      cx={d1x}
                      cy={d1y}
                      size={52}
                      angle={-14}
                      used={boardDicePair[0].used}
                      rolling={rollingAnim}
                      highlight={
                        canInteract &&
                        !boardDicePair[0].used &&
                        preferredDie === boardDicePair[0].value &&
                        dice[0] !== dice[1]
                      }
                    />
                    <BoardDie3DSvg
                      value={boardDicePair[1].value}
                      cx={d2x}
                      cy={d2y}
                      size={52}
                      angle={11}
                      used={boardDicePair[1].used}
                      rolling={rollingAnim}
                    />
                  </>
                );
              })()}
            </g>
          )}

          {/* Zar Atma Fazında Tahta Üzerinde Davetkâr Dokunma Parıltısı */}
          {canRoll && !rollingAnim && (
            <g
              role="button"
              tabIndex={0}
              aria-label="Zar at"
              style={{ cursor: 'pointer' }}
              onClick={() => onRollDice?.()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onRollDice?.();
                }
              }}
            >
              <g className="reka-tavla-roll-cta-svg">
                <rect
                  x={RIGHT_X0 + 106}
                  y={330}
                  width={190}
                  height={60}
                  rx={30}
                  fill="url(#tvBrassHingeGrad)"
                  stroke="#fff6d4"
                  strokeWidth={2.6}
                  style={{ filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.55))' }}
                />
                <rect
                  x={RIGHT_X0 + 111}
                  y={335}
                  width={180}
                  height={50}
                  rx={25}
                  fill="rgba(163, 86, 10, 0.45)"
                />
                <text
                  x={RIGHT_X0 + 201}
                  y={368}
                  textAnchor="middle"
                  fontSize={22}
                  fontWeight={900}
                  letterSpacing="0.06em"
                  fill="#261002"
                  fontFamily="'Oswald', 'Barlow Condensed', system-ui, sans-serif"
                >
                  ZAR AT
                </text>
              </g>
            </g>
          )}

          {/* Dekoratif Altın Parıltılar (Görseldeki ince parlamalar) */}
          <SparkleStarSvg x={108} y={292} size={19} />
          <SparkleStarSvg x={576} y={534} size={18} />
          <SparkleStarSvg x={946} y={26} size={17} />

          {/* ================= HAMLE UÇUŞ ANİMASYONU ================= */}
          {flyData && (
            <g key={flyData.key} style={{ pointerEvents: 'none' }}>
              <g
                className="reka-bg-fly-checker"
                style={
                  {
                    '--fly-dx': `${flyData.dx}px`,
                    '--fly-dy': `${flyData.dy}px`,
                  } as CSSProperties
                }
              >
                <CheckerSvg cx={flyData.end.x} cy={flyData.end.y} owner={flyData.player} />
              </g>
              {flyData.hit && flyData.hitEnd && (
                <g
                  className="reka-bg-fly-checker"
                  style={
                    {
                      '--fly-dx': `${flyData.hitDx}px`,
                      '--fly-dy': `${flyData.hitDy}px`,
                    } as CSSProperties
                  }
                >
                  <circle
                    cx={flyData.hitEnd.x}
                    cy={flyData.hitEnd.y}
                    r={CHECKER_R + 9}
                    fill="rgba(239, 68, 68, 0.35)"
                  />
                  <CheckerSvg
                    cx={flyData.hitEnd.x}
                    cy={flyData.hitEnd.y}
                    owner={flyData.player === 'p1' ? 'p2' : 'p1'}
                  />
                </g>
              )}
            </g>
          )}

          {/* ================= SÜRÜKLE-BIRAK HAYALET TAŞI ================= */}
          {dragState?.dragging && (
            <CheckerSvg
              cx={dragState.svgX}
              cy={dragState.svgY}
              owner={perspective}
              selected
              isGhost
            />
          )}
        </svg>
      </div>
    </div>
  );
}
