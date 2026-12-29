# Rèn Chữ — iPad Chinese Handwriting Copybook

A paper-like, offline-ready iPad web app (PWA) for learning Chinese handwriting by tracing over big, faded characters with an Apple Pencil.

**Live app:** [https://heudau.codedao.cc](https://heudau.codedao.cc)

## Features

- **Apple Pencil-first tracing:** Smooth, pressure-sensitive ink over Tianzige (`米`) guide boxes using iPad's built-in `Kaiti SC` calligraphy font. Apple Pencil draws while fingers scroll cleanly (palm rejection), with an optional **Finger Drawing** toggle inside **Display** for testing without a Pencil.
- **6 built-in lessons:** Extracted from `Rèn chữ.docx` (Bài 1–6) with small Pinyin below every character and no translation clutter.
- **Adjustable cell size (`-` / `+`):** Resize character boxes smoothly from `68px` to `200px` right from the toolbar. Drawn strokes are stored relative to each character box, so resizing or rotating the iPad keeps all existing writing aligned.
- **Add custom lessons:** Tap **`+` (Add Lesson)** to paste any Chinese passage — Pinyin is generated automatically offline via `pinyin-pro` and saved in `localStorage`.
- **Local persistence:** Toolbar preferences and custom lessons are stored in `localStorage`; traced strokes auto-save per lesson in IndexedDB (with `localStorage` fallback), with Undo/Redo, Stroke Eraser, ink colors, pen thickness, and fade controls.
- **PWA / Add to Home Screen:** Includes a web manifest, SVG + iPadOS PNG icons, and an offline Service Worker (`sw.js`) so it runs full-screen offline on iPad.

## Development & LAN Testing

```bash
npm install
npm run dev      # Dev server with hot reload (bound to --host for same-Wi-Fi iPad testing)
npm run build    # Type-check + build self-contained dist/index.html & PWA assets
npm run preview  # Serve built dist/ over local Wi-Fi (--host)
```

## Deployment (Coolify)

This repo builds to static files in `dist/` (single-file `dist/index.html` + PWA manifest, Service Worker, and icons) and is deployed on **Coolify** (`Singapore VPS` → `https://heudau.codedao.cc`) using the `static` build pack with `base_directory: "/dist"`.

To deploy changes:

```bash
npm run build
git add -A
git commit -m "Update app"
git push origin main
```

Then trigger a redeploy in Coolify (or via the project Coolify MCP).
