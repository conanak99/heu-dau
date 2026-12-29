import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Hand,
  Minus,
  PenTool,
  Plus,
  Redo2,
  SlidersHorizontal,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  CELL_SIZE_DEFAULT,
  CELL_SIZE_MAX,
  CELL_SIZE_MIN,
  INK_COLORS,
  type AppSettings,
  type FadeLevel,
  type Lesson,
  type PenThickness,
  type ToolMode,
} from '../types';

interface ToolbarProps {
  lesson: Lesson;
  lessonIndex: number;
  totalLessons: number;
  tracedCount: number;
  totalHanzi: number;
  tool: ToolMode;
  settings: AppSettings;
  canUndo: boolean;
  canRedo: boolean;
  hasStrokes: boolean;
  onSelectTool: (tool: ToolMode) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onStepCellSize: (delta: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearLesson: () => void;
  onPrevLesson: () => void;
  onNextLesson: () => void;
  onOpenLessons: () => void;
  onOpenAddLesson: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  lesson,
  lessonIndex,
  totalLessons,
  tracedCount,
  totalHanzi,
  tool,
  settings,
  canUndo,
  canRedo,
  hasStrokes,
  onSelectTool,
  onUpdateSettings,
  onStepCellSize,
  onUndo,
  onRedo,
  onClearLesson,
  onPrevLesson,
  onNextLesson,
  onOpenLessons,
  onOpenAddLesson,
}) => {
  const [showDisplayMenu, setShowDisplayMenu] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const displayBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!showDisplayMenu) return;
    const updatePosition = () => {
      const btn = displayBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const popWidth = Math.min(286, window.innerWidth - 24);
      const preferredLeft = rect.right - popWidth;
      const clampedLeft = Math.max(12, Math.min(window.innerWidth - popWidth - 12, preferredLeft));
      setPopoverPos({
        top: rect.bottom + 8,
        left: clampedLeft,
      });
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowDisplayMenu(false);
      }
    };
    document.addEventListener('pointerdown', handleClickOutside);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', handleClickOutside);
    };
  }, [showDisplayMenu]);

  useEffect(() => {
    setConfirmClear(false);
  }, [lesson.id]);

  const handleClearClick = () => {
    if (!hasStrokes) return;
    if (confirmClear) {
      setConfirmClear(false);
      onClearLesson();
    } else {
      setConfirmClear(true);
      window.setTimeout(() => setConfirmClear(false), 3500);
    }
  };

  const canShrink = settings.cellSizePx > CELL_SIZE_MIN;
  const canGrow = settings.cellSizePx < CELL_SIZE_MAX;

  return (
    <header className="toolbar">
      <div className="toolbar-inner">
        {/* Left: Lesson Navigation */}
        <div className="toolbar-group toolbar-lessons">
          <button
            type="button"
            className="icon-btn"
            onClick={onPrevLesson}
            disabled={lessonIndex <= 0}
            aria-label="Previous lesson"
            title="Previous lesson"
          >
            <ChevronLeft size={19} />
          </button>

          <button
            type="button"
            className="lesson-picker-btn"
            onClick={onOpenLessons}
            title="Switch lesson"
          >
            <BookOpen size={17} className="lesson-picker-icon" />
            <span className="lesson-picker-text">
              <span className="lesson-picker-num">
                Bài {lesson.number}
                <span className="lesson-picker-total">/{totalLessons}</span>
              </span>
              <span className="lesson-picker-title">{lesson.title}</span>
            </span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onNextLesson}
            disabled={lessonIndex >= totalLessons - 1}
            aria-label="Next lesson"
            title="Next lesson"
          >
            <ChevronRight size={19} />
          </button>

          <span className="progress-pill" title="Characters traced in this lesson">
            {tracedCount}/{totalHanzi}
          </span>
        </div>

        {/* Center: Pen / Eraser / Ink / History */}
        <div className="toolbar-group toolbar-tools">
          <div className="segmented">
            <button
              type="button"
              className={`seg-btn ${tool === 'pen' ? 'seg-btn--active' : ''}`}
              onClick={() => onSelectTool('pen')}
              title="Apple Pencil / Pen"
              aria-label="Pen"
            >
              <PenTool size={17} />
              <span className="btn-label">Pen</span>
            </button>
            <button
              type="button"
              className={`seg-btn ${tool === 'eraser' ? 'seg-btn--active' : ''}`}
              onClick={() => onSelectTool('eraser')}
              title="Stroke Eraser"
              aria-label="Eraser"
            >
              <Eraser size={17} />
              <span className="btn-label">Erase</span>
            </button>
          </div>

          <div className="color-dots" role="radiogroup" aria-label="Ink color">
            {INK_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`color-dot ${
                  settings.inkColor === c.hex && tool === 'pen' ? 'color-dot--active' : ''
                }`}
                style={{ backgroundColor: c.hex }}
                onClick={() => {
                  onUpdateSettings({ inkColor: c.hex });
                  onSelectTool('pen');
                }}
                aria-label={c.label}
                title={c.label}
              />
            ))}
          </div>

          <div className="divider" />

          <button
            type="button"
            className="icon-btn"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo"
          >
            <Undo2 size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo"
          >
            <Redo2 size={18} />
          </button>

          <button
            type="button"
            className={`icon-btn ${confirmClear ? 'icon-btn--danger-confirm' : ''}`}
            onClick={handleClearClick}
            disabled={!hasStrokes}
            aria-label={confirmClear ? 'Tap again to clear all ink' : 'Clear lesson ink'}
            title={confirmClear ? 'Tap again to confirm clear' : 'Clear lesson'}
          >
            <Trash2 size={17} />
            {confirmClear && <span className="confirm-text">Clear?</span>}
          </button>
        </div>

        {/* Right: Cell Size (- / +), Display Settings & Add Lesson */}
        <div className="toolbar-group toolbar-actions">
          <div className="size-stepper" role="group" aria-label="Cell size">
            <button
              type="button"
              className="stepper-btn"
              onClick={() => onStepCellSize(-1)}
              disabled={!canShrink}
              aria-label="Make cells smaller"
              title="Smaller cells"
            >
              <Minus size={16} />
            </button>
            <span className="stepper-val" title="Cell size">
              {settings.cellSizePx}
            </span>
            <button
              type="button"
              className="stepper-btn"
              onClick={() => onStepCellSize(1)}
              disabled={!canGrow}
              aria-label="Make cells bigger"
              title="Bigger cells"
            >
              <Plus size={16} />
            </button>
          </div>

          <div className="popover-wrap" ref={popoverRef}>
            <button
              ref={displayBtnRef}
              type="button"
              className={`pill-btn ${showDisplayMenu ? 'pill-btn--active' : ''}`}
              onClick={() => setShowDisplayMenu((v) => !v)}
              aria-expanded={showDisplayMenu}
              title="Sheet & Pencil settings"
            >
              <SlidersHorizontal size={17} />
              <span className="btn-label">Display</span>
            </button>

            {showDisplayMenu && popoverPos && (
              <div
                className="display-popover"
                role="dialog"
                aria-label="Display settings"
                style={{ top: popoverPos.top, left: popoverPos.left }}
              >
                <div className="pop-section">
                  <div className="pop-label-row">
                    <span className="pop-label">Cell Size</span>
                    {settings.cellSizePx !== CELL_SIZE_DEFAULT && (
                      <button
                        type="button"
                        className="pop-reset-btn"
                        onClick={() => onUpdateSettings({ cellSizePx: CELL_SIZE_DEFAULT })}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <div className="pop-stepper">
                    <button
                      type="button"
                      className="pop-pill"
                      onClick={() => onStepCellSize(-1)}
                      disabled={!canShrink}
                      aria-label="Decrease cell size"
                    >
                      <Minus size={15} />
                    </button>
                    <span className="pop-stepper-readout">{settings.cellSizePx}px</span>
                    <button
                      type="button"
                      className="pop-pill"
                      onClick={() => onStepCellSize(1)}
                      disabled={!canGrow}
                      aria-label="Increase cell size"
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                </div>

                <div className="pop-section">
                  <div className="pop-label">Pen Thickness</div>
                  <div className="pop-pills">
                    {(['thin', 'medium', 'thick'] as PenThickness[]).map((th) => (
                      <button
                        key={th}
                        type="button"
                        className={`pop-pill ${
                          settings.penThickness === th ? 'pop-pill--active' : ''
                        }`}
                        onClick={() => onUpdateSettings({ penThickness: th })}
                      >
                        {th === 'thin' ? 'Thin' : th === 'medium' ? 'Med' : 'Thick'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pop-section">
                  <div className="pop-label">Text Fade</div>
                  <div className="pop-pills">
                    {(['light', 'medium', 'dark'] as FadeLevel[]).map((fl) => (
                      <button
                        key={fl}
                        type="button"
                        className={`pop-pill ${
                          settings.fadeLevel === fl ? 'pop-pill--active' : ''
                        }`}
                        onClick={() => onUpdateSettings({ fadeLevel: fl })}
                      >
                        {fl === 'light' ? 'Light' : fl === 'medium' ? 'Medium' : 'Dark'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pop-toggle-row">
                  <span>Tracing Guide Grid (米)</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.showGrid}
                    className={`switch-btn ${settings.showGrid ? 'switch-btn--on' : ''}`}
                    onClick={() => onUpdateSettings({ showGrid: !settings.showGrid })}
                  >
                    <span className="switch-knob" />
                  </button>
                </div>

                <div className="pop-toggle-row">
                  <span className="pop-toggle-title">
                    <Hand size={15} />
                    <span>
                      Finger Drawing
                      <small>Off = Apple Pencil draws, fingers scroll</small>
                    </span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.fingerDraw}
                    className={`switch-btn ${settings.fingerDraw ? 'switch-btn--on' : ''}`}
                    onClick={() => onUpdateSettings({ fingerDraw: !settings.fingerDraw })}
                  >
                    <span className="switch-knob" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className="primary-btn"
            onClick={onOpenAddLesson}
            title="Add new Chinese lesson"
          >
            <Plus size={17} />
            <span className="btn-label">Add Lesson</span>
          </button>
        </div>
      </div>
    </header>
  );
};
