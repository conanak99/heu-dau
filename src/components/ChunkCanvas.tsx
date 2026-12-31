import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import {
  FADE_OPACITIES,
  PEN_WIDTH_RATIOS,
  type AppSettings,
  type CharCell,
  type Stroke,
  type StrokePoint,
  type ToolMode,
} from '../types';

interface BoxRect {
  left: number;
  top: number;
  size: number;
}

interface ChunkCanvasProps {
  cells: CharCell[];
  startCellIndex: number;
  cols: number;
  actualCellPx: number;
  strokes: Stroke[];
  tool: ToolMode;
  settings: AppSettings;
  onAddStroke: (stroke: Stroke) => void;
  onEraseStrokeIds: (ids: string[]) => void;
  onInspectChar: (cell: CharCell) => void;
}

function distToSegmentSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const ex = px - x1;
    const ey = py - y1;
    return ex * ex + ey * ey;
  }
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  const ex = px - projX;
  const ey = py - projY;
  return ex * ex + ey * ey;
}

function drawStrokeOnCtx(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  rect: BoxRect,
): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  const baseWidth = Math.max(1.5, stroke.widthRatio * rect.size);
  ctx.fillStyle = stroke.color;
  ctx.strokeStyle = stroke.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const toX = (pt: StrokePoint) => rect.left + pt.dx * rect.size;
  const toY = (pt: StrokePoint) => rect.top + pt.dy * rect.size;
  const widthFor = (p: number) => {
    const clamped = Math.max(0.05, Math.min(1, p));
    return baseWidth * (0.55 + Math.pow(clamped, 0.85) * 0.9);
  };

  if (pts.length === 1) {
    const w = widthFor(pts[0].p);
    ctx.beginPath();
    ctx.arc(toX(pts[0]), toY(pts[0]), w * 0.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  let prevX = toX(pts[0]);
  let prevY = toY(pts[0]);
  let prevMidX = prevX;
  let prevMidY = prevY;
  let smoothW = widthFor(pts[0].p);

  for (let i = 1; i < pts.length; i++) {
    const currX = toX(pts[i]);
    const currY = toY(pts[i]);
    const midX = (prevX + currX) * 0.5;
    const midY = (prevY + currY) * 0.5;
    const targetW = widthFor(pts[i].p);
    smoothW = smoothW * 0.65 + targetW * 0.35;

    ctx.lineWidth = smoothW;
    ctx.beginPath();
    ctx.moveTo(prevMidX, prevMidY);
    ctx.quadraticCurveTo(prevX, prevY, midX, midY);
    ctx.stroke();

    prevX = currX;
    prevY = currY;
    prevMidX = midX;
    prevMidY = midY;
  }

  // Final half-segment to exact last point
  ctx.lineWidth = smoothW;
  ctx.beginPath();
  ctx.moveTo(prevMidX, prevMidY);
  ctx.lineTo(prevX, prevY);
  ctx.stroke();
}

export const ChunkCanvas: React.FC<ChunkCanvasProps> = React.memo(
  ({
    cells,
    startCellIndex,
    cols,
    actualCellPx,
    strokes,
    tool,
    settings,
    onAddStroke,
    onEraseStrokeIds,
    onInspectChar,
  }) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const boxRectsRef = useRef<BoxRect[]>([]);
    const canvasSizeRef = useRef<{ w: number; h: number; dpr: number }>({
      w: 0,
      h: 0,
      dpr: 1,
    });

    const activeStrokeRef = useRef<Stroke | null>(null);
    const activePointerIdRef = useRef<number | null>(null);
    const isErasingRef = useRef(false);
    const erasedInDragRef = useRef<Set<string>>(new Set());
    const fingerTapRef = useRef<{
      pointerId: number;
      startX: number;
      startY: number;
      startTime: number;
      localIdx: number;
    } | null>(null);

    // Keep latest props in refs for zero-lag native listeners
    const strokesRef = useRef(strokes);
    strokesRef.current = strokes;
    const settingsRef = useRef(settings);
    settingsRef.current = settings;
    const toolRef = useRef(tool);
    toolRef.current = tool;

    const redraw = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { w, h, dpr } = canvasSizeRef.current;
      if (w === 0 || h === 0) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const rects = boxRectsRef.current;
      const erasedSet = erasedInDragRef.current;

      for (const stroke of strokesRef.current) {
        if (erasedSet.has(stroke.id)) continue;
        const localIdx = stroke.cellIndex - startCellIndex;
        const rect = rects[localIdx];
        if (rect) {
          drawStrokeOnCtx(ctx, stroke, rect);
        }
      }

      const active = activeStrokeRef.current;
      if (active) {
        const localIdx = active.cellIndex - startCellIndex;
        const rect = rects[localIdx];
        if (rect) {
          drawStrokeOnCtx(ctx, active, rect);
        }
      }
    }, [startCellIndex]);

    const measureAndResize = useCallback(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      const cRect = container.getBoundingClientRect();
      const w = Math.round(cRect.width);
      const h = Math.round(cRect.height);
      if (w === 0 || h === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      canvasSizeRef.current = { w, h, dpr };

      const boxEls = container.querySelectorAll<HTMLElement>('[data-box-idx]');
      const rects: BoxRect[] = new Array(cells.length);
      boxEls.forEach((el) => {
        const idx = Number(el.dataset.boxIdx);
        const r = el.getBoundingClientRect();
        rects[idx] = {
          left: r.left - cRect.left,
          top: r.top - cRect.top,
          size: r.width,
        };
      });
      boxRectsRef.current = rects;
      redraw();
    }, [cells.length, redraw]);

    useLayoutEffect(() => {
      measureAndResize();
    }, [measureAndResize, cols, actualCellPx, cells]);

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const observer = new ResizeObserver(() => {
        measureAndResize();
      });
      observer.observe(container);
      return () => observer.disconnect();
    }, [measureAndResize]);

    useEffect(() => {
      redraw();
    }, [strokes, redraw]);

    // iPadOS Safari palm-rejection & Apple Pencil scroll lock:
    // Only preventDefault on touchstart/touchmove when stylus is detected,
    // OR when fingerDraw is enabled with a single finger (2-finger touch still scrolls).
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const handleTouch = (e: TouchEvent) => {
        const hasStylus = Array.from(e.touches).some(
          (t) => (t as Touch & { touchType?: string }).touchType === 'stylus',
        );
        if (hasStylus) {
          e.preventDefault();
          return;
        }
        if (settingsRef.current.fingerDraw && e.touches.length === 1) {
          e.preventDefault();
        }
      };

      canvas.addEventListener('touchstart', handleTouch, { passive: false });
      canvas.addEventListener('touchmove', handleTouch, { passive: false });
      return () => {
        canvas.removeEventListener('touchstart', handleTouch);
        canvas.removeEventListener('touchmove', handleTouch);
      };
    }, []);

    const findAnchorLocalIndex = (x: number, y: number): number => {
      const rects = boxRectsRef.current;
      let bestIdx = 0;
      let bestDistSq = Infinity;

      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        if (!r) continue;
        if (x >= r.left && x <= r.left + r.size && y >= r.top && y <= r.top + r.size) {
          return i;
        }
        const cx = r.left + r.size * 0.5;
        const cy = r.top + r.size * 0.5;
        const dSq = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      return bestIdx;
    };

    const eraseAtPoint = (x: number, y: number) => {
      const rects = boxRectsRef.current;
      const sampleSize = rects[0]?.size ?? 100;
      const hitRadius = Math.max(14, sampleSize * 0.16);
      const hitRadiusSq = hitRadius * hitRadius;
      let hitAny = false;

      for (const stroke of strokesRef.current) {
        if (erasedInDragRef.current.has(stroke.id)) continue;
        const localIdx = stroke.cellIndex - startCellIndex;
        const rect = rects[localIdx];
        if (!rect) continue;

        const pts = stroke.points;
        if (pts.length === 1) {
          const px = rect.left + pts[0].dx * rect.size;
          const py = rect.top + pts[0].dy * rect.size;
          if ((x - px) * (x - px) + (y - py) * (y - py) <= hitRadiusSq) {
            erasedInDragRef.current.add(stroke.id);
            hitAny = true;
          }
          continue;
        }

        for (let i = 1; i < pts.length; i++) {
          const x1 = rect.left + pts[i - 1].dx * rect.size;
          const y1 = rect.top + pts[i - 1].dy * rect.size;
          const x2 = rect.left + pts[i].dx * rect.size;
          const y2 = rect.top + pts[i].dy * rect.size;
          if (distToSegmentSq(x, y, x1, y1, x2, y2) <= hitRadiusSq) {
            erasedInDragRef.current.add(stroke.id);
            hitAny = true;
            break;
          }
        }
      }

      if (hitAny) {
        redraw();
      }
    };

    const canDrawWithPointer = (e: React.PointerEvent<HTMLCanvasElement>): boolean => {
      if (e.pointerType === 'pen') return true;
      if (e.pointerType === 'mouse') return e.button === 0 || e.buttons === 1;
      if (e.pointerType === 'touch') return settingsRef.current.fingerDraw;
      return false;
    };

    const getLocalCoords = (
      clientX: number,
      clientY: number,
    ): { x: number; y: number } => {
      const rect = canvasRef.current!.getBoundingClientRect();
      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    };

    const normalizePressure = (e: PointerEvent | React.PointerEvent): number => {
      if (e.pointerType === 'pen' && e.pressure > 0) {
        return e.pressure;
      }
      return 0.52;
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!canDrawWithPointer(e)) {
        // In default Apple Pencil mode, track a quick single-finger tap on a Hanzi box
        // so tapping a character with a finger opens stroke order without blocking scroll.
        if (e.pointerType === 'touch' && e.isPrimary && !settingsRef.current.fingerDraw) {
          const { x, y } = getLocalCoords(e.clientX, e.clientY);
          const rects = boxRectsRef.current;
          for (let i = 0; i < rects.length; i++) {
            const r = rects[i];
            if (r && x >= r.left && x <= r.left + r.size && y >= r.top && y <= r.top + r.size) {
              if (cells[i] && !cells[i].isPunctuation) {
                fingerTapRef.current = {
                  pointerId: e.pointerId,
                  startX: e.clientX,
                  startY: e.clientY,
                  startTime: Date.now(),
                  localIdx: i,
                };
              }
              break;
            }
          }
        }
        return;
      }
      if (activePointerIdRef.current !== null) return;

      e.preventDefault();
      const canvas = canvasRef.current;
      if (!canvas) return;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture not supported
      }
      activePointerIdRef.current = e.pointerId;

      const { x, y } = getLocalCoords(e.clientX, e.clientY);
      const isBarrelEraser = e.pointerType === 'pen' && (e.button === 5 || e.buttons === 32);
      const erasing = toolRef.current === 'eraser' || isBarrelEraser;

      if (erasing) {
        isErasingRef.current = true;
        erasedInDragRef.current = new Set();
        eraseAtPoint(x, y);
        return;
      }

      isErasingRef.current = false;
      const localIdx = findAnchorLocalIndex(x, y);
      const boxRect = boxRectsRef.current[localIdx];
      if (!boxRect || boxRect.size <= 0) return;

      const newStroke: Stroke = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        cellIndex: startCellIndex + localIdx,
        color: settingsRef.current.inkColor,
        widthRatio: PEN_WIDTH_RATIOS[settingsRef.current.penThickness],
        points: [
          {
            dx: (x - boxRect.left) / boxRect.size,
            dy: (y - boxRect.top) / boxRect.size,
            p: normalizePressure(e),
          },
        ],
      };

      activeStrokeRef.current = newStroke;
      redraw();
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (fingerTapRef.current && fingerTapRef.current.pointerId === e.pointerId) {
        if (
          Math.hypot(
            e.clientX - fingerTapRef.current.startX,
            e.clientY - fingerTapRef.current.startY,
          ) > 10
        ) {
          fingerTapRef.current = null;
        }
      }
      if (activePointerIdRef.current !== e.pointerId) return;
      e.preventDefault();

      const nativeEvt = e.nativeEvent as PointerEvent;
      const coalesced =
        typeof nativeEvt.getCoalescedEvents === 'function'
          ? nativeEvt.getCoalescedEvents()
          : [nativeEvt];
      const eventsToProcess = coalesced.length > 0 ? coalesced : [nativeEvt];

      if (isErasingRef.current) {
        for (const pe of eventsToProcess) {
          const { x, y } = getLocalCoords(pe.clientX, pe.clientY);
          eraseAtPoint(x, y);
        }
        return;
      }

      const active = activeStrokeRef.current;
      if (!active) return;

      const localIdx = active.cellIndex - startCellIndex;
      const boxRect = boxRectsRef.current[localIdx];
      if (!boxRect || boxRect.size <= 0) return;

      let added = false;
      for (const pe of eventsToProcess) {
        const { x, y } = getLocalCoords(pe.clientX, pe.clientY);
        const dx = (x - boxRect.left) / boxRect.size;
        const dy = (y - boxRect.top) / boxRect.size;
        const last = active.points[active.points.length - 1];
        const distPx = Math.hypot((dx - last.dx) * boxRect.size, (dy - last.dy) * boxRect.size);
        // Filter sub-pixel jitter while keeping curves ultra-responsive
        if (distPx >= 1.2) {
          active.points.push({
            dx,
            dy,
            p: normalizePressure(pe),
          });
          added = true;
        }
      }

      if (added) {
        redraw();
      }
    };

    const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (fingerTapRef.current && fingerTapRef.current.pointerId === e.pointerId) {
        const tap = fingerTapRef.current;
        fingerTapRef.current = null;
        if (
          e.type === 'pointerup' &&
          Date.now() - tap.startTime < 320 &&
          Math.hypot(e.clientX - tap.startX, e.clientY - tap.startY) <= 10
        ) {
          const tappedCell = cells[tap.localIdx];
          if (tappedCell && !tappedCell.isPunctuation) {
            onInspectChar(tappedCell);
          }
        }
      }
      if (activePointerIdRef.current !== e.pointerId) return;
      activePointerIdRef.current = null;

      try {
        canvasRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }

      if (isErasingRef.current) {
        isErasingRef.current = false;
        const ids = Array.from(erasedInDragRef.current);
        erasedInDragRef.current = new Set();
        if (ids.length > 0) {
          onEraseStrokeIds(ids);
        } else {
          redraw();
        }
        return;
      }

      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      if (finished && finished.points.length > 0) {
        onAddStroke(finished);
      } else {
        redraw();
      }
    };

    const fadeOpacity = FADE_OPACITIES[settings.fadeLevel];

    return (
      <div
        ref={containerRef}
        className="chunk-container"
        style={{
          gridTemplateColumns: `repeat(${cols}, ${actualCellPx}px)`,
        }}
      >
        {cells.map((cell, localIdx) => (
          <div key={startCellIndex + localIdx} className="char-cell">
            <div
              data-box-idx={localIdx}
              className={`trace-box ${cell.isPunctuation ? 'trace-box--punct' : ''} ${
                settings.showGrid && !cell.isPunctuation ? 'trace-box--grid' : ''
              }`}
            >
              {settings.showGrid && !cell.isPunctuation && (
                <svg
                  className="tianzige-svg"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <line x1="50" y1="0" x2="50" y2="100" className="guide-cross" />
                  <line x1="0" y1="50" x2="100" y2="50" className="guide-cross" />
                  <line x1="0" y1="0" x2="100" y2="100" className="guide-diag" />
                  <line x1="100" y1="0" x2="0" y2="100" className="guide-diag" />
                </svg>
              )}
              <span
                className={`trace-char ${cell.isPunctuation ? 'trace-char--punct' : ''}`}
                style={{ opacity: cell.isPunctuation ? Math.min(0.65, fadeOpacity + 0.22) : fadeOpacity }}
              >
                {cell.char}
              </span>
            </div>
            {cell.isPunctuation ? (
              <div className="cell-pinyin" aria-hidden="true">
                {'\u00A0'}
              </div>
            ) : (
              <button
                type="button"
                className="cell-pinyin cell-pinyin--btn"
                onClick={() => onInspectChar(cell)}
                title={`Watch stroke order for ${cell.char} (${cell.pinyin})`}
                aria-label={`Stroke order for ${cell.char} (${cell.pinyin})`}
              >
                {cell.pinyin}
              </button>
            )}
          </div>
        ))}

        <canvas
          ref={canvasRef}
          className={`chunk-canvas ${tool === 'eraser' ? 'chunk-canvas--eraser' : ''}`}
          style={{ touchAction: settings.fingerDraw ? 'pinch-zoom' : 'pan-y' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointer}
          onPointerCancel={finishPointer}
        />
      </div>
    );
  },
);

ChunkCanvas.displayName = 'ChunkCanvas';
