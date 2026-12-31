import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { BUILTIN_LESSONS } from './data/builtinLessons';
import {
  CELL_SIZE_MAX,
  CELL_SIZE_MIN,
  CELL_SIZE_STEP,
  type AppSettings,
  type CharCell,
  type Lesson,
  type Stroke,
  type ToolMode,
} from './types';
import { countHanziCells, parsePassageToCells } from './utils/pinyin';
import { prefetchLessonStrokeData } from './utils/strokeOrder';
import {
  deleteLessonStrokes,
  loadActiveLessonId,
  loadCustomLessons,
  loadLessonStrokes,
  loadProgressCounts,
  loadSettings,
  saveActiveLessonId,
  saveCustomLessons,
  saveLessonStrokes,
  saveProgressCount,
  saveSettings,
} from './utils/storage';
import { ChunkCanvas } from './components/ChunkCanvas';
import { Toolbar } from './components/Toolbar';
import { LessonDrawer } from './components/LessonDrawer';
import { AddLessonModal } from './components/AddLessonModal';
import { StrokeOrderModal } from './components/StrokeOrderModal';

const ROWS_PER_CHUNK = 5;
const MAX_HISTORY = 60;

function computeTracedHanziCount(lesson: Lesson, strokes: Stroke[]): number {
  const seen = new Set<number>();
  for (const s of strokes) {
    const cell = lesson.cells[s.cellIndex];
    if (cell && !cell.isPunctuation) {
      seen.add(s.cellIndex);
    }
  }
  return seen.size;
}

