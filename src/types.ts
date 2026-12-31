export interface CharCell {
  char: string;
  pinyin: string;
  isPunctuation: boolean;
}

export interface Lesson {
  id: string;
  number: number;
  title: string;
  subtitle?: string;
  cells: CharCell[];
  isCustom?: boolean;
  createdAt?: number;
}

export interface StrokePoint {
  /** Normalized X offset from anchor cell's tracing box top-left, divided by boxSize */
  dx: number;
  /** Normalized Y offset from anchor cell's tracing box top-left, divided by boxSize */
  dy: number;
  /** Apple Pencil / pointer pressure (0..1) */
  p: number;
}

export interface Stroke {
  id: string;
  /** Index of the CharCell in lesson.cells where this stroke started */
  cellIndex: number;
  color: string;
  /** Stroke base width as a ratio of boxSize (e.g. 0.045) */
  widthRatio: number;
  points: StrokePoint[];
}

export type ToolMode = 'pen' | 'eraser';
export type FadeLevel = 'light' | 'medium' | 'dark';
export type PenThickness = 'thin' | 'medium' | 'thick';
export type StrokeSpeed = 0.5 | 1 | 1.5;

export const CELL_SIZE_MIN = 68;
export const CELL_SIZE_MAX = 200;
export const CELL_SIZE_STEP = 12;
export const CELL_SIZE_DEFAULT = 112;

export interface AppSettings {
  inkColor: string;
  penThickness: PenThickness;
  cellSizePx: number;
  fadeLevel: FadeLevel;
  showGrid: boolean;
  fingerDraw: boolean;
  strokeSpeed: StrokeSpeed;
}

export const INK_COLORS = [
  { id: 'ink', label: 'Ink Black', hex: '#1C1917' },
  { id: 'navy', label: 'Deep Blue', hex: '#1D4ED8' },
  { id: 'red', label: 'Vermilion', hex: '#C83E37' },
  { id: 'jade', label: 'Pine Green', hex: '#1F6E58' },
] as const;

export const PEN_WIDTH_RATIOS: Record<PenThickness, number> = {
  thin: 0.032,
  medium: 0.05,
  thick: 0.072,
};

export const FADE_OPACITIES: Record<FadeLevel, number> = {
  light: 0.16,
  medium: 0.27,
  dark: 0.42,
};

export const DEFAULT_SETTINGS: AppSettings = {
  inkColor: '#1C1917',
  penThickness: 'medium',
  cellSizePx: CELL_SIZE_DEFAULT,
  fadeLevel: 'medium',
  showGrid: true,
  fingerDraw: false,
  strokeSpeed: 1,
};
