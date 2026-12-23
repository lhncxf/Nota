# Nota — AGENTS.md

macOS-only Electron + Vue 3 rich-text markdown note-taking app. Chinese UI strings, no i18n.

## Commands

```
pnpm dev          # dev server (electron-vite)
pnpm build        # production build
pnpm pack         # build + package as .app (unsigned)
pnpm pack:dmg     # build + package as .dmg
```

No tests, no linter, no CI. `pnpm build` is the only verification step.

## Architecture

Three-process Electron app:

- **`src/main/`** — Node.js main process. Entry: `index.ts`. IPC handlers in `src/main/ipc/`, each exports a `register*IPC()` function.
- **`src/preload/`** — Bridge. `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. Exposes typed `window.api.*` via `contextBridge`. Interfaces defined in `preload/index.ts` and duplicated in `preload/index.d.ts`.
- **`src/renderer/`** — Vue 3 + Pinia + CodeMirror 6 + Marked. Path alias `@/` → `src/renderer/src/`. No Vue Router (tab-based navigation).

IPC naming: `domain:action` (e.g. `fs:write-note`, `history:clear`). All use `ipcMain.handle`/`ipcRenderer.invoke`.

Window: frameless (`frame: false` + `titleBarStyle: 'hiddenInset'`, traffic lights at 16,25 inside the sidebar's dedicated drag strip `.sidebar-titlebar` — 38px tall, no content, lights vertically centered; the sidebar header below it spans the full sidebar width). App-wide drag regions use `-webkit-app-region: drag`; interactive elements must be `no-drag`. A Chinese native application menu is set via `setupApplicationMenu()` in `src/main/index.ts`; menu clicks forward to the renderer through the `menu:action` channel (`onMenuAction` in preload → `handleMenuAction()` in App.vue).

## Data Storage

All user data lives inside the vault directory. A minimal `vault-config.json` in Electron's `userData/data/` serves only as a bootstrap pointer (stores the vault path; null = default iCloud).

### Vault Directory Structure

```
<vault>/
├── assets/               # Attached images and files (plain name — cloud drives don't sync dot-dirs; skipped via isSystemDir())
│   ├── unsplash/         # Downloaded from Unsplash (material center)
│   ├── pexels/           # Downloaded from Pexels (material center)
│   └── pixabay/          # Downloaded from Pixabay (material center)
├── .daily/               # Daily journal notes (YYYY-MM-DD.md) — kept dot-prefixed, managed only via daily:* IPC
├── data/                 # User data (auto-managed, protocol-blocked)
│   ├── settings.json     # Theme, color scheme, font, editor layout, API keys, favorites, etc.
│   ├── window-state.json # Window position/size
│   ├── note-locks.json   # Locked note paths
│   ├── countdown.json    # 倒数日事件（CountdownEvent 数组）
│   └── lock-password.json # scrypt password hash + salt
├── history/              # Version snapshots
│   └── <relative-path>/
│       └── <timestamp>.md
├── templates/            # Note templates (user-customizable)
├── trash/                # Deleted items (soft delete)
│   ├── <item>
│   └── <item>.meta.json
└── <user folders and .md files>
```

- `getVaultPath()` in `src/main/ipc/settings.ts` resolves the vault path from `vault-config.json`, defaulting to iCloud.
- `getDataDir()` in the same file returns `<vault>/data/` and ensures it exists.
- The `nota-vault://` protocol handler blocks access to `data/` for security.
- `vault-config.json` itself lives at `userData/data/vault-config.json` (outside the vault); there is no other data migration on startup.

## Key Conventions