export const App: React.FC = () => {
  const [customLessons, setCustomLessons] = useState<Lesson[]>(() => loadCustomLessons());
  const allLessons = useMemo<Lesson[]>(() => {
    const numberedCustom = customLessons.map((l, idx) => ({
      ...l,
      number: BUILTIN_LESSONS.length + idx + 1,
      isCustom: true,
    }));
    return [...BUILTIN_LESSONS, ...numberedCustom];
  }, [customLessons]);

  const [activeLessonId, setActiveLessonId] = useState<string>(() => {
    const saved = loadActiveLessonId();
    if (saved && [...BUILTIN_LESSONS, ...loadCustomLessons()].some((l) => l.id === saved)) {
      return saved;
    }
    return BUILTIN_LESSONS[0].id;
  });

  const activeLessonIndex = useMemo(() => {
    const idx = allLessons.findIndex((l) => l.id === activeLessonId);
    return idx >= 0 ? idx : 0;
  }, [allLessons, activeLessonId]);

  const activeLesson = allLessons[activeLessonIndex] ?? BUILTIN_LESSONS[0];

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [tool, setTool] = useState<ToolMode>('pen');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [inspectCell, setInspectCell] = useState<CharCell | null>(null);
  const [offlineToast, setOfflineToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string, autoHideMs?: number) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setOfflineToast(msg);
    if (autoHideMs) {
      toastTimerRef.current = window.setTimeout(() => {
        setOfflineToast(null);
        toastTimerRef.current = null;
      }, autoHideMs);
    }
  }, []);

  // Ensure any previously added custom lessons have all stroke-order data cached offline in IndexedDB
  useEffect(() => {
    if (customLessons.length === 0) return;
    const allCustomCells = customLessons.flatMap((l) => l.cells);
    void prefetchLessonStrokeData(allCustomCells);
  }, [customLessons]);

  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [past, setPast] = useState<Stroke[][]>([]);
  const [future, setFuture] = useState<Stroke[][]>([]);
  const [strokesLoadedFor, setStrokesLoadedFor] = useState<string | null>(null);
  const [progressCounts, setProgressCounts] = useState<Record<string, number>>(() =>
    loadProgressCounts(),
  );

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [sheetWidth, setSheetWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.min(window.innerWidth - 32, 1120) : 960,
  );

  // Measure sheet width to compute crisp column counts for portrait/landscape iPad
  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setSheetWidth(w);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { cols, actualCellPx } = useMemo(() => {
    const gap = 8;
    const clampedTarget = Math.max(CELL_SIZE_MIN, Math.min(CELL_SIZE_MAX, settings.cellSizePx));
    const maxFittingForTwo = Math.max(CELL_SIZE_MIN, Math.floor((sheetWidth - gap) / 2));
    const px = Math.min(clampedTarget, maxFittingForTwo);
    const c = Math.max(2, Math.min(12, Math.floor((sheetWidth + gap) / (px + gap))));
    return { cols: c, actualCellPx: px };
  }, [sheetWidth, settings.cellSizePx]);

  const handleStepCellSize = useCallback((delta: number) => {
    setSettings((prev) => ({
      ...prev,
      cellSizePx: Math.max(
        CELL_SIZE_MIN,
        Math.min(CELL_SIZE_MAX, prev.cellSizePx + delta * CELL_SIZE_STEP),
      ),
    }));
  }, []);

  // Persist active lesson ID
  useEffect(() => {
    saveActiveLessonId(activeLesson.id);
  }, [activeLesson.id]);

  // Persist settings
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Load strokes whenever active lesson changes
  useEffect(() => {
    let cancelled = false;
    setStrokesLoadedFor(null);
    setPast([]);
    setFuture([]);

    loadLessonStrokes(activeLesson.id).then((loaded) => {
      if (cancelled) return;
      setStrokes(loaded);
      setStrokesLoadedFor(activeLesson.id);
      const count = computeTracedHanziCount(activeLesson, loaded);
      saveProgressCount(activeLesson.id, count);
      setProgressCounts((prev) => ({ ...prev, [activeLesson.id]: count }));
    });

    return () => {
      cancelled = true;
    };
  }, [activeLesson]);

  // Auto-save strokes whenever they change for the currently loaded lesson
  useEffect(() => {
    if (strokesLoadedFor !== activeLesson.id) return;
    const traced = computeTracedHanziCount(activeLesson, strokes);
    saveProgressCount(activeLesson.id, traced);
    setProgressCounts((prev) => {
      if ((prev[activeLesson.id] ?? 0) === traced) return prev;
      return { ...prev, [activeLesson.id]: traced };
    });

    const timer = window.setTimeout(() => {
      void saveLessonStrokes(activeLesson.id, strokes);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [strokes, strokesLoadedFor, activeLesson]);

  const commitStrokes = useCallback((updater: (prev: Stroke[]) => Stroke[]) => {
    setStrokes((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      setPast((p) => {
        const updated = [...p, prev];
        return updated.length > MAX_HISTORY ? updated.slice(updated.length - MAX_HISTORY) : updated;
      });
      setFuture([]);
      return next;
    });
  }, []);

  const handleAddStroke = useCallback(
    (stroke: Stroke) => {
      commitStrokes((prev) => [...prev, stroke]);
    },
    [commitStrokes],
  );

  const handleEraseStrokeIds = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      commitStrokes((prev) => {
        const next = prev.filter((s) => !idSet.has(s.id));
        return next.length === prev.length ? prev : next;
      });
    },
    [commitStrokes],
  );

  const handleUndo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      setStrokes((curr) => {
        setFuture((f) => [curr, ...f]);
        return previous;
      });
      return p.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const [next, ...rest] = f;
      setStrokes((curr) => {
        setPast((p) => [...p, curr]);
        return next;
      });
      return rest;
    });
  }, []);

  const handleClearLesson = useCallback(() => {
    commitStrokes((prev) => (prev.length === 0 ? prev : []));
  }, [commitStrokes]);

  // Keyboard shortcuts for desktop testing (Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (addModalOpen || drawerOpen || inspectCell) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addModalOpen, drawerOpen, inspectCell, handleUndo, handleRedo]);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const switchToLesson = useCallback((id: string) => {
    setActiveLessonId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleAddLesson = useCallback(
    (title: string, rawPassage: string) => {
      const cells = parsePassageToCells(rawPassage);
      if (cells.length === 0) return;
      const newLesson: Lesson = {
        id: `custom-${Date.now().toString(36)}`,
        number: BUILTIN_LESSONS.length + customLessons.length + 1,
        title,
        cells,
        isCustom: true,
        createdAt: Date.now(),
      };
      const updated = [...customLessons, newLesson];
      setCustomLessons(updated);
      saveCustomLessons(updated);
      switchToLesson(newLesson.id);

      // Download and save stroke-order data for any new characters right away for 100% offline use
      void prefetchLessonStrokeData(cells, (done, totalToDownload) => {
        if (totalToDownload > 0) {
          showToast(`Saving offline stroke order (${done}/${totalToDownload})...`);
        }
      }).then((summary) => {
        if (summary.downloaded > 0) {
          const msg =
            summary.failed > 0
              ? `Saved ${summary.downloaded} characters offline (${summary.failed} unavailable)`
              : `Saved ${summary.downloaded} new ${summary.downloaded === 1 ? 'character' : 'characters'} for offline stroke order`;
          showToast(msg, 3200);
        } else if (summary.failed > 0) {
          showToast('Saved lesson — connect online once to download new stroke orders', 3600);
        }
      });
    },
    [customLessons, switchToLesson, showToast],
  );

  const handleDeleteCustomLesson = useCallback(
    (id: string) => {
      const updated = customLessons.filter((l) => l.id !== id);
      setCustomLessons(updated);
      saveCustomLessons(updated);
      void deleteLessonStrokes(id);
      setProgressCounts((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      if (activeLessonId === id) {
        setActiveLessonId(BUILTIN_LESSONS[0].id);
      }
    },
    [customLessons, activeLessonId],
  );

  // Split cells into chunks of ROWS_PER_CHUNK rows so each canvas stays lean & crisp on iPad Safari
  const chunks = useMemo(() => {
    const chunkSize = cols * ROWS_PER_CHUNK;
    const list: Array<{ startCellIndex: number; cells: Lesson['cells'] }> = [];
    for (let i = 0; i < activeLesson.cells.length; i += chunkSize) {
      list.push({
        startCellIndex: i,
        cells: activeLesson.cells.slice(i, i + chunkSize),
      });
    }
    return list;
  }, [activeLesson.cells, cols]);

  // Bucket strokes by chunk index so drawing in one chunk never re-renders other chunks
  const strokesByChunk = useMemo(() => {
    const chunkSize = cols * ROWS_PER_CHUNK;
    const buckets: Stroke[][] = Array.from({ length: chunks.length }, () => []);
    for (const s of strokes) {
      const chunkIdx = Math.floor(s.cellIndex / chunkSize);
      if (chunkIdx >= 0 && chunkIdx < buckets.length) {
        buckets[chunkIdx].push(s);
      }
    }
    return buckets;
  }, [strokes, chunks.length, cols]);

  const totalHanzi = useMemo(() => countHanziCells(activeLesson.cells), [activeLesson.cells]);
  const tracedCount = useMemo(
    () => computeTracedHanziCount(activeLesson, strokes),
    [activeLesson, strokes],
  );

  const nextLesson = allLessons[activeLessonIndex + 1];

  return (
    <div className="app-shell">
      <Toolbar
        lesson={activeLesson}
        lessonIndex={activeLessonIndex}
        totalLessons={allLessons.length}
        tracedCount={tracedCount}
        totalHanzi={totalHanzi}
        tool={tool}
        settings={settings}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        hasStrokes={strokes.length > 0}
        onSelectTool={setTool}
        onUpdateSettings={handleUpdateSettings}
        onStepCellSize={handleStepCellSize}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onClearLesson={handleClearLesson}
        onPrevLesson={() => {
          if (activeLessonIndex > 0) switchToLesson(allLessons[activeLessonIndex - 1].id);
        }}
        onNextLesson={() => {
          if (activeLessonIndex < allLessons.length - 1) {
            switchToLesson(allLessons[activeLessonIndex + 1].id);
          }
        }}
        onOpenLessons={() => setDrawerOpen(true)}
        onOpenAddLesson={() => setAddModalOpen(true)}
      />

      <main className="page-main">
        <section className="paper-card">
          <div className="sheet-header">
            <div>
              <div className="sheet-kicker">
                BÀI {activeLesson.number} · {totalHanzi} CHỮ HÁN
              </div>
              <h1 className="sheet-title">{activeLesson.title}</h1>
            </div>
            <div className="pencil-hint">
              {settings.fingerDraw
                ? 'Pencil & finger draw · Two fingers scroll · Tap pinyin for stroke order'
                : 'Apple Pencil draws · Fingers scroll · Tap pinyin for stroke order'}
            </div>
          </div>

          <div ref={sheetRef} className="sheet-chunks">
            {chunks.map((chunk, idx) => (
              <ChunkCanvas
                key={`${activeLesson.id}-${chunk.startCellIndex}-${cols}`}
                cells={chunk.cells}
                startCellIndex={chunk.startCellIndex}
                cols={cols}
                actualCellPx={actualCellPx}
                strokes={strokesByChunk[idx] ?? []}
                tool={tool}
                settings={settings}
                onAddStroke={handleAddStroke}
                onEraseStrokeIds={handleEraseStrokeIds}
                onInspectChar={setInspectCell}
              />
            ))}
          </div>

          {nextLesson && (
            <div className="sheet-footer">
              <button
                type="button"
                className="next-lesson-btn"
                onClick={() => switchToLesson(nextLesson.id)}
              >
                <span>
                  Next: Bài {nextLesson.number} — {nextLesson.title}
                </span>
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </section>
      </main>

      <LessonDrawer
        open={drawerOpen}
        lessons={allLessons}
        activeLessonId={activeLesson.id}
        progressCounts={progressCounts}
        onSelectLesson={switchToLesson}
        onDeleteCustomLesson={handleDeleteCustomLesson}
        onOpenAddLesson={() => setAddModalOpen(true)}
        onClose={() => setDrawerOpen(false)}
      />

      <AddLessonModal
        open={addModalOpen}
        nextLessonNumber={allLessons.length + 1}
        onSave={handleAddLesson}
        onClose={() => setAddModalOpen(false)}
      />

      <StrokeOrderModal
        cell={inspectCell}
        speed={settings.strokeSpeed}
        onChangeSpeed={(strokeSpeed) => handleUpdateSettings({ strokeSpeed })}
        onClose={() => setInspectCell(null)}
      />

      {offlineToast && (
        <div className="offline-toast" role="status" aria-live="polite">
          {offlineToast}
        </div>
      )}
    </div>
  );
};
