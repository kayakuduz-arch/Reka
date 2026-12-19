import {
  Circle,
  Eraser,
  Minus,
  PaintBucket,
  Pencil,
  Redo2,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  DRAWGUESS_BRUSH_SIZES,
  DRAWGUESS_COLOR_PALETTE,
  type DrawBroadcastPacket,
  type DrawCommand,
  type DrawGuessTool,
} from './types';

export const CANVAS_LOGICAL_W = 960;
export const CANVAS_LOGICAL_H = 600;

export interface DrawGuessCanvasHandle {
  applyRemotePacket: (packet: DrawBroadcastPacket) => void;
  getCommands: () => DrawCommand[];
  resetCanvas: () => void;
  captureSnapshot: () => string | null;
}

interface DrawGuessCanvasProps {
  canDraw: boolean;
  onEmitPacket?: (packet: DrawBroadcastPacket) => void;
}

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

function floodFillCanvas(
  ctx: CanvasRenderingContext2D,
  normX: number,
  normY: number,
  fillHex: string
) {
  const w = CANVAS_LOGICAL_W;
  const h = CANVAS_LOGICAL_H;
  const sx = Math.max(0, Math.min(w - 1, Math.round(normX * w)));
  const sy = Math.max(0, Math.min(h - 1, Math.round(normY * h)));

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const startOffset = (sy * w + sx) * 4;
  const sr = data[startOffset];
  const sg = data[startOffset + 1];
  const sb = data[startOffset + 2];

  const [fr, fg, fb, fa] = hexToRgba(fillHex);
  if (Math.abs(sr - fr) < 4 && Math.abs(sg - fg) < 4 && Math.abs(sb - fb) < 4) {
    return;
  }

  const tol = 38;
  const matchesStart = (pos: number) =>
    Math.abs(data[pos] - sr) <= tol &&
    Math.abs(data[pos + 1] - sg) <= tol &&
    Math.abs(data[pos + 2] - sb) <= tol;

  const visited = new Uint8Array(w * h);
  const stack: number[] = [sx, sy];

  while (stack.length > 0) {
    const cy = stack.pop()!;
    let cx = stack.pop()!;

    while (cx >= 0 && !visited[cy * w + cx] && matchesStart((cy * w + cx) * 4)) {
      cx -= 1;
    }
    cx += 1;

    let spanAbove = false;
    let spanBelow = false;

    while (cx < w && !visited[cy * w + cx] && matchesStart((cy * w + cx) * 4)) {
      const idx = cy * w + cx;
      visited[idx] = 1;
      const p = idx * 4;
      data[p] = fr;
      data[p + 1] = fg;
      data[p + 2] = fb;
      data[p + 3] = fa;

      if (cy > 0) {
        const upIdx = (cy - 1) * w + cx;
        const upMatch = !visited[upIdx] && matchesStart(upIdx * 4);
        if (!spanAbove && upMatch) {
          stack.push(cx, cy - 1);
          spanAbove = true;
        } else if (spanAbove && !upMatch) {
          spanAbove = false;
        }
      }
      if (cy < h - 1) {
        const dnIdx = (cy + 1) * w + cx;
        const dnMatch = !visited[dnIdx] && matchesStart(dnIdx * 4);
        if (!spanBelow && dnMatch) {
          stack.push(cx, cy + 1);
          spanBelow = true;
        } else if (spanBelow && !dnMatch) {
          spanBelow = false;
        }
      }
      cx += 1;
    }
  }

  ctx.putImageData(img, 0, 0);
}

