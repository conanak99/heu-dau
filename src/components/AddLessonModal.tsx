import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { countHanziCells, parsePassageToCells } from '../utils/pinyin';

interface AddLessonModalProps {
  open: boolean;
  nextLessonNumber: number;
  onSave: (title: string, rawPassage: string) => void;
  onClose: () => void;
}

export const AddLessonModal: React.FC<AddLessonModalProps> = ({
  open,
  nextLessonNumber,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [passage, setPassage] = useState('');

  const previewCells = useMemo(() => {
    if (!passage.trim()) return [];
    return parsePassageToCells(passage);
  }, [passage]);

  const hanziCount = useMemo(() => countHanziCells(previewCells), [previewCells]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (previewCells.length === 0) return;
    const finalTitle = title.trim() || `Bài viết ${nextLessonNumber}`;
    onSave(finalTitle, passage);
    setTitle('');
    setPassage('');
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Add a new Chinese lesson"
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Add New Lesson</h2>
            <p className="modal-subtitle">
              Paste a Chinese passage — Pinyin is generated automatically and saved in your browser.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="field-label">
            <span>Lesson Title (optional)</span>
            <input
              type="text"
              className="text-input"
              placeholder={`Bài viết ${nextLessonNumber}`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <label className="field-label">
            <span>Chinese Passage</span>
            <textarea
              className="text-area"
              rows={6}
              placeholder="Paste Chinese paragraph here... 例如：今天天气很好，我和家人一起去公园散步。"
              value={passage}
              onChange={(e) => setPassage(e.target.value)}
              autoFocus
            />
          </label>

          {previewCells.length > 0 && (
            <div className="preview-box">
              <div className="preview-header">
                <span>Live Preview (auto Pinyin below)</span>
                <span className="preview-count">
                  {hanziCount} Chinese characters · {previewCells.length} boxes
                </span>
              </div>
              <div className="preview-grid">
                {previewCells.slice(0, 18).map((c, idx) => (
                  <div key={idx} className="preview-cell">
                    <span className="preview-char">{c.char}</span>
                    <span className="preview-py">{c.pinyin || '\u00A0'}</span>
                  </div>
                ))}
                {previewCells.length > 18 && (
                  <div className="preview-more">+{previewCells.length - 18} more</div>
                )}
              </div>
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="pill-btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="primary-btn"
              disabled={previewCells.length === 0}
            >
              Save Lesson
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
