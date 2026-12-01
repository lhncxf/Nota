# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```
pnpm dev          # dev server (electron-vite)
pnpm build        # production build
pnpm pack         # build + package as .app (unsigned)
pnpm pack:dmg     # build + package as .dmg
```

No tests, no linter, no CI. `pnpm build` is the only verification step.

## Architecture

macOS-only Electron + Vue 3 rich-text markdown note-taking app. Chinese UI strings, no i18n.

Three-process Electron app:
- **`src/main/`** — Node.js main process. IPC handlers in `src/main/ipc/`, each exports a `register*IPC()` function. All called from `src/main/index.ts`.
- **`src/preload/`** — Bridge. `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. Exposes `window.api.*` via `contextBridge`. Interface in `index.ts` + `index.d.ts`.
- **`src/renderer/`** — Vue 3 + Pinia + CodeMirror 6 + Marked. Path alias `@/` → `src/renderer/src/`. No Vue Router (tab-based navigation).

IPC naming: `domain:action` (e.g. `fs:write-note`, `history:clear`). All use `ipcMain.handle`/`ipcRenderer.invoke`.

See `AGENTS.md` for: vault directory structure, component inventory, IPC handler catalog, keyboard shortcuts, design tokens, editor implementation details, and guides.

## Critical Rules

**Renderer has zero Node access.** Cannot use `Buffer`, `fs`, `path`, etc. All Node operations must go through IPC → main process. Do not import `gray-matter` in renderer (it uses `Buffer`).

**Image paths**: Preview uses `nota-vault://relativePath` protocol. Editor source uses relative paths (`../../assets/img.png`). `mdAssetsToRelativePaths()` in Editor.vue converts `assets/` to proper relative paths on save.

**Frontmatter**: Parsed with `gray-matter` in main process only. Renderer uses manual `parseNoteContent()` for YAML. Editing via the 属性 tab in `NoteInfoPanel.vue` + `stores/properties.ts` (pure state); Editor.vue's deep watcher syncs changes into `currentFrontmatter` and saves through the same debounced `saveNote()` — body and frontmatter must share one write path.

**All UI strings must be Chinese.** No English text visible to user. Do NOT use `window.confirm()` / `window.alert()` / `window.prompt()`. Use custom dialog components (`ConfirmDialog`, `PromptDialog`, `ToastOverlay`).

**File tree skips** `.`-prefixed entries, `HIDDEN_FILES`, and system dirs (`assets/data/history/templates/trash`, see `src/main/utils/system-dirs.ts`) via `isHiddenFile()` in `src/main/ipc/filesystem.ts`.

**History**: Full snapshots in `<vault>/history/<relative-path>/<timestamp>.md`. Max 10 per note. Created on every `fs:write-note`, but skipped when content matches the latest snapshot (content dedupe).

## Adding a New IPC Handler

1. Create `src/main/ipc/<domain>.ts` with `register*IPC()` function
2. Import and call it in `src/main/index.ts`
3. Add IPC channels in `src/preload/index.ts` under `window.api.<domain>`
4. Add types in `src/preload/index.d.ts`

## Data Storage

All user data in the vault directory. `vault-config.json` in `userData/data/` stores the vault path (null = default iCloud). System dirs use plain names (not dot-prefixed) for cloud-drive sync, skipped via `isSystemDir()`. Key paths:
- `<vault>/data/settings.json` — Theme, font, color scheme, etc.
- `<vault>/data/window-state.json` — Window position/size
- `<vault>/data/note-locks.json` + `lock-password.json` — Lock feature
- `<vault>/assets/` — Attached images and files (including unsplash/pexels/pixabay subdirs)
- `<vault>/.daily/` — Daily notes (dot-prefixed exception, managed via `daily:*` IPC)
- `<vault>/templates/` — User-customizable note templates
- `<vault>/trash/` — Soft-deleted items

`getVaultPath()` resolves the vault path; `getDataDir()` returns `<vault>/data/`.

## Project-specific

- **Package manager**: pnpm
- **`nota-vault://` protocol**: Custom protocol for secure vault file access; blocks `data/` directory
- **Native menu**: Chinese application menu set in `src/main/index.ts` (`setupApplicationMenu`); menu clicks forward to the renderer via `menu:action` IPC, dispatched in `App.vue` `handleMenuAction()`
