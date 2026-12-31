import React, { useCallback, useEffect, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { Repeat, RotateCcw, StepForward, X } from 'lucide-react';
import type { CharCell, StrokeSpeed } from '../types';
import { loadCharacterStrokeData } from '../utils/strokeOrder';

interface StrokeOrderModalProps {
  cell: CharCell | null;
  speed: StrokeSpeed;
  onChangeSpeed: (speed: StrokeSpeed) => void;
  onClose: () => void;
}

const SPEEDS: Array<{ value: StrokeSpeed; label: string }> = [
  { value: 0.5, label: '0.5×' },
  { value: 1, label: '1×' },
  { value: 1.5, label: '1.5×' },
];

export const StrokeOrderModal: React.FC<StrokeOrderModalProps> = ({
  cell,
  speed,
  onChangeSpeed,
  onClose,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const writerRef = useRef<HanziWriter | null>(null);
  const loopTimerRef = useRef<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [strokeCount, setStrokeCount] = useState<number | null>(null);
  const [stepIndex, setStepIndex] = useState<number | null>(null);
  const [isLooping, setIsLooping] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  const isLoopingRef = useRef(isLooping);
  isLoopingRef.current = isLooping;

  const clearLoopTimer = useCallback(() => {
    if (loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
  }, []);

  const playFullAnimation = useCallback(() => {
    const writer = writerRef.current;
    if (!writer) return;
    clearLoopTimer();
    setStepIndex(null);
    writer.animateCharacter({
      onComplete: () => {
        if (isLoopingRef.current) {
          loopTimerRef.current = window.setTimeout(() => {
            if (isLoopingRef.current) {
              playFullAnimation();
            }
          }, 900);
        }
      },
    });
  }, [clearLoopTimer]);

  // Close on Escape
  useEffect(() => {
    if (!cell) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cell, onClose]);

  // Initialize HanziWriter whenever the selected character or speed changes
  useEffect(() => {
    clearLoopTimer();
    writerRef.current = null;
    setStepIndex(null);

    if (!cell || !stageRef.current) return;

    const stage = stageRef.current;
    stage.innerHTML = '';
    setLoading(true);
    setError(null);
    setStrokeCount(null);

    let cancelled = false;

    loadCharacterStrokeData(cell.char)
      .then((charData) => {
        if (cancelled || !stageRef.current) return;
        setLoading(false);
        setStrokeCount(charData.strokes.length);

        const writer = HanziWriter.create(stage, cell.char, {
          width: 240,
          height: 240,
          padding: 14,
          strokeAnimationSpeed: speed,
          delayBetweenStrokes: Math.round(320 / speed),
          delayBetweenLoops: 900,
          strokeColor: '#1C1917',
          radicalColor: '#A63D33',
          outlineColor: '#E2D7C8',
          showOutline: true,
          showCharacter: false,
          charDataLoader: () => charData,
        });

        writerRef.current = writer;

        // Auto-play immediately when opened
        writer.animateCharacter({
          onComplete: () => {
            if (!cancelled && isLoopingRef.current) {
              loopTimerRef.current = window.setTimeout(() => {
                if (!cancelled && isLoopingRef.current) {
                  playFullAnimation();
                }
              }, 900);
            }
          },
        });
      })
      .catch(() => {
        if (cancelled) return;
        setLoading(false);
        setError(
          'Could not load stroke order while offline. Connect once and it will be saved offline automatically.',
        );
      });

    return () => {
      cancelled = true;
      clearLoopTimer();
      writerRef.current = null;
      stage.innerHTML = '';
    };
  }, [cell, speed, retryToken, clearLoopTimer, playFullAnimation]);

  const handleStep = () => {
    const writer = writerRef.current;
    if (!writer || !strokeCount) return;
    clearLoopTimer();
    setIsLooping(false);

    const nextStroke = stepIndex === null || stepIndex >= strokeCount ? 0 : stepIndex;
    if (nextStroke === 0) {
      writer.hideCharacter();
    }
    setStepIndex(nextStroke + 1);
    writer.animateStroke(nextStroke);
  };

  const handleToggleLoop = () => {
    setIsLooping((prev) => {
      const next = !prev;
      isLoopingRef.current = next;
      if (next) {
        playFullAnimation();
      } else {
        clearLoopTimer();
      }
      return next;
    });
  };

  if (!cell) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="stroke-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Stroke order for ${cell.char}`}
      >
        <div className="stroke-modal-header">
          <div className="stroke-modal-title-group">
            <span className="stroke-modal-char">{cell.char}</span>
            <div className="stroke-modal-meta">
              <span className="stroke-modal-pinyin">{cell.pinyin}</span>
              <span className="stroke-modal-count">
                {loading
                  ? 'Loading...'
                  : strokeCount !== null
                    ? stepIndex !== null
                      ? `Stroke ${stepIndex} / ${strokeCount}`
                      : `${strokeCount} ${strokeCount === 1 ? 'stroke' : 'strokes'}`
                    : 'Stroke order'}
              </span>
            </div>
          </div>

          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="stroke-stage-wrap">
          <div className="stroke-stage-box">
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

            <div ref={stageRef} className="stroke-stage-canvas" />

            {loading && <div className="stroke-stage-overlay">Loading strokes...</div>}

            {error && (
              <div className="stroke-stage-overlay stroke-stage-error">
                <p>{error}</p>
                <button
                  type="button"
                  className="pill-btn"
                  onClick={() => setRetryToken((t) => t + 1)}
                >
                  Retry
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="stroke-controls">
          <div className="stroke-actions-row">
            <button
              type="button"
              className="primary-btn stroke-action-btn"
              onClick={playFullAnimation}
              disabled={loading || !!error}
            >
              <RotateCcw size={16} />
              <span>Replay</span>
            </button>

            <button
              type="button"
              className="pill-btn stroke-action-btn"
              onClick={handleStep}
              disabled={loading || !!error}
            >
              <StepForward size={16} />
              <span>Step</span>
            </button>

            <button
              type="button"
              className={`pill-btn stroke-action-btn ${isLooping ? 'stroke-loop--active' : ''}`}
              onClick={handleToggleLoop}
              disabled={loading || !!error}
              aria-pressed={isLooping}
            >
              <Repeat size={16} />
              <span>Loop</span>
            </button>
          </div>

          <div className="stroke-speed-row">
            <span className="stroke-speed-label">Speed</span>
            <div className="stroke-speed-pills">
              {SPEEDS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  className={`pop-pill ${speed === s.value ? 'pop-pill--active' : ''}`}
                  onClick={() => onChangeSpeed(s.value)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