- **Renderer has zero Node access.** Cannot use `Buffer`, `fs`, `path`, etc. All Node operations must go through IPC → main process. Do not import `gray-matter` in renderer (it uses `Buffer`).
- **Image paths** in preview use `nota-vault://relativePath` protocol. In editor source, images use relative paths like `../../assets/img.png` (depth-dependent). `mdAssetsToRelativePaths()` in Editor.vue converts `assets/` to proper relative paths on save.
- **Frontmatter**: Parsed with `gray-matter` in main process only. Renderer uses `parseNoteContent()` (Editor.vue) for string-based YAML parsing. `stores/properties.ts` is a pure state container (no disk writes); the 属性 tab in `NoteInfoPanel.vue` edits fields (the standalone PropertiesBar was removed — panel is the only property UI). A deep watcher in Editor.vue syncs field changes into `currentFrontmatter` and reuses the same 1s-debounced `saveNote()` — body and frontmatter share a single write path (never let properties write to disk independently, or the two save paths race and overwrite each other).
- **History**: Stored as full snapshots in `<vault>/history/<relative-path>/<timestamp>.md`. Max 10 per note (`MAX_VERSIONS` in `history.ts`). Created on every `fs:write-note`, but skipped when the content is identical to the latest snapshot (content dedupe).
- **File tree** skips `.`-prefixed entries, `HIDDEN_FILES`, and system dirs (`assets/data/history/templates/trash`, see `src/main/utils/system-dirs.ts`) via `isHiddenFile()` in `filesystem.ts`. Favorites appear in a pinned section above the tree, persisted in settings as `favorites: string[]`.
- **URL paste**: Pasting a bare http(s) URL triggers `web:fetch-title` (Node fetch with 8s timeout) to retrieve the page title, then inserts `[title](url)`. Falls back to `[url](url)` on failure.
- **All UI strings must be Chinese.** No English text visible to user. Do NOT use `window.confirm()` / `window.alert()` / `window.prompt()`. Use custom dialog components (`ConfirmDialog`, `PromptDialog`, `ToastOverlay`) instead.

## Editor (CodeMirror 6 + Marked)

The editor in `Editor.vue` uses CodeMirror 6 for source editing and Marked for rendered preview in a fixed left-right split (draggable divider). A FAB (top-right) toggles preview visibility and opens the note info panel (`NoteInfoPanel.vue` — three tabs: 大纲 from `stores/toc.ts` with line numbers (click jumps via `SourceEditor.focusLine()`), 属性 editing frontmatter via `stores/properties.ts` (rules in shared `utils/prop-value.ts`), 反链 from `stores/backlinks.ts` → `backlinks:scan`, click opens the linking note). Property edits share Editor.vue's deep watcher → debounced `saveNote()` single write path. Focus mode auto-hides the preview (controlled by `focusHidePreview` setting).

**Editor modes** (`editorMode` setting, default `live`, toggled in Settings 外观 section):

- **实时预览 (live)** — Obsidian-style live preview built as a CM6 `ViewPlugin` + `Decoration` layer (`src/renderer/src/components/editor/live/`). Based on the lezer-markdown syntax tree: hides syntax markers and swaps in rendered widgets when the cursor is outside a construct, falls back to raw markdown when the cursor enters it. Renders: ATX/Setext headings, bold/italic/strikethrough, inline code, inline links, images (via `MediaWidget`), fenced code blocks (fences hidden, background styling), mermaid fences (`MermaidWidget`), `$$`/`$` math (`MathWidget`), blockquotes + callouts (`CalloutChipWidget` chip + per-type line colors), horizontal rules, frontmatter (dimmed), `:shortcode:` emoji (`EmojiWidget`, same regex scan as inline math — known gemoji names only, code/frontmatter/links skipped). The document is always raw markdown — decorations are view-only, so the save/history/search pipelines are untouched. Math is scanned by regex outside the syntax tree, skipping code/covered ranges. Block widgets (mermaid/display-math) replace whole lines and never sit at the document's first/last line.
- **源码模式 (source)** — plain CM6 markdown editing (previous behavior).

Widget DOM sets `pointer-events: none` so clicks fall through to the text layer, which places the cursor inside the construct and reveals raw source.

