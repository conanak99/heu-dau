import React, { useCallback, useEffect, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { RotateCcw, StepForward, Volume2, X } from 'lucide-react';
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

function pickMandarinVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  // Prefer Simplified Mandarin (zh-CN / zh_CN), avoiding Cantonese (zh-HK) when possible
  const zhCN = voices.filter((v) => /^zh[-_]CN/i.test(v.lang));
  if (zhCN.length > 0) {
    return zhCN.find((v) => v.localService) ?? zhCN[0];
  }
  const zhTW = voices.filter((v) => /^zh[-_]TW/i.test(v.lang));
  if (zhTW.length > 0) {
    return zhTW.find((v) => v.localService) ?? zhTW[0];
  }
  const anyZh = voices.find((v) => /^zh\b/i.test(v.lang));
  return anyZh ?? null;
}

export const StrokeOrderModal: React.FC<StrokeOrderModalProps> = ({
  cell,
  speed,
  onChangeSpeed,
  onClose,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const writerRef = useRef<HanziWriter | null>(null);
  const speakFallbackTimerRef = useRef<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [strokeCount, setStrokeCount] = useState<number | null>(null);
  const [stepIndex, setStepIndex] = useState<number | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stopSpeaking = useCallback(() => {
    if (speakFallbackTimerRef.current !== null) {
      window.clearTimeout(speakFallbackTimerRef.current);
      speakFallbackTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  // Warm up browser voice list on mount so zh-CN voice is ready on first tap
  useEffect(() => {
    if (!canSpeak) return;
    window.speechSynthesis.getVoices();
  }, [canSpeak]);

  // Stop any audio when closing or changing character
  useEffect(() => {
    return () => stopSpeaking();
  }, [cell, stopSpeaking]);

  const playFullAnimation = useCallback(() => {
    const writer = writerRef.current;
    if (!writer) return;
    setStepIndex(null);
    writer.animateCharacter();
  }, []);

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
          strokeColor: '#1C1917',
          radicalColor: '#A63D33',
          outlineColor: '#E2D7C8',
          showOutline: true,
          showCharacter: false,
          charDataLoader: () => charData,
        });

        writerRef.current = writer;

        // Auto-play immediately when opened
        writer.animateCharacter();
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
      writerRef.current = null;
      stage.innerHTML = '';
    };
  }, [cell, speed, retryToken]);

  const handleStep = () => {
    const writer = writerRef.current;
    if (!writer || !strokeCount) return;

    const nextStroke = stepIndex === null || stepIndex >= strokeCount ? 0 : stepIndex;
    if (nextStroke === 0) {
      writer.hideCharacter();
    }
    setStepIndex(nextStroke + 1);
    writer.animateStroke(nextStroke);
  };

  const handleReadAloud = () => {
    if (!cell || !canSpeak) return;

    stopSpeaking();

    const utterance = new SpeechSynthesisUtterance(cell.char);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.85;
    const voice = pickMandarinVoice();
    if (voice) {
      utterance.voice = voice;
    }

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => {
      if (speakFallbackTimerRef.current !== null) {
        window.clearTimeout(speakFallbackTimerRef.current);
        speakFallbackTimerRef.current = null;
      }
      setIsSpeaking(false);
    };
    utterance.onerror = () => {
      if (speakFallbackTimerRef.current !== null) {
        window.clearTimeout(speakFallbackTimerRef.current);
        speakFallbackTimerRef.current = null;
      }
      setIsSpeaking(false);
    };

    setIsSpeaking(true);
    speakFallbackTimerRef.current = window.setTimeout(() => {
      setIsSpeaking(false);
      speakFallbackTimerRef.current = null;
    }, 3000);

    window.speechSynthesis.speak(utterance);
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
              className={`pill-btn stroke-action-btn ${isSpeaking ? 'stroke-read--active' : ''}`}
              onClick={handleReadAloud}
              disabled={!canSpeak}
              title={`Read "${cell.char}" aloud in Mandarin`}
            >
              <Volume2 size={16} />
              <span>Read</span>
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
