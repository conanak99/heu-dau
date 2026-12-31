import { DEFAULT_SETTINGS, type AppSettings, type Lesson, type Stroke } from '../types';

const CUSTOM_LESSONS_KEY = 'ren-chu:custom-lessons:v1';
const ACTIVE_LESSON_KEY = 'ren-chu:active-lesson:v1';
const SETTINGS_KEY = 'ren-chu:settings:v1';
const PROGRESS_KEY = 'ren-chu:progress-counts:v1';
const FALLBACK_STROKE_PREFIX = 'ren-chu:strokes:v1:';

const IDB_NAME = 'ren-chu-copybook-db';
const IDB_VERSION = 2;
const IDB_STORE = 'lessonStrokes';
const IDB_CHAR_DATA_STORE = 'charStrokeData';
const FALLBACK_CHAR_DATA_PREFIX = 'ren-chu:char-data:v1:';

export function loadCustomLessons(): Lesson[] {
  try {
    const raw = localStorage.getItem(CUSTOM_LESSONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveCustomLessons(lessons: Lesson[]): void {
  try {
    localStorage.setItem(CUSTOM_LESSONS_KEY, JSON.stringify(lessons));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadActiveLessonId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_LESSON_KEY);
  } catch {
    return null;
  }
}

export function saveActiveLessonId(lessonId: string): void {
  try {
    localStorage.setItem(ACTIVE_LESSON_KEY, lessonId);
  } catch {
    // Ignore
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    const merged = { ...DEFAULT_SETTINGS, ...parsed };
    if (typeof merged.cellSizePx !== 'number' || Number.isNaN(merged.cellSizePx)) {
      merged.cellSizePx = DEFAULT_SETTINGS.cellSizePx;
    }
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadProgressCounts(): Record<string, number> {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveProgressCount(lessonId: string, tracedCount: number): void {
  try {
    const counts = loadProgressCounts();
    if (tracedCount <= 0) {
      delete counts[lessonId];
    } else {
      counts[lessonId] = tracedCount;
    }
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(counts));
  } catch {
    // Ignore
  }
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openStrokeDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
          if (!db.objectStoreNames.contains(IDB_CHAR_DATA_STORE)) {
            db.createObjectStore(IDB_CHAR_DATA_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

export async function loadLessonStrokes(lessonId: string): Promise<Stroke[]> {
  const db = await openStrokeDB();
  if (db) {
    try {
      const result = await new Promise<Stroke[] | undefined>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.get(lessonId);
        req.onsuccess = () => resolve(req.result as Stroke[] | undefined);
        req.onerror = () => reject(req.error);
      });
      if (Array.isArray(result)) return result;
    } catch {
      // Fall through to localStorage fallback
    }
  }

  try {
    const raw = localStorage.getItem(FALLBACK_STROKE_PREFIX + lessonId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveLessonStrokes(lessonId: string, strokes: Stroke[]): Promise<void> {
  const db = await openStrokeDB();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        if (strokes.length === 0) {
          store.delete(lessonId);
        } else {
          store.put(strokes, lessonId);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return;
    } catch {
      // Fall through to localStorage fallback
    }
  }

  try {
    if (strokes.length === 0) {
      localStorage.removeItem(FALLBACK_STROKE_PREFIX + lessonId);
    } else {
      localStorage.setItem(FALLBACK_STROKE_PREFIX + lessonId, JSON.stringify(strokes));
    }
  } catch {
    // Ignore quota errors
  }
}

export async function deleteLessonStrokes(lessonId: string): Promise<void> {
  saveProgressCount(lessonId, 0);
  await saveLessonStrokes(lessonId, []);
}

export async function loadCachedCharData<T>(char: string): Promise<T | null> {
  const db = await openStrokeDB();
  if (db) {
    try {
      const result = await new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(IDB_CHAR_DATA_STORE, 'readonly');
        const store = tx.objectStore(IDB_CHAR_DATA_STORE);
        const req = store.get(char);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error);
      });
      if (result) return result;
    } catch {
      // Fall through to localStorage fallback
    }
  }

  try {
    const raw = localStorage.getItem(FALLBACK_CHAR_DATA_PREFIX + char);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function saveCachedCharData<T>(char: string, data: T): Promise<void> {
  const db = await openStrokeDB();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_CHAR_DATA_STORE, 'readwrite');
        const store = tx.objectStore(IDB_CHAR_DATA_STORE);
        store.put(data, char);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return;
    } catch {
      // Fall through to localStorage fallback
    }
  }

  try {
    localStorage.setItem(FALLBACK_CHAR_DATA_PREFIX + char, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}