Shared render pipeline was extracted from Editor.vue into `src/renderer/src/utils/markdown/` — `hljs.ts` (language registration, line wrapping), `media.ts` (path/`?w=&h=` param resolution, `mdAssetsToRelativePaths`), `math.ts` (KaTeX + regexes), `callouts.ts` (types/icons/labels), `mermaid.ts` (shared init + theme-keyed SVG cache), `emoji-data.ts` (generated gemoji table: `EMOJI_MAP` shortcode→emoji incl. aliases, `EMOJI_GROUPS` categorized for the picker), `render.ts` (marked config + gemoji inline extension + `renderMarkdownHtml` + preview mermaid runner). `renderMarkdownHtml(body, notePath)` is the reading-preview pipeline. Emoji shortcodes (`:seedling:`) render in both reading preview (marked extension, text tokens only so code spans are safe) and live mode (`EmojiWidget`); unknown `:names:` stay raw. All font stacks append `"Apple Color Emoji"` (also enforced for user-custom fonts in `stores/settings.ts` `withEmojiFallback`) so literal emoji always render in color.

- **Source editor** (`SourceEditor.vue`): CodeMirror 6 with `basicSetup` (including search/replace). Editor theme auto-follows system (GitHub Light for light mode, One Dark for dark mode). Cmd+B / Cmd+I wrap selection with `**`/`*`; Cmd+K inserts `[]()` link (wraps selection). Custom Enter/Tab keymap: inside a table row Enter appends an empty row and Tab hops cells (at the last cell Tab appends a row); on a list line Enter continues the prefix (ordered numbers increment, checkboxes reset, empty item exits the list); Tab elsewhere inserts 2 spaces. Image paste (Ctrl+V) and drag-and-drop supported — saves to `assets/` via `fs:save-image`, inserts markdown with correct relative path.
- **In-editor search**: CodeMirror's built-in search panel (Cmd+F) with highlight-all-matches and replace. Global search (`Cmd+Shift+K` → `SearchOverlay.vue`) navigates to the match and opens CodeMirror's search panel with the same query, leveraging CM6's native match highlighting and navigation.
- **Preview**: Marked renders markdown to HTML. Code blocks use highlight.js with 18 registered languages. Image/video/audio paths resolved to `nota-vault://` protocol URLs via `resolveMediaSrc()`.
- **Media inline rendering**: Videos (mp4/mov/avi/mkv/webm) and audio (mp3/wav/ogg/flac/aac/m4a) are rendered as inline `<video>`/`<audio>` elements in preview. Both `![alt](url)` and `[text](url)` syntax work — marked renders as `<img>` or `<a>`, then `resolveMediaSrc()` post-processes the HTML to convert matching extensions to `<video>`/`<audio>` tags.
- **External links**: All http/https links in preview get a favicon icon (via Google favicons service) prepended and are styled with class `external-link`. Clicking opens an in-app **webview tab** (`Tab.type: 'web'` → `WebTabView.vue`, Electron `<webview>` tag — declared as a native custom element via `isCustomElement` in `electron.vite.config.ts`; webview event payloads ride on the event object, e.g. `event.url`, not callback args). No partition = shared default session so `shell:clear-browser-data` still applies. `src` is bound once at mount (never reactively rebind — page navigations write back to `tab.path` via `updateWebPath`, and reactive src would reload in a loop). All webviews stay mounted (`v-show` switch in App.vue `.web-tab-stack`) to preserve page state. `target=_blank`/`window.open` is intercepted in main (`app.on('web-contents-created')` → `setWindowOpenHandler` → deny + `web:open-in-tab` → renderer `openWebTab`). Focus mode is disabled on web tabs. The legacy standalone `shell:open-in-window` BrowserWindow IPC is kept but no longer called from the renderer.
- **Image viewer**: Clicking any image in preview opens a full-screen lightbox overlay (in `Editor.vue`). Supports zoom (scroll wheel / +/- / 0 keys), pan (mouse drag when zoomed), and left/right arrow key navigation through all images in the preview.
- **EPUB preview**: Clicking `.epub` links opens an in-app reader overlay powered by epubjs with table of contents, search, prev/next navigation, and font size adjustment.
- **PDF preview**: Clicking `.pdf` links renders the PDF inline in a preview overlay using `nota-vault://` protocol.
- **Media sizing via URL query params**: Images and videos support CSS sizing through URL query parameters: `?w=<width>&h=<height>&fit=<object-fit>&pos=<position>`. E.g. `![alt](img.png?w=600px&h=400px&fit=cover&pos=bottom-right)`. `parseImgQueryParams()` and `buildImgStyleFromParams()` in `resolveMediaSrc()` convert these to inline `style` attributes. `pos` uses hyphen-separated keywords (e.g. `top-left` → `object-position: top left`). Marked escapes `&` → `&amp;` in attribute values, so `parseImgQueryParams()` replaces `&amp;` back to `&` before splitting.
- **Callout blocks**: GitHub-flavored alerts (`> [!note]`, `> [!tip]`, `> [!info]`, `> [!warning]`, `> [!danger]`) are rendered as styled callout containers via `resolveCallouts()`.
- **Math formulas**: KaTeX renders LaTeX math formulas. `$...$` for inline formulas, `$$...$$` for block-level formulas. Processed via `renderMath()` after markdown rendering, protecting code/mermaid blocks. `throwOnError: false` prevents rendering errors from breaking the preview.
- **Mermaid diagrams**: Code blocks with `mermaid` language are rendered as diagrams (flowcharts, sequence diagrams, gantt charts, etc.). `renderMermaidDiagrams()` dynamically imports mermaid and renders all `.mermaid` elements on preview update.
- **Code block enhancements**: Code blocks show line numbers via `wrapCodeLines()` (hljs-ln + hljs-cl spans). Each code block has a header showing the language and a copy button that copies the raw code to clipboard.
- **Typewriter mode**: In focus mode (`focusMode` prop), the editor enables typewriter scrolling where the current line stays centered vertically.
- **Synced scrolling**: Percentage-based sync between editor and preview with `requestAnimationFrame` guard.
- **Auto-save**: 1-second debounce on content change. Flushes save on tab switch/unmount.
- **`isLoadingNote` flag**: Must be `true` during any programmatic content load (loading notes, restoring history). Prevents `onUpdate` from firing `markDirty()` and creating spurious saves/history entries.
- **`setTimeout(() => { isLoadingNote = false }, 0)`**: Always use `setTimeout` (macrotask), **not** synchronous reset, because heading updates use `nextTick` (microtask) which triggers `onUpdate`. If reset synchronously, the nextTick callback fires after reset, causing false dirty states.

