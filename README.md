# Neon Timeline Video Studio

A client-side **React + TypeScript + Vite + Tailwind CSS** studio for creating 9:16 (`1080×1920`) neon travel reels and multi-scene videos—with background music, JSON project configuration, manual scene editing, a manual travel route builder, and combined video + audio export.

## Features

- **Google Timeline 9:16 Reels**: Upload Google Timeline JSON (`semanticSegments` / `timelinePath`), filter by year and minimum distance, choose 3D vehicles (`car`, `bike`, `tuk`, `van`, `bus`, `walk`), camera modes (`chase`, `follow`, `fit`, `island`), neon color themes, Esri map styles, and toggleable place names.
- **Manual Travel Location & Route Builder**: Search places (via OpenStreetMap Nominatim) or enter coordinates manually, assign visit dates, attach photos/videos to stops, reorder stops by drag-and-drop, and generate day-colored animated routes—plus export/import `travel-route.json`.
- **Multi-Scene Manual Editor**: Add, reorder, duplicate, and edit `Title`, `Image`, and `Timeline Map` scenes with custom durations, backgrounds (solid, gradient, image with Ken Burns zoom), text overlays, and transitions (`fade`, `slide-left`, `zoom`).
- **JSON Video Configuration**: Load, edit, or export declarative JSON configurations to generate multi-scene videos automatically.
- **Background Music & Combined Export**: Upload audio (`MP3`, `WAV`, `M4A`, `OGG`), trim start/end times on a waveform visualizer, adjust volume and looping, preview in sync, and export a single `.mp4`/`.webm` file containing both video and audio via `MediaRecorder` + Web Audio API.

## Local Development

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start the Vite development server
- `npm test` — Run Vitest unit tests
- `npm run build` — Type-check with `tsc -b` and build for production into `dist/`
- `npm run preview` — Preview the production build locally

## Deploying to Vercel

This project includes `vercel.json` for zero-config static deployment:

```bash
npx vercel
```

Or connect the Git repository to Vercel with build command `npm run build` and output directory `dist`.

> **Note:** [timeline-neon-previewer (6).html](file:///d:/py/New%20folder%20(5)/timeline-neon-previewer%20(6).html) is preserved in the repository as the original single-file reference.
