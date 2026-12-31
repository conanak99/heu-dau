# AGENTS.md

Guidance for coding agents working on **Rèn Chữ** (`conanak99/heu-dau`), an iPad + Apple Pencil Chinese handwriting tracing PWA.

## Project Structure

- `src/App.tsx` — Main app state: lesson switching, responsive column/cell-size layout, undo/redo stacks, debounced stroke persistence, and chunk bucketing.
- `src/components/ChunkCanvas.tsx` — Core iPad drawing engine (chunked HTML5 canvases overlaid on Tianzige character grids, Apple Pencil palm rejection, Bézier pressure-sensitive ink, object stroke eraser).
- `src/components/Toolbar.tsx` — Sticky single-row iPad toolbar with lesson switcher, Pen/Eraser, ink colors, Undo/Redo/Clear, `-`/`+` cell size stepper, viewport-clamped Display popover, and Add Lesson button.
- `src/components/LessonDrawer.tsx` — Slide-over lesson list with per-lesson traced character progress and custom lesson deletion.
- `src/components/AddLessonModal.tsx` — Paste-a-Chinese-passage modal with live auto-Pinyin preview.
- `src/components/StrokeOrderModal.tsx` — Floating Hanzi Writer stroke-order card triggered by tapping a character's Pinyin (or quick finger tap in Pencil mode) with Replay, Step, Read (Mandarin TTS), and Speed controls.
- `src/data/builtinLessons.ts` — The 6 hardcoded lessons extracted from `Rèn chữ.docx` (with curated Pinyin).
- `src/data/builtinStrokeData.ts` — Pre-bundled stroke-order JSON for all 421 unique characters in the 6 built-in lessons (100% offline).
- `src/utils/pinyin.ts` — Offline Chinese-to-Pinyin parser (`pinyin-pro`) plus conversational polyphone overrides (`长得`, `着急`, `起得`, `学得`, etc.).
- `src/utils/strokeOrder.ts` — Offline-first character stroke loader (bundled data → IndexedDB → jsDelivr CDN) and background prefetcher when custom lessons are added.
- `src/utils/storage.ts` — `localStorage` (settings, active lesson, custom lessons, progress counts) and IndexedDB v2 (`lessonStrokes` and `charStrokeData` stores, with `localStorage` fallback).
- `public/` — PWA assets copied into `dist/`: `icon.svg` (source), `apple-touch-icon.png` (180×180), `icon-192.png`, `icon-512.png`, `manifest.webmanifest`, `sw.js`.

## Invariants (Do Not Break)

1. **Chunked canvases (`ROWS_PER_CHUNK = 5`):** Never merge into one full-page `<canvas>`. Lessons are 300–590 characters long; iPadOS Safari silently blanks canvases exceeding ~16MP.
2. **Cell-normalized stroke coordinates:** Every `Stroke` is anchored to `cellIndex` with `(dx, dy)` divided by that cell's measured DOM box width (`boxRect.size`). Keep this invariant so strokes remain aligned across `-`/`+` resizing and iPad orientation changes.
3. **iPadOS Apple Pencil palm rejection:** `ChunkCanvas` attaches `{ passive: false }` `touchstart`/`touchmove` listeners that call `preventDefault()` only for `touchType === 'stylus'` (or single-finger touch when `settings.fingerDraw` is true). Regular finger/palm touches must remain unprevented for native Safari scrolling.
4. **Viewport-clamped popovers:** Keep `.display-popover` using viewport-clamped `position: fixed` coordinates so it never clips on iPad portrait/landscape or narrow viewports.
5. **Single-file HTML build + committed `dist/`:** `vite.config.ts` uses `vite-plugin-singlefile` to inline all JS/CSS (including `pinyin-pro`) into `dist/index.html`. Coolify serves `base_directory: "/dist"` with the `static` build pack, so **always run `npm run build` and commit updated `dist/` files before pushing**.
6. **PWA icons:** `public/icon.svg` is the source icon (full-bleed background; iOS/Android round corners automatically). If you edit `public/icon.svg`, re-render `apple-touch-icon.png` (180×180), `icon-192.png`, and `icon-512.png` because iPadOS Safari requires PNG for `apple-touch-icon`.
7. **Keep secrets local:** `.cursor/mcp.json` is gitignored and holds the local Coolify MCP Bearer token. Never commit it.

## Commands & Deployment

- `npm run dev` — Local dev server (`--host` enabled for LAN iPad testing).
- `npm run build` — Runs `tsc && vite build` into `dist/`.
- `npm run preview` — Serves `dist/` over LAN (`--host`).
- **Production:** Coolify project `Singapore VPS` → app `Rèn Chữ (heudau.codedao.cc)` (`uuid: utf2mpbpozbbvakntowexwbq`, GitHub App `coolifyconanak99`, auto-deploys on push to `main`) → `https://heudau.codedao.cc`.