## Guides / Help Content

User manual and Markdown syntax reference are hardcoded as string constants in `src/renderer/src/data/guides.ts`, NOT stored as files. They are rendered in the Settings modal's "帮助文档" page. Content updates with each app release; users cannot edit or delete them.

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Cmd+N` | New note (template picker) |
| `Cmd+S` | Save current note |
| `Cmd+D` | Open today's daily note |
| `Cmd+O` | Quick open (fuzzy file search) |
| `Cmd+F` | Editor search (in-editor) |
| `Cmd+Shift+K` | Global full-text search |
| `Cmd+Shift+F` | Toggle focus mode |
| `Cmd+E` | Toggle global reading/editing mode (persisted in settings.json) |
| `Cmd+P` | Toggle settings |
| `Cmd+B` | Bold (wrap with `**`) |
| `Cmd+I` | Italic (wrap with `*`) |
| `Cmd+K` | Insert link `[]()` (wraps selection) |
| `Enter` in table | Append table row |
| `Tab` in table | Next cell (last cell → append row) |
| `Enter` on list item | Continue list prefix / exit on empty item |
| `Cmd+\` | Toggle sidebar |
| `Esc` | Close overlays/modals, cancel current |
| `Cmd+V` / Drag-drop | Paste/drag files into editor to auto-insert as markdown links |

## Design Tokens (CSS Custom Properties) & Theming

Theme architecture: **preset × mode, orthogonal**. Two attributes on `<html>`:

- `data-theme-preset="pine|steel"` — color palette (files in `src/renderer/src/assets/styles/themes/`)
- `data-theme-mode="light|dark"` — light/dark (set by `stores/settings.ts` `applyTheme()`, `auto` follows the OS)

File layout:

- `main.css` — structural tokens (`--fs-*`, `--space-*`, `--z-*`, layout, `--radius-full`), shared colors (syntax highlighting, callouts, semantic colors — identical across presets), **accent-derived formulas** via `color-mix()` (`--accent-light`, `--bg-hover`, `--selection-bg`, `--cm-selection`, …) and all component styles.
- `themes/pine.css` (default, 暖纸与松林), `themes/steel.css` (原 Mono 钢蓝) — base colors only: surfaces, text, accent, borders, radius, shadows, plus a dark override block.

**Adding a theme preset:** create `themes/<name>.css` with a light block and a dark block (copy pine.css as a template), import it in `renderer/src/main.ts` after main.css, add the value to `ThemePreset` in `types/index.ts` + `THEME_PRESETS` in `stores/settings.ts` + the selector in `SettingsModal.vue`, and extend `themePreset` in `src/main/ipc/settings.ts` / `src/preload/index.ts`. Derived colors follow `--accent` automatically — do not hand-write rgba variants.

Shared rules: never hardcode pixel values or hex colors in components — use tokens. Radius/shadow values are per-preset (pine: sm 8 / md 11 / lg 15 / xl 20; steel: sm 6 / md 8 / lg 12 / xl 16). `--sidebar-width` 260px, `--titlebar-height` 38px, `--tabbar-height` 42px.

Transitions: use `0.15s` for fast micro-interactions, `0.2s` for panel open/close. Always keep transitions under `0.25s`.

## Component Inventory

| Component | Purpose |
|-----------|---------|
| `App.vue` | Root layout, global shortcuts, modal orchestration |
| `Sidebar.vue` | Sidebar: brand header (每日笔记 / 倒数日 / 素材库 / 回收站 / 设置 buttons) + 收藏 (favorites) section + 标签 (tags cloud via `search:tags`, click a tag to list its notes) section + 文件树 section with expand/collapse-all and 新建 buttons |
| `FileTree.vue` | Recursive file tree with context menu, drag-drop |
| `TabBar.vue` | Tab strip with context menu (web tabs show a globe icon; 「刷新」 reloads the webview via `web-tab-reload` event). The expand-sidebar button appears only when the sidebar is collapsed (tucked after the traffic lights); the collapse button lives in the sidebar header row |
| `WebTabView.vue` | In-app browser tab: Electron `<webview>` host with back/forward/reload toolbar, URL pill, loading progress bar and error/retry state. Listens for `web-tab-reload` CustomEvent (detail = tab id) |
| `Editor.vue` | Main editor with split preview, EPUB/PDF/media viewers, image lightbox, math formulas (KaTeX), Mermaid diagrams, callout blocks, external link handler. Note: version history UI lives in SettingsModal (版本历史 section), not in the editor |
| `SourceEditor.vue` | CodeMirror 6 wrapper (GFM parse extensions) with typewriter mode support in focus mode; composes `livePreviewExtensions` when `live` prop is on; rebuilds view on theme/live/notePath change; custom keymap for table cell navigation, list continuation, Cmd+K link |
| `EditorToolbar.vue` | Formatting button row (bold, italic, heading, quote, list, …); the trailing Emoji button opens `EmojiPicker.vue` |
| `EmojiPicker.vue` | Floating emoji panel (Teleport to body, anchored below the toolbar button): 9 gemoji categories + recents, shortcode search (Enter inserts first match); clicking inserts `:shortcode:` form at the cursor. Data from `utils/markdown/emoji-data.ts` (generated from GitHub gemoji) |
| `NoteInfoPanel.vue` | Floating note-info panel (FAB, replaces the old TocPanel): tabs for outline / frontmatter properties / backlinks |
| `WelcomeView.vue` | 工作台仪表盘:顶部动作行 (今日笔记 ⌘D / 快速打开 ⌘O / 新建笔记 ⌘N, 小尺寸), 两列等高工作区 (左: 快速记录单行 → 倒数日横条 → 最近编辑紧凑列表 (最多 6 条) + 收藏 chips → 随机回顾; 右: 今日待办 (勾选/取消 + append-only 追加) / 笔记库 (字数 + 连续记录·近7天·24 天热力格))。高度差由 flex 弹性卡吸收: 左最近编辑, 右今日待办 |
| `SearchOverlay.vue` | Global full-text search overlay |
| `QuickOpen.vue` | Fuzzy file finder overlay |
| `SettingsModal.vue` | Two pages — 偏好设置 (sidenav anchor sections: 外观 / 存储位置 / 素材服务 / 应用内浏览器 / 每日笔记 / 版本历史 / 附件管理) and 帮助文档 (guides.ts content). 外观 hosts the editor-mode toggle (实时预览 / 源码模式) |
| `MaterialCenter.vue` | Material search panel (Unsplash/Pexels/Pixabay) |
| `TemplatePicker.vue` | Template selection grid |
| `TrashPanel.vue` | Deleted items management |
| `CountdownPanel.vue` | 倒数日管理面板：新建/编辑/删除（`countdown:*` IPC），每年重复、置顶、6 色卡；天数在渲染层 `utils/countdown.ts` 计算（本地自然日差，yearly 2/29 平年按 2/28） |
| `CalendarPanel.vue` | Calendar date picker for daily notes |
| `PasswordModal.vue` | Password set/verify dialog |
| `ConfirmDialog.vue` | Custom confirmation dialog |
| `PromptDialog.vue` | Custom text input dialog |
| `ToastOverlay.vue` | Toast notifications |

Stores: `files` (tree), `tabs` (open tabs + noteCache, `openWebTab`/`updateWebPath` for web tabs), `settings`, `search`, `lock`, `backlinks` (consumed by NoteInfoPanel 反链 tab; rescan on panel open / note switch), `properties` (frontmatter fields, pure state), `toc` (headings for NoteInfoPanel), `countdown` (倒数日 events + sorted/strip views, 30s clock for stale day labels).

## IPC Handlers

| Domain | File | Key Operations |
|--------|------|----------------|
| `fs:*` | `filesystem.ts` | Tree, note CRUD, file ops, images, assets, trash (23 channels) |
| `search:*` | `search.ts` | Full-text search, tag listing (`search:tags` scans all frontmatter `tags`, locked notes skipped) |
| `settings:*` / `vault:*` | `settings.ts` | Get/set settings, vault config, choose/reset vault path |
| `lock:*` | `lock.ts` | Lock/unlock, password management (9 channels) |
| `history:*` | `history.ts` | List, read, clear snapshots |
| `material:*` | `materials.ts` | Search/download from Unsplash/Pexels/Pixabay (API keys from settings.json) |
| `templates:*` | `templates.ts` | List, read, create, delete |
| `stats:*` | `stats.ts` | Vault statistics |
| `backlinks:*` | `backlinks.ts` | Scan backlinks for a note |
| `shell:*` | `index.ts` | Open in Finder, open external; `open-in-window` (legacy, unused by renderer); `clear-browser-data` clears default session storage (shared by webview tabs) |
| `session:*` | `session.ts` | Save/load/clear tab session for restore on restart (tabs carry `type: 'note' \| 'web'`) |
| `daily:*` | `daily.ts` | Open/list daily notes (`<vault>/.daily/`); `daily:capture` 追加「- HH:MM 内容」到「## 快速记录」，`daily:append-todo` 追加「- [ ] 内容」到「## 今日事项」（均 append-only，笔记/小节不存在自动创建，`ensureDailyNote` + `appendToSection`）；`daily:toggle-todo` 按文本翻转 checkbox（只改标记不增删行）。欢迎页追加/勾选后经 `tab-refresh` 同步已打开的编辑器 |
| `countdown:*` | `countdown.ts` | 倒数日 list/save/delete，存储于 `<vault>/data/countdown.json`，save/delete 返回全量列表 |
| `web:*` | `web.ts` | Fetch page title for URL paste |
| `epub:*` | `epub.ts` | EPUB metadata/toc extraction for the in-app reader |
| `note-index` | `note-index.ts` | Shared in-memory index of all vault notes; used by search, backlinks, stats, filesystem to avoid repeated disk reads |

## Adding a New IPC Handler

1. Create `src/main/ipc/<domain>.ts` with `register*IPC()` function
2. Import and call it in `src/main/index.ts`
3. Add IPC channels in `src/preload/index.ts` under `window.api.<domain>`
4. Add types in `src/preload/index.d.ts`