function paintCommand(ctx: CanvasRenderingContext2D, cmd: DrawCommand) {
  if (cmd.kind === 'fill') {
    floodFillCanvas(ctx, cmd.x, cmd.y, cmd.color);
    return;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = cmd.size;
  ctx.strokeStyle = cmd.kind === 'stroke' && cmd.tool === 'eraser' ? '#ffffff' : cmd.color;

  if (cmd.kind === 'stroke') {
    const pts = cmd.points;
    if (pts.length === 0) {
      ctx.restore();
      return;
    }
    ctx.beginPath();
    if (pts.length === 1) {
      const [x, y] = pts[0];
      ctx.fillStyle = ctx.strokeStyle;
      ctx.arc(x * CANVAS_LOGICAL_W, y * CANVAS_LOGICAL_H, cmd.size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.moveTo(pts[0][0] * CANVAS_LOGICAL_W, pts[0][1] * CANVAS_LOGICAL_H);
      for (let i = 1; i < pts.length - 1; i += 1) {
        const xc = ((pts[i][0] + pts[i + 1][0]) / 2) * CANVAS_LOGICAL_W;
        const yc = ((pts[i][1] + pts[i + 1][1]) / 2) * CANVAS_LOGICAL_H;
        ctx.quadraticCurveTo(
          pts[i][0] * CANVAS_LOGICAL_W,
          pts[i][1] * CANVAS_LOGICAL_H,
          xc,
          yc
        );
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last[0] * CANVAS_LOGICAL_W, last[1] * CANVAS_LOGICAL_H);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Şekil araçları (çizgi, dikdörtgen, daire)
  const x1 = cmd.x1 * CANVAS_LOGICAL_W;
  const y1 = cmd.y1 * CANVAS_LOGICAL_H;
  const x2 = cmd.x2 * CANVAS_LOGICAL_W;
  const y2 = cmd.y2 * CANVAS_LOGICAL_H;

  ctx.beginPath();
  if (cmd.tool === 'line') {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  } else if (cmd.tool === 'rect') {
    ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  } else if (cmd.tool === 'circle') {
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const rx = Math.max(1, Math.abs(x2 - x1) / 2);
    const ry = Math.max(1, Math.abs(y2 - y1) / 2);
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.restore();
}

export const DrawGuessCanvas = forwardRef<DrawGuessCanvasHandle, DrawGuessCanvasProps>(
  function DrawGuessCanvas({ canDraw, onEmitPacket }, ref) {
    const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

    const [tool, setTool] = useState<DrawGuessTool>('pen');
    const [color, setColor] = useState<string>('#0f172a');
    const [brushSize, setBrushSize] = useState<number>(7);
    const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });

    const commandsRef = useRef<DrawCommand[]>([]);
    const redoStackRef = useRef<DrawCommand[]>([]);
    const remoteLiveStrokeRef = useRef<{
      id: string;
      tool: 'pen' | 'eraser';
      color: string;
      size: number;
      lastPt: [number, number];
    } | null>(null);

    const drawingRef = useRef<{
      active: boolean;
      cmdId: string;
      points: Array<[number, number]>;
      pendingBatch: Array<[number, number]>;
      lastFlushMs: number;
      startPt: [number, number];
    }>({
      active: false,
      cmdId: '',
      points: [],
      pendingBatch: [],
      lastFlushMs: 0,
      startPt: [0, 0],
    });

    const onEmitRef = useRef(onEmitPacket);
    onEmitRef.current = onEmitPacket;

    const clearWhite = useCallback((ctx: CanvasRenderingContext2D) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, CANVAS_LOGICAL_W, CANVAS_LOGICAL_H);
    }, []);

    const redrawAll = useCallback(() => {
      const canvas = baseCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      clearWhite(ctx);
      for (const cmd of commandsRef.current) {
        paintCommand(ctx, cmd);
      }
      setHistoryCounts({
        undo: commandsRef.current.length,
        redo: redoStackRef.current.length,
      });
    }, [clearWhite]);

    useEffect(() => {
      redrawAll();
    }, [redrawAll]);

    const clearPreview = useCallback(() => {
      const pCanvas = previewCanvasRef.current;
      if (!pCanvas) return;
      const pCtx = pCanvas.getContext('2d');
      pCtx?.clearRect(0, 0, CANVAS_LOGICAL_W, CANVAS_LOGICAL_H);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        applyRemotePacket(packet) {
          const canvas = baseCanvasRef.current;
          const ctx = canvas?.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;

          if (packet.type === 'stroke_start') {
            remoteLiveStrokeRef.current = {
              id: packet.id,
              tool: packet.tool,
              color: packet.color,
              size: packet.size,
              lastPt: packet.pt,
            };
            paintCommand(ctx, {
              id: packet.id,
              kind: 'stroke',
              tool: packet.tool,
              color: packet.color,
              size: packet.size,
              points: [packet.pt],
            });
          } else if (packet.type === 'stroke_points') {
            const live = remoteLiveStrokeRef.current;
            if (!live || live.id !== packet.id || packet.pts.length === 0) return;
            const seg: Array<[number, number]> = [live.lastPt, ...packet.pts];
            paintCommand(ctx, {
              id: packet.id,
              kind: 'stroke',
              tool: live.tool,
              color: live.color,
              size: live.size,
              points: seg,
            });
            live.lastPt = packet.pts[packet.pts.length - 1];
          } else if (packet.type === 'commit_cmd') {
            remoteLiveStrokeRef.current = null;
            commandsRef.current.push(packet.cmd);
            redoStackRef.current = [];
            paintCommand(ctx, packet.cmd);
            setHistoryCounts({ undo: commandsRef.current.length, redo: 0 });
          } else if (packet.type === 'undo') {
            commandsRef.current = commandsRef.current.slice(0, Math.max(0, packet.count));
            redrawAll();
          } else if (packet.type === 'redo') {
            commandsRef.current.push(packet.cmd);
            paintCommand(ctx, packet.cmd);
            setHistoryCounts({ undo: commandsRef.current.length, redo: 0 });
          } else if (packet.type === 'clear') {
            commandsRef.current = [];
            redoStackRef.current = [];
            redrawAll();
          } else if (packet.type === 'sync_state') {
            commandsRef.current = [...packet.commands];
            redoStackRef.current = [];
            redrawAll();
          }
        },
        getCommands() {
          return [...commandsRef.current];
        },
        resetCanvas() {
          commandsRef.current = [];
          redoStackRef.current = [];
          remoteLiveStrokeRef.current = null;
          clearPreview();
          redrawAll();
        },
        captureSnapshot() {
          return baseCanvasRef.current?.toDataURL('image/png') ?? null;
        },
      }),
      [clearPreview, redrawAll]
    );

    const getNormalizedPoint = (ev: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
      const rect = ev.currentTarget.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
      const ny = Math.max(0, Math.min(1, (ev.clientY - rect.top) / Math.max(1, rect.height)));
      return [Number(nx.toFixed(4)), Number(ny.toFixed(4))];
    };

    const handlePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
      if (!canDraw) return;
      ev.currentTarget.setPointerCapture(ev.pointerId);
      const pt = getNormalizedPoint(ev);
      const ctx = baseCanvasRef.current?.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const cmdId = `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      if (tool === 'bucket') {
        const fillCmd: DrawCommand = {
          id: cmdId,
          kind: 'fill',
          color,
          x: pt[0],
          y: pt[1],
        };
        commandsRef.current.push(fillCmd);
        redoStackRef.current = [];
        paintCommand(ctx, fillCmd);
        setHistoryCounts({ undo: commandsRef.current.length, redo: 0 });
        onEmitRef.current?.({ type: 'commit_cmd', cmd: fillCmd });
        return;
      }

      drawingRef.current = {
        active: true,
        cmdId,
        points: [pt],
        pendingBatch: [],
        lastFlushMs: performance.now(),
        startPt: pt,
      };

      if (tool === 'pen' || tool === 'eraser') {
        paintCommand(ctx, {
          id: cmdId,
          kind: 'stroke',
          tool,
          color,
          size: brushSize,
          points: [pt],
        });
        onEmitRef.current?.({
          type: 'stroke_start',
          id: cmdId,
          tool,
          color,
          size: brushSize,
          pt,
        });
      }
    };

    const handlePointerMove = (ev: React.PointerEvent<HTMLCanvasElement>) => {
      if (!canDraw || !drawingRef.current.active) return;
      const pt = getNormalizedPoint(ev);
      const st = drawingRef.current;

      if (tool === 'pen' || tool === 'eraser') {
        const prevPt = st.points[st.points.length - 1];
        const dist = Math.hypot(pt[0] - prevPt[0], pt[1] - prevPt[1]);
        if (dist < 0.002) return;

        st.points.push(pt);
        st.pendingBatch.push(pt);

        const ctx = baseCanvasRef.current?.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          paintCommand(ctx, {
            id: st.cmdId,
            kind: 'stroke',
            tool,
            color,
            size: brushSize,
            points: [prevPt, pt],
          });
        }

        const now = performance.now();
        if (now - st.lastFlushMs >= 24 && st.pendingBatch.length > 0) {
          onEmitRef.current?.({
            type: 'stroke_points',
            id: st.cmdId,
            pts: st.pendingBatch,
          });
          st.pendingBatch = [];
          st.lastFlushMs = now;
        }
        return;
      }

      // Şekil önizlemesi (çizgi, dikdörtgen, daire)
      const pCtx = previewCanvasRef.current?.getContext('2d');
      if (pCtx) {
        pCtx.clearRect(0, 0, CANVAS_LOGICAL_W, CANVAS_LOGICAL_H);
        paintCommand(pCtx, {
          id: st.cmdId,
          kind: 'shape',
          tool: tool as 'line' | 'rect' | 'circle',
          color,
          size: brushSize,
          x1: st.startPt[0],
          y1: st.startPt[1],
          x2: pt[0],
          y2: pt[1],
        });
      }
    };

    const finishPointer = (ev: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawingRef.current.active) return;
      const pt = getNormalizedPoint(ev);
      const st = drawingRef.current;
      drawingRef.current.active = false;
      clearPreview();

      const ctx = baseCanvasRef.current?.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      if (tool === 'pen' || tool === 'eraser') {
        if (st.pendingBatch.length > 0) {
          onEmitRef.current?.({
            type: 'stroke_points',
            id: st.cmdId,
            pts: st.pendingBatch,
          });
          st.pendingBatch = [];
        }
        const finalCmd: DrawCommand = {
          id: st.cmdId,
          kind: 'stroke',
          tool,
          color,
          size: brushSize,
          points: st.points,
        };
        commandsRef.current.push(finalCmd);
        redoStackRef.current = [];
        setHistoryCounts({ undo: commandsRef.current.length, redo: 0 });
        onEmitRef.current?.({ type: 'commit_cmd', cmd: finalCmd });
        return;
      }

      if (tool === 'line' || tool === 'rect' || tool === 'circle') {
        const shapeCmd: DrawCommand = {
          id: st.cmdId,
          kind: 'shape',
          tool,
          color,
          size: brushSize,
          x1: st.startPt[0],
          y1: st.startPt[1],
          x2: pt[0],
          y2: pt[1],
        };
        commandsRef.current.push(shapeCmd);
        redoStackRef.current = [];
        paintCommand(ctx, shapeCmd);
        setHistoryCounts({ undo: commandsRef.current.length, redo: 0 });
        onEmitRef.current?.({ type: 'commit_cmd', cmd: shapeCmd });
      }
    };

    const handleUndo = () => {
      if (!canDraw || commandsRef.current.length === 0) return;
      const popped = commandsRef.current.pop()!;
      redoStackRef.current.push(popped);
      redrawAll();
      onEmitRef.current?.({ type: 'undo', count: commandsRef.current.length });
    };

    const handleRedo = () => {
      if (!canDraw || redoStackRef.current.length === 0) return;
      const restored = redoStackRef.current.pop()!;
      commandsRef.current.push(restored);
      redrawAll();
      onEmitRef.current?.({ type: 'redo', cmd: restored });
    };

    const handleClear = () => {
      if (!canDraw) return;
      commandsRef.current = [];
      redoStackRef.current = [];
      clearPreview();
      redrawAll();
      onEmitRef.current?.({ type: 'clear' });
    };

    return (
      <div className="reka-dg-canvas-shell">
        <div className="reka-dg-canvas-frame">
          <canvas
            ref={baseCanvasRef}
            width={CANVAS_LOGICAL_W}
            height={CANVAS_LOGICAL_H}
            className="reka-dg-canvas-el"
          />
          <canvas
            ref={previewCanvasRef}
            width={CANVAS_LOGICAL_W}
            height={CANVAS_LOGICAL_H}
            className={`reka-dg-canvas-overlay ${canDraw ? 'is-drawable' : ''}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishPointer}
            onPointerCancel={finishPointer}
          />
        </div>

        {/* ÇİZİM ARAÇ ÇUBUĞU (Yalnızca çizen oyuncuya aktif, diğerlerine kilitli bilgi) */}
        {canDraw && (
          <div className="reka-dg-toolbar" aria-label="Çizim araçları">
            <div className="reka-dg-tools-row">
              <div className="reka-dg-tool-group">
                <button
                  type="button"
                  className={`reka-dg-tool-btn ${tool === 'pen' ? 'is-active' : ''}`}
                  onClick={() => setTool('pen')}
                  title="Kalem"
                >
                  <Pencil size={17} />
                </button>
                <button
                  type="button"
                  className={`reka-dg-tool-btn ${tool === 'eraser' ? 'is-active' : ''}`}
                  onClick={() => setTool('eraser')}
                  title="Silgi"
                >
                  <Eraser size={17} />
                </button>
                <button
                  type="button"
                  className={`reka-dg-tool-btn ${tool === 'bucket' ? 'is-active' : ''}`}
                  onClick={() => setTool('bucket')}
                  title="Boya Kovası"
                >
                  <PaintBucket size={17} />
                </button>
                <button
                  type="button"
                  className={`reka-dg-tool-btn ${tool === 'line' ? 'is-active' : ''}`}
                  onClick={() => setTool('line')}
                  title="Düz Çizgi"
                >
                  <Minus size={17} style={{ transform: 'rotate(-35deg)' }} />
                </button>
                <button
                  type="button"
                  className={`reka-dg-tool-btn ${tool === 'rect' ? 'is-active' : ''}`}
                  onClick={() => setTool('rect')}
                  title="Dikdörtgen"
                >
                  <Square size={16} />
                </button>
                <button
                  type="button"
                  className={`reka-dg-tool-btn ${tool === 'circle' ? 'is-active' : ''}`}
                  onClick={() => setTool('circle')}
                  title="Daire"
                >
                  <Circle size={16} />
                </button>
              </div>

              {/* Fırça Boyutları */}
              <div className="reka-dg-size-group" aria-label="Fırça kalınlığı">
                {DRAWGUESS_BRUSH_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    className={`reka-dg-size-btn ${brushSize === sz ? 'is-active' : ''}`}
                    onClick={() => setBrushSize(sz)}
                    title={`Kalınlık ${sz}`}
                  >
                    <span
                      style={{
                        width: Math.max(5, Math.min(18, sz * 0.65)),
                        height: Math.max(5, Math.min(18, sz * 0.65)),
                        background: tool === 'eraser' ? '#64748b' : color,
                      }}
                    />
                  </button>
                ))}
              </div>

              {/* Geri Al / Yinele / Temizle */}
              <div className="reka-dg-tool-group">
                <button
                  type="button"
                  className="reka-dg-tool-btn"
                  disabled={historyCounts.undo === 0}
                  onClick={handleUndo}
                  title="Geri Al"
                >
                  <Undo2 size={16} />
                </button>
                <button
                  type="button"
                  className="reka-dg-tool-btn"
                  disabled={historyCounts.redo === 0}
                  onClick={handleRedo}
                  title="Yinele"
                >
                  <Redo2 size={16} />
                </button>
                <button
                  type="button"
                  className="reka-dg-tool-btn reka-dg-tool-btn--danger"
                  onClick={handleClear}
                  title="Tüm Çizimi Temizle"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>

            {/* 24 Renkli Palet */}
            <div className="reka-dg-palette" aria-label="Renk paleti">
              {DRAWGUESS_COLOR_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`reka-dg-swatch ${color === hex && tool !== 'eraser' ? 'is-active' : ''}`}
                  style={{ background: hex }}
                  onClick={() => {
                    setColor(hex);
                    if (tool === 'eraser') setTool('pen');
                  }}
                  aria-label={`Renk ${hex}`}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }
);
