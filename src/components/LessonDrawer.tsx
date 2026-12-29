import React, { useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import type { Lesson } from '../types';
import { countHanziCells } from '../utils/pinyin';

interface LessonDrawerProps {
  open: boolean;
  lessons: Lesson[];
  activeLessonId: string;
  progressCounts: Record<string, number>;
  onSelectLesson: (id: string) => void;
  onDeleteCustomLesson: (id: string) => void;
  onOpenAddLesson: () => void;
  onClose: () => void;
}

export const LessonDrawer: React.FC<LessonDrawerProps> = ({
  open,
  lessons,
  activeLessonId,
  progressCounts,
  onSelectLesson,
  onDeleteCustomLesson,
  onOpenAddLesson,
  onClose,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="drawer-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Choose a lesson"
      >
        <div className="drawer-header">
          <div>
            <h2 className="drawer-title">Lessons</h2>
            <p className="drawer-subtitle">{lessons.length} writing passages</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close lessons"
          >
            <X size={20} />
          </button>
        </div>

        <div className="drawer-list">
          {lessons.map((lesson) => {
            const totalHanzi = countHanziCells(lesson.cells);
            const traced = Math.min(progressCounts[lesson.id] ?? 0, totalHanzi);
            const pct = totalHanzi > 0 ? Math.round((traced / totalHanzi) * 100) : 0;
            const isActive = lesson.id === activeLessonId;
            const confirming = confirmDeleteId === lesson.id;

            return (
              <div
                key={lesson.id}
                className={`lesson-item ${isActive ? 'lesson-item--active' : ''}`}
              >
                <button
                  type="button"
                  className="lesson-item-main"
                  onClick={() => {
                    onSelectLesson(lesson.id);
                    onClose();
                  }}
                >
                  <div className="lesson-item-top">
                    <span className="lesson-badge">
                      Bài {lesson.number}
                      {lesson.isCustom && <span className="custom-tag">Custom</span>}
                    </span>
                    <span className="lesson-meta">
                      {traced > 0 ? `${traced}/${totalHanzi} traced` : `${totalHanzi} chars`}
                    </span>
                  </div>
                  <div className="lesson-item-title">{lesson.title}</div>
                  <div className="lesson-progress-track">
                    <div className="lesson-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </button>

                {isActive && !lesson.isCustom && (
                  <span className="lesson-active-check" aria-hidden="true">
                    <Check size={16} />
                  </span>
                )}

                {lesson.isCustom && (
                  <button
                    type="button"
                    className={`lesson-delete-btn ${confirming ? 'lesson-delete-btn--confirm' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirming) {
                        setConfirmDeleteId(null);
                        onDeleteCustomLesson(lesson.id);
                      } else {
                        setConfirmDeleteId(lesson.id);
                        window.setTimeout(() => {
                          setConfirmDeleteId((curr) => (curr === lesson.id ? null : curr));
                        }, 3500);
                      }
                    }}
                    title={confirming ? 'Tap again to delete lesson' : 'Delete custom lesson'}
                    aria-label="Delete custom lesson"
                  >
                    <Trash2 size={16} />
                    {confirming && <span>Delete?</span>}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="drawer-footer">
          <button
            type="button"
            className="primary-btn drawer-add-btn"
            onClick={() => {
              onClose();
              onOpenAddLesson();
            }}
          >
            <Plus size={18} />
            <span>Add New Lesson</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
