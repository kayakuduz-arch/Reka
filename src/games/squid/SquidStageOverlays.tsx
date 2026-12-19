import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MARBLE_SUBGAMES,
  getDalgonaDifficulty,
  getDalgonaShapePath,
  simulateBotMarbleBet,
  type GlassBridgeStep,
} from './squidTournamentEngine';
import { formatPlayerNum, type DalgonaShape, type MarbleSubGame, type SquidContestant } from './types';

// ============================================================================
// OYUN 0 – DDAKJI INTERACTIVE THROW CONTROL
// ============================================================================
export function DdakjiOverlay({
  onThrow,
  onComplete,
}: {
  onThrow: (power: number, accuracy: number, flipped: boolean) => void;
  onComplete: (won: boolean) => void;
}) {
  const [angle, setAngle] = useState(0);
  const [power, setPower] = useState(0.5);
  const [charging, setCharging] = useState(false);
  const [myWins, setMyWins] = useState(0);
  const [oppWins, setOppWins] = useState(0);
  const [msg, setMsg] = useState('Açıyı sıfıra yakın tut, gücü %75–%92 arasında bırak!');

  useEffect(() => {
    if (!charging) return;
    let dir = 1;
    const id = window.setInterval(() => {
      setPower((p) => {
        const next = p + dir * 0.045;
        if (next >= 1) {
          dir = -1;
          return 1;
        }
        if (next <= 0.15) {
          dir = 1;
          return 0.15;
        }
        return next;
      });
    }, 30);
    return () => window.clearInterval(id);
  }, [charging]);

  const releaseThrow = () => {
    if (!charging) return;
    setCharging(false);
    const anglePenalty = Math.abs(angle) / 30;
    const sweetPower = 1 - Math.min(1, Math.abs(power - 0.84) * 3.1);
    const flipChance = Math.max(0.08, Math.min(0.92, sweetPower * 0.82 - anglePenalty * 0.45 + 0.12));
    const flipped = Math.random() < flipChance;
    onThrow(power, 1 - anglePenalty, flipped);

    if (flipped) {
      const nw = myWins + 1;
      setMyWins(nw);
      setMsg('💥 KÂĞIT TERS DÖNDÜ! Mükemmel vuruş!');
      if (nw >= 2) {
        window.setTimeout(() => onComplete(true), 1100);
      }
    } else {
      const ow = oppWins + 1;
      setOppWins(ow);
      setMsg('Kâğıt sallandı ama dönmedi! Rakip puan aldı.');
      if (ow >= 2) {
        window.setTimeout(() => onComplete(false), 1100);
      }
    }
  };

  return (
    <div className="reka-sq-overlay-bottom">
      <div className="reka-sq-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>🟥 DDAKJI DÜELLOSU (İlk 2 Kazanan)</strong>
          <span className="reka-sq-badge">Sen {myWins} — {oppWins} Rakip</span>
        </div>
        <p style={{ margin: '4px 0', fontSize: '0.78rem', color: '#e2e8f0' }}>{msg}</p>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 800 }}>Açı: {angle}°</span>
          <input
            type="range"
            min={-30}
            max={30}
            value={angle}
            onChange={(e) => setAngle(Number(e.target.value))}
            style={{ flex: 1 }}
          />
        </div>

        <div className="reka-sq-bar-track">
          <div className="reka-sq-bar-sweet" style={{ left: '72%', width: '20%' }} />
          <div className="reka-sq-bar-fill" style={{ width: `${Math.round(power * 100)}%` }} />
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="reka-sq-btn reka-sq-btn--pink"
            style={{ flex: 1 }}
            onPointerDown={() => setCharging(true)}
            onPointerUp={releaseThrow}
            onPointerCancel={releaseThrow}
          >
            {charging ? '💥 BIRAK VE VUR!' : '🔴 BASILI TUT & FIRLAT'}
          </button>
          <button type="button" className="reka-sq-btn" onClick={() => onComplete(false)}>
            Atla
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// OYUN 2 – DALGONA HONEYCOMB PRECISION NEEDLE CARVING CANVAS
// ============================================================================
export function DalgonaOverlay({
  shape,
  hasDdakjiBonus,
  onSuccess,
  onBreak,
}: {
  shape: DalgonaShape;
  hasDdakjiBonus: boolean;
  onSuccess: () => void;
  onBreak: (reason: string) => void;
}) {
  const pathPts = useMemo(() => getDalgonaShapePath(shape), [shape]);
  const diff = useMemo(() => getDalgonaDifficulty(shape), [shape]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const visitedRef = useRef<boolean[]>(pathPts.map(() => false));
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const doneRef = useRef(false);

  const [progressPct, setProgressPct] = useState(0);
  const [crackPct, setCrackPct] = useState(0);
  const [timeLeft, setTimeLeft] = useState(diff.timeSec + (hasDdakjiBonus ? 12 : 0));

  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          if (!doneRef.current) {
            doneRef.current = true;
            onBreak('Süre doldu! Şeker çıkarılamadı.');
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [onBreak]);

  const redraw = (needlePt?: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2;
    const R = W * 0.42;

    ctx.clearRect(0, 0, W, H);

    ctx.beginPath();
    ctx.arc(cx, cy, R + 12, 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    ctx.stroke();

    const grad = ctx.createRadialGradient(cx - 25, cy - 25, 10, cx, cy, R);
    grad.addColorStop(0, '#f6c465');
    grad.addColorStop(0.7, '#d99838');
    grad.addColorStop(1, '#b87420');
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    pathPts.forEach((p, idx) => {
      const px = cx + p.x * R;
      const py = cy + p.y * R;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = '#783f04';
    ctx.lineWidth = 5;
    ctx.stroke();

    for (let i = 0; i < pathPts.length; i++) {
      if (!visitedRef.current[i]) continue;
      const px = cx + pathPts[i].x * R;
      const py = cy + pathPts[i].y * R;
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (crackPct > 25) {
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2;
      const nCracks = Math.floor(crackPct / 20);
      for (let k = 0; k < nCracks; k++) {
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(k * 1.4) * 20, cy + Math.sin(k * 1.4) * 20);
        ctx.lineTo(cx + Math.cos(k * 1.4 + 0.3) * R * 0.9, cy + Math.sin(k * 1.4 + 0.3) * R * 0.9);
        ctx.stroke();
      }
    }

    if (needlePt) {
      ctx.beginPath();
      ctx.arc(needlePt.x, needlePt.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#e11d64';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  };

  useEffect(() => {
    redraw();
  });

  const handleNeedle = (clientX: number, clientY: number) => {
    if (doneRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    const R = canvas.width * 0.42;
    const nx = (x - canvas.width / 2) / R;
    const ny = (y - canvas.height / 2) / R;

    let speedStress = 0;
    if (lastPtRef.current) {
      const moveD = Math.hypot(x - lastPtRef.current.x, y - lastPtRef.current.y);
      if (moveD > 20) speedStress = (moveD - 20) * 0.25;
    }
    lastPtRef.current = { x, y };

    let minDist = 99;
    let bestIdx = -1;
    for (let i = 0; i < pathPts.length; i++) {
      const d = Math.hypot(pathPts[i].x - nx, pathPts[i].y - ny);
      if (d < minDist) {
        minDist = d;
        bestIdx = i;
      }
    }

    const tol = diff.tolerance + (hasDdakjiBonus ? 0.025 : 0);
    if (minDist <= tol && bestIdx >= 0) {
      for (let j = Math.max(0, bestIdx - 1); j <= Math.min(pathPts.length - 1, bestIdx + 1); j++) {
        visitedRef.current[j] = true;
      }
      const carvedCount = visitedRef.current.filter(Boolean).length;
      const pct = Math.round((carvedCount / pathPts.length) * 100);
      setProgressPct(pct);
      if (speedStress > 0) {
        setCrackPct((c) => {
          const nc = Math.min(100, c + speedStress * diff.crackRate);
          if (nc >= 100 && !doneRef.current) {
            doneRef.current = true;
            onBreak('Çok sert hareket ettin — Dalgona kırıldı!');
          }
          return nc;
        });
      }
      if (pct >= 88 && !doneRef.current) {
        doneRef.current = true;
        onSuccess();
      }
    } else if (minDist < 0.75) {
      const dmg = (minDist - tol) * 28 * diff.crackRate + speedStress;
      setCrackPct((c) => {
        const nc = Math.min(100, c + dmg);
        if (nc >= 100 && !doneRef.current) {
          doneRef.current = true;
          onBreak('Çizgiden çıktın — Dalgona şekeri kırıldı!');
        }
        return nc;
      });
    }

    redraw({ x, y });
  };

  return (
    <div className="reka-sq-center-modal">
      <div className="reka-sq-panel" style={{ maxWidth: 340, alignItems: 'center' }}>
        <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>🍪 {diff.label}</strong>
          <span className="reka-sq-badge">⏱️ {timeLeft}s</span>
        </div>

        <canvas
          ref={canvasRef}
          width={260}
          height={260}
          style={{ width: 240, height: 240, touchAction: 'none', cursor: 'crosshair' }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drawingRef.current = true;
            lastPtRef.current = null;
            handleNeedle(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!drawingRef.current) return;
            handleNeedle(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            drawingRef.current = false;
            lastPtRef.current = null;
          }}
        />

        <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 800 }}>
          <span style={{ color: '#4ade80' }}>İlerleme: %{progressPct}</span>
          <span style={{ color: crackPct > 60 ? '#f87171' : '#fde047' }}>
            Kırılma Riski: %{Math.round(crackPct)}
          </span>
        </div>
        <div className="reka-sq-bar-track" style={{ width: '100%' }}>
          <div
            className="reka-sq-bar-fill"
            style={{
              width: `${Math.round(crackPct)}%`,
              background: crackPct > 65 ? '#ef4444' : '#f59e0b',
            }}
          />
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// OYUN 3 – TUG OF WAR RHYTHM PULL TIMING OVERLAY
// ============================================================================
export function TugOfWarOverlay({
  ropeOffset,
  myTeamSide,
  onPullBoost,
}: {
  ropeOffset: number;
  myTeamSide: 'left' | 'right';
  onPullBoost: (force: number, perfect: boolean) => void;
}) {
  const [marker, setMarker] = useState(0.5);
  const [feedback, setFeedback] = useState('Yeşil bölgede ÇEK butonuna basarak takımını güçlendir!');

  useEffect(() => {
    let dir = 1;
    const id = window.setInterval(() => {
      setMarker((m) => {
        const n = m + dir * 0.042;
        if (n >= 0.98) {
          dir = -1;
          return 0.98;
        }
        if (n <= 0.02) {
          dir = 1;
          return 0.02;
        }
        return n;
      });
    }, 28);
    return () => window.clearInterval(id);
  }, []);

  const handlePull = () => {
    const dist = Math.abs(marker - 0.5);
    if (dist <= 0.13) {
      setFeedback('💥 MÜKEMMEL RİTİM! Takım gücü patladı!');
      onPullBoost(1.55, true);
    } else if (dist <= 0.28) {
      setFeedback('💪 İYİ ÇEKİŞ!');
      onPullBoost(0.85, false);
    } else {
      setFeedback('⚠️ Ritim kaçtı — çok erken/geç!');
      onPullBoost(0.2, false);
    }
  };

  const ropePct = Math.max(0, Math.min(100, ((ropeOffset + 10) / 20) * 100));

  return (
    <div className="reka-sq-overlay-bottom">
      <div className="reka-sq-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 900 }}>
          <span style={{ color: myTeamSide === 'left' ? '#4ade80' : '#f87171' }}>
            ⬅️ SOL TAKIM {myTeamSide === 'left' ? '(SEN)' : ''}
          </span>
          <span style={{ color: myTeamSide === 'right' ? '#4ade80' : '#f87171' }}>
            {myTeamSide === 'right' ? '(SEN) ' : ''}SAĞ TAKIM ➡️
          </span>
        </div>

        <div className="reka-sq-bar-track" style={{ height: 14 }}>
          <div
            style={{
              position: 'absolute',
              left: `${ropePct}%`,
              top: -2,
              width: 10,
              height: 18,
              borderRadius: 4,
              background: '#ef4444',
              border: '2px solid #ffffff',
              transform: 'translateX(-50%)',
            }}
          />
        </div>

        <div style={{ fontSize: '0.74rem', textAlign: 'center', color: '#fde047', fontWeight: 800 }}>
          {feedback}
        </div>

        <div className="reka-sq-bar-track">
          <div className="reka-sq-bar-sweet" style={{ left: '38%', width: '24%' }} />
          <div
            style={{
              position: 'absolute',
              left: `${Math.round(marker * 100)}%`,
              top: 0,
              bottom: 0,
              width: 8,
              background: '#ffffff',
              borderRadius: 4,
              transform: 'translateX(-50%)',
            }}
          />
        </div>

        <button type="button" className="reka-sq-btn reka-sq-btn--pink" onClick={handlePull}>
          💪 HALATI ÇEK!
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// OYUN 4 – MARBLES (ALL 5 PLAYABLE SUB-GAMES + STRATEGIC AI OPPONENT)
// ============================================================================
export function MarblesOverlay({
  opponent,
  onWin,
  onLose,
}: {
  opponent: SquidContestant;
  onWin: () => void;
  onLose: () => void;
}) {
  const [myMarbles, setMyMarbles] = useState(10);
  const [oppMarbles, setOppMarbles] = useState(10);
  const [subIdx, setSubIdx] = useState(0);
  const [bet, setBet] = useState(2);
  const [sliderVal, setSliderVal] = useState(50);
  const [log, setLog] = useState(
    `Rakibin #${formatPlayerNum(opponent.playerNumber)} ile 10'ar misketle karşı karşıyasın!`
  );

  const subGame: MarbleSubGame = MARBLE_SUBGAMES[subIdx % MARBLE_SUBGAMES.length].id;
  const subMeta = MARBLE_SUBGAMES[subIdx % MARBLE_SUBGAMES.length];

  const applyRound = (playerWon: boolean, summary: string) => {
    const stake = Math.min(bet, myMarbles, oppMarbles);
    const nextMy = playerWon ? myMarbles + stake : myMarbles - stake;
    const nextOpp = playerWon ? oppMarbles - stake : oppMarbles + stake;
    setMyMarbles(nextMy);
    setOppMarbles(nextOpp);
    setBet(Math.max(1, Math.min(3, nextMy, nextOpp)));
    setSubIdx((s) => s + 1);
    setLog(summary);

    if (nextMy >= 20 || nextOpp <= 0) {
      window.setTimeout(() => onWin(), 1000);
    } else if (nextMy <= 0) {
      window.setTimeout(() => onLose(), 1000);
    }
  };

  const playOddEven = (guess: 'odd' | 'even') => {
    const botHand = simulateBotMarbleBet(oppMarbles, opponent);
    const isEven = botHand % 2 === 0;
    const won = (guess === 'even') === isEven;
    applyRound(
      won,
      `Rakip avucunda ${botHand} misket sakladı (${isEven ? 'ÇİFT' : 'TEK'}) — ${won ? 'KAZANDIN!' : 'KAYBETTİN!'}`
    );
  };

  const playSkillSubGame = () => {
    const target = subGame === 'distance_guess' ? 35 + ((subIdx * 17) % 45) : 65 + ((subIdx * 11) % 25);
    const myErr = Math.abs(sliderVal - target);
    const botErr = Math.max(2, (1 - opponent.ai.skill) * 28 + Math.random() * 14);
    const won = myErr <= botErr;
    applyRound(
      won,
      `Hedef: ${target} · Senin hamlen: ${sliderVal} (Fark ${Math.round(myErr)}) · Rakip farkı: ${Math.round(botErr)} → ${won ? 'KAZANDIN!' : 'RAKİP ALDI!'}`
    );
  };

  return (
    <div className="reka-sq-center-modal">
      <div className="reka-sq-panel" style={{ maxWidth: 380 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>🔮 MİSKET DÜELLOSU</strong>
          <span className="reka-sq-badge">
            Sen: {myMarbles} · #{formatPlayerNum(opponent.playerNumber)}: {oppMarbles}
          </span>
        </div>

        <div style={{ padding: '8px 10px', borderRadius: 12, background: 'rgba(255,255,255,0.08)' }}>
          <strong style={{ display: 'block', color: '#fde047', fontSize: '0.84rem' }}>{subMeta.title}</strong>
          <span style={{ fontSize: '0.74rem', color: '#e2e8f0' }}>{subMeta.desc}</span>
        </div>

        <p style={{ margin: '2px 0', fontSize: '0.76rem', color: '#cbd5e1' }}>{log}</p>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: '0.76rem', fontWeight: 800 }}>Bahis: {bet} Misket</span>
          <input
            type="range"
            min={1}
            max={Math.max(1, Math.min(5, myMarbles, oppMarbles))}
            value={Math.min(bet, myMarbles, oppMarbles)}
            onChange={(e) => setBet(Number(e.target.value))}
            style={{ flex: 1 }}
          />
        </div>

        {subGame === 'odd_even' ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button type="button" className="reka-sq-btn reka-sq-btn--pink" onClick={() => playOddEven('odd')}>
              TEK (1, 3, 5)
            </button>
            <button type="button" className="reka-sq-btn reka-sq-btn--teal" onClick={() => playOddEven('even')}>
              ÇİFT (2, 4)
            </button>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 800 }}>
                {subGame === 'distance_guess' ? `Tahmin: ${sliderVal} cm` : `Atış Gücü: %${sliderVal}`}
              </span>
              <input
                type="range"
                min={10}
                max={95}
                value={sliderVal}
                onChange={(e) => setSliderVal(Number(e.target.value))}
                style={{ flex: 1 }}
              />
            </div>
            <button type="button" className="reka-sq-btn reka-sq-btn--pink" onClick={playSkillSubGame}>
              🔮 HAMLEYİ YAP
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// OYUN 5 – GLASS BRIDGE STEP SELECTOR + MEMORY TRAIL
// ============================================================================
export function GlassBridgeOverlay({
  steps,
  myStep,
  myOrder,
  canStepNow,
  onStep,
  onWait,
}: {
  steps: GlassBridgeStep[];
  myStep: number;
  myOrder: number;
  canStepNow: boolean;
  onStep: (side: 'left' | 'right') => void;
  onWait: () => void;
}) {
  const nextIdx = myStep + 1;
  const nextPane = steps[nextIdx];

  return (
    <div className="reka-sq-overlay-bottom">
      <div className="reka-sq-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>🪟 CAM KÖPRÜ · Sıra #{myOrder}</strong>
          <span className="reka-sq-badge">
            Adım {Math.max(0, myStep + 1)} / {steps.length}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 4 }}>
          {steps.map((st) => (
            <div
              key={st.index}
              style={{
                minWidth: 22,
                padding: '3px 2px',
                borderRadius: 6,
                background: st.index === nextIdx ? 'rgba(255,225,77,0.28)' : 'rgba(255,255,255,0.08)',
                border: st.index === nextIdx ? '1.5px solid #fde047' : '1px solid rgba(255,255,255,0.2)',
                fontSize: '0.62rem',
                textAlign: 'center',
              }}
            >
              <div>{st.leftBroken ? '💥' : st.revealedSafe && st.safeSide === 'left' ? '✅' : '⬜'}</div>
              <div>{st.rightBroken ? '💥' : st.revealedSafe && st.safeSide === 'right' ? '✅' : '⬜'}</div>
            </div>
          ))}
        </div>

        {canStepNow && nextPane ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8 }}>
            <button
              type="button"
              className="reka-sq-btn reka-sq-btn--teal"
              disabled={nextPane.leftBroken}
              onClick={() => onStep('left')}
            >
              ⬅️ SOL CAM {nextPane.revealedSafe && nextPane.safeSide === 'left' ? '(GÜVENLİ)' : ''}
            </button>
            <button
              type="button"
              className="reka-sq-btn reka-sq-btn--pink"
              disabled={nextPane.rightBroken}
              onClick={() => onStep('right')}
            >
              SAĞ CAM ➡️ {nextPane.revealedSafe && nextPane.safeSide === 'right' ? '(GÜVENLİ)' : ''}
            </button>
            <button type="button" className="reka-sq-btn" onClick={onWait}>
              Bekle
            </button>
          </div>
        ) : (
          <div style={{ fontSize: '0.78rem', textAlign: 'center', color: '#fde047', fontWeight: 800 }}>
            Önündeki yarışmacılar camları test ediyor — güvenli panelleri izle!
          </div>
        )}
      </div>
    </div>
  );
}
