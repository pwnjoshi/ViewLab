# ViewLab: developer guide

How ViewLab is built, tested and deployed. For an overview, see the [README](../README.md).

## Run it

```powershell
node web/serve.mjs --lan      # Studio + phone preview, prints a QR code
```

Open http://localhost:8080 for the landing page, or http://localhost:8080/studio to go straight to the Studio.
Without `--lan`, the server only listens on this computer.

## ViewLab Studio

No sign-in. Projects are saved in the browser (`localStorage`), with undo and redo.

- **Projects:** create from 4 templates (Tabbed App, Settings, Onboarding, Blank) with a wizard for name,
  organization / bundle ID, accent colour, icon symbol, device and appearance. You can also search, sort,
  rename, duplicate and delete projects.
- **Import / export:** `.webui` project files (validated on import), SwiftUI source as a `.zip`, a single
  screen as `.swift`, and share links that carry the whole project in the URL fragment, so nothing is uploaded.
- **Editor:**
  - Screens list and outline tree, with drag-and-drop, move, duplicate and delete.
  - A library of 17 views: Text, Label, Image, Button, Navigation Link, Text Field, Toggle, Slider,
    Stepper, Segmented Picker, Progress, VStack, HStack, ZStack, Section, Spacer and Divider.
  - An inspector for each view; screen settings (title, large or inline, List or Scroll layout, toolbar
    items); and app settings (identity, accent, icon, appearance, device, stack or tab bar).
- **Canvas (like Xcode's):** 9 devices with their screen sizes: iPhone 16 Pro (6.3″), 16 Pro Max (6.9″),
  16 (6.1″), 16 Plus (6.7″), 16e (6.1″, notch), SE (4.7″, home button), iPad mini (8.3″), iPad Air 11″ and
  iPad Pro 13″. The bottom bar has portrait / landscape, light / dark for the preview, zoom (− / % / + / fit)
  and **Variants**: light and dark side by side, three device sizes, or both orientations. The same controls are
  in the Code view's canvas. In *Select* mode, clicking a view selects it. In *Interact* mode you can push and pop screens, switch tabs, use toggles, sliders, steppers
  and pickers, and show alerts.
- **iOS 26 look:** a titanium device frame with side buttons, the Dynamic Island, a 9:41 status bar
  (signal, Wi-Fi, battery) and the home indicator. Tab bars, toolbar buttons, alerts and `.glass` buttons
  use a Liquid Glass material: backdrop blur and saturation, a specular rim and a sheen. The tab bar floats
  as a capsule, and the large title fades under a scroll-edge blur. Controls follow iOS 26 sizes (wider
  switch, capsule stepper and segmented picker). This is CSS that imitates the material; it doesn't refract
  the content behind it the way the real one does.
  - Fonts and symbols: SF Pro and SF Symbols are licensed for Apple platforms only and can't be bundled
    for the web. On Apple devices the real SF font is used. Elsewhere the bundled **Inter** (SIL Open Font
    License, `studio/fonts/`) stands in. Icons are hand-drawn SF-style glyphs; tab bars and row tiles use
    the filled variants, as iOS does.
- **Demo links:** `studio#/demo/tabs` (also `settings`, `onboarding`, `blank`) creates a project
  from that template and opens it; add `/run` (`#/demo/tabs/run`) to start it in the Simulator. `run.html?template=settings&appearance=dark` shows a template full
  screen without saving anything.
- **Code view (Xcode-style):** write SwiftUI and watch the canvas beside it update as you type.
  - Each screen's file is editable. The code is parsed about 0.25 s after you stop typing and becomes
    the screen's design, so the canvas, outline and inspector follow it. Your exact code is what gets exported.
  - Deleting all of a file's code empties that screen in the preview (with a warning that the exported
    project needs the view back). Undo restores it.
  - Errors show as a red gutter marker, a squiggle, an inline message and an entry in the Issues list
    (click to jump to it). While there are errors the canvas says *Preview paused* and shows the last good
    preview greyed out.
  - Code the preview can't show (for example `.opacity`, `Color`, custom views) is a yellow warning. It
    stays in your file and in the export, but the canvas leaves it out.
  - `ForEach` over a range (`0..<5`, `1...3`) or an array of literals / an `@State` array is previewed
    (up to 50 items), with `Text("\(item)")` interpolation. `if`/`else` is previewed by evaluating the
    condition against the starting `@State` values (`!`, `&&`, `||`, comparisons, `.count`, `.isEmpty`).
    Both show as blue notes, not warnings. A design edit writes the loop out as plain rows and keeps only
    the shown branch of an `if`, so undo if you want the code back.
  - Completion: type a view name, or `.` for modifiers and values (Ctrl+Space opens it). Snippets insert
    Xcode-style `<#placeholders#>`; Tab jumps to the next one.
  - Editing: auto-indent, bracket and quote pairing, Tab / Shift+Tab, Ctrl+] / Ctrl+[, Ctrl+/ to comment.
  - Click a view on the canvas to highlight its code. Move the cursor in the code to select that view.
  - A design or inspector edit rewrites that screen's code from the design. If that drops unsupported
    code, a message says so, and Undo brings it back. *Regenerate* does the same on purpose.
  - The App, ContentView and Components files are generated from app settings and are read-only.
- **Run on iPhone:** with `--lan`, a QR code opens the app on your phone over Wi-Fi, and edits appear
  within about a second. Without it, the share link works on any device.
- **Installable:** add it to the Home Screen (web app manifest, icons, safe areas) and it works offline
  in deployed builds (service worker).
- **Run and the Simulator:** ▶ Run (Ctrl+R) first checks every screen's code, like a build. With errors
  the toolbar shows *Build failed* and the Code view opens at the first error. Otherwise a Simulator window
  opens with the app running: tap through it, go Home (back to the first screen), rotate it, switch light or
  dark, **save a screenshot** (a PNG of the screen at the device's real resolution, e.g. 1206×2622 for iPhone 16 Pro;
  in Safari it saves an SVG instead, because Safari won't export that canvas), open it in its own browser tab,
  or send it to your iPhone. It updates as you edit. Drag it by its
  title bar and resize it from the corner. ■ Stop (Ctrl+.) closes it. The toolbar pill shows the scheme,
  the run destination (click it to pick from the 9 devices) and the status.
- **Inspectors (icon bar, like Xcode's):**
  - *File*: the screen's Swift file (path, lines, size, generated or hand-edited, target, deployment), with
    Open in Code, Copy and Download.
  - *History*: every change this session. Click one to go back to it, or forward again.
  - *Quick Help*: the SwiftUI declaration, summary and minimum iOS version for the selected view, with a
    link to Apple's documentation.
  - *Attributes*: edit the selected view or screen. *App*: app-wide settings.
- **Workspace:** the toolbar buttons at each end show or hide the navigator (left) and inspector (right),
  also Ctrl+0 and Ctrl+Alt+0. Drag a panel's edge to resize it (navigator, inspector, the Code view's file list
  and its canvas); double-click the edge to reset. Sizes are remembered. **Appearance** in the toolbar sets the
  Studio to System / Light / Dark and the iPhone preview to Light / Dark.
- **Shortcuts:** Ctrl+Z / Ctrl+Shift+Z undo / redo, Delete removes, Ctrl+D duplicates, Alt+↑/↓ moves,
  Esc deselects, Ctrl+S saves.

### Swift Playground

`studio#/playground` (or **Playground** on the projects page) is a page for plain Swift, like an Xcode
playground: type code and it runs about 0.65 s after you stop typing (or press ▶ / Ctrl+Enter).

- Each line's result appears in the column on the right: a value, the text a `print` wrote, or
  "(N times)" for lines inside loops. `print` output goes to the console underneath; click a line there
  to jump to the code that printed it.
- Errors use Swift's wording where possible: `Binary operator '*' cannot be applied to operands of type
  'Double' and 'Int'`, `Fatal error: Index out of range`, `Unexpectedly found nil while unwrapping an Optional
  value`, `Cannot assign to value: 'x' is a 'let' constant`, `Switch must be exhaustive`. It also gives Xcode's
  warning for a `var` that is never changed.
- 8 examples (values, control flow, optionals, collections, functions and closures, structs and classes,
  enums and protocols, errors), several playgrounds saved in the browser, download as `.swift`.
- The code runs in a Web Worker. An endless loop stops after 4 seconds and the page stays usable.

**What it is:** an interpreter for a subset of Swift, written in JavaScript (`web/studio/js/pg/`). It is
not the Swift compiler. It runs:
- values (with Int/Double kept apart and integer literals adapting, as in Swift);
- optionals;
- arrays, dictionaries, sets and ranges;
- control flow, and `switch` with patterns;
- functions, closures and `inout`;
- structs (value semantics), classes (reference semantics, inheritance), and enums with raw and associated values;
- protocols with extensions, generics, and `throw`/`catch`.

It does not run (in the Playground):
- UIKit or most of Foundation (SwiftUI runs in Learn's live previews, below);
- `async`/`await`;
- custom subscripts or custom operators; key paths only as `\.name` / `\.0` functions.

Type errors are reported when the line runs, not before, so a branch that never runs isn't checked.
Recursion deeper than about 900 calls stops; real Swift allows far more.

**How it was checked:** `node scripts/test-playground.mjs` runs:
- 25 intro-course programs and 17 expected-error cases, which I wrote alongside the interpreter;
- 14 harder programs written afterwards as a held-out set (class hierarchies, `Comparable`, `reduce(into:)`,
  `lazy`, `Result`, string indices, `[Any]` with casts).

The held-out set first found 5 bugs, which are fixed. All 56 pass now.

The 38 programs that should run were then compiled with real `swiftc` 6.4.3 on Windows and their output
compared with the expected output. On the first try 36 of 38 matched exactly. The 2 differences were real:
`components(separatedBy:)`, `trimmingCharacters(in:)` and `String(format:)` come from Foundation, and
Swift rejects them without `import Foundation`, which the Playground had allowed. The Playground now
needs the import for those and for the C math functions (`sqrt`, `pow`, ...), as Swift does. All 38 now
match. The error cases weren't compared, since Swift's error messages are worded differently.

Speed: about 1.5 million simple operations per second. Summing 1 to 1,000,000 in a loop takes about
0.7 s; `fib(22)` recursively takes about 60 ms.

**Be clear about the preview:** the Studio canvas is drawn by JavaScript from the project model. It is
*not* compiled Swift. The exported code targets Apple SwiftUI (iOS 17+), and building it for an iPhone
needs Xcode on a Mac. The exporter was checked for valid structure and string escaping, but it has not
been compiled with Xcode yet; that check is on the roadmap.

### Files

```
web/index.html            landing page
web/studio.html           Studio app shell
web/run.html              full-screen runner (phone, share links, live sessions)
web/demo.html             Swift → Wasm runtime demo
web/studio/css/           glass.css (design system), device.css (iOS preview), studio.css, landing.css
web/studio/js/            model, store (persistence + undo), render (preview), codegen (SwiftUI),
                          swiftparse (SwiftUI subset → design), codeeditor + swiftapi (editor and
                          completion), inspector, editor, share (import/export/run), zip, ui, icons,
                          playground (Swift Playground page)
web/studio/js/pg/         Swift Playground interpreter: parse.js, runtime.js, worker.js, examples.js
web/serve.mjs             dev server: live reload, --lan QR, live-session API, precompressed files
scripts/package.mjs       builds deploy/ for static hosting
scripts/make-icons.mjs    draws the app icons
scripts/test-playground.mjs  Swift Playground interpreter tests (scripts/playground-tests/)
```

### Live SwiftUI previews (Learn)

Lesson SwiftUI examples run for real: the Playground interpreter executes the code with a SwiftUI host
(`web/studio/js/swiftui/live.js`), which draws the views it builds inside the iPhone frame.

- Supported: `if`/`switch`/`guard` in `body`, helper functions, structs and classes, `@State`, `@Binding`,
  `$x`, `Binding(get:set:)`, `@Observable` objects, `@Environment(Type.self)` and `\.dismiss`, `@FocusState`,
  `@AppStorage`, NavigationStack (links, `navigationDestination`), sheets, alerts, confirmation dialogs,
  TabView, List/Form/Section, `onDelete`, toolbars, the common controls and modifiers, `onAppear`/`onChange`/`task`,
  Charts marks (drawn as SVG), `#Preview`. A view that needs data gets sample values, as a `#Preview` would pass.
- Edits re-run the code after 0.3 s and keep `@State`; `print` output shows under the phone; build and runtime
  errors show with their line.
- Not run: networking, files, SwiftData persistence, real maps, animations (changes jump), pixel-exact layout.
  It is not Apple's SwiftUI, so check important layouts in Xcode.
- Tests: `e2e/swiftui-engine.spec.js` (22 engine cases plus a check that every lesson preview starts cleanly).

## Learn (exam prep)

`studio#/learn`: a 9-session Swift and SwiftUI course (iOS 17; session 0 is "Exam essentials") with runnable examples, predict-the-output
cells, bug hunts, quizzes, viva cards, an exam-traps page and a timed mock exam. Progress stays in the browser.

- **Exam in 4–5 hours** (`#/learn/cram`): a timed route through only the high-yield sections. It holds no content
  of its own; every step links to the sessions (`learn/cram.js`), so the sessions are the single source of truth.
- **Lab workbook** (`#/learn/labs`): 38 original practical builds in 8 units, each with starter code, steps, tests,
  a hidden solution and "why" questions (`learn/labs-a.js`, `learn/labs-b.js`).
- Format: `web/studio/js/learn/README.md`.

What is verified: every plain-Swift sample runs in the Playground interpreter (`node scripts/test-learn.mjs`,
361 checks) and the 129 output samples were also compiled with real swiftc 6.4.3 on Windows (0 problems).
SwiftUI, Charts and SwiftData code in lessons and labs has **not** been compiled (no SwiftUI SDK on Windows);
check it in Xcode before relying on it.

Other checks: `node scripts/test-studio.mjs` (65 Studio component types round-trip through code, 160 checks)
and `node scripts/test-playground.mjs`. Known interpreter limit: `deinit` never runs (no reference counting).

## Tech stack and development

The app is plain HTML, CSS and JavaScript modules: no framework and no build needed to run it. Everything runs in
the browser and data stays on the device (browser storage); there is no backend.

| Part | Where |
|---|---|
| Pages | `web/index.html` (landing), `web/studio.html` (app, hash routes), `web/run.html` (phone runner) |
| Studio | `model.js` → `render.js` (preview) → `codegen.js` (SwiftUI export) ↔ `swiftparse.js` (import), inspectors |
| Swift Playground | `pg/parse.js`, `pg/values.js`, `pg/runtime.js` (tree-walking interpreter), run in a worker |
| Learn | `learn.js`, `learn-tracks.js` (cram plan, labs); content is data in `learn/*.js` |
| Install / offline | `manifest.webmanifest` + generated `sw.js` (precache); Install button when the browser allows it |

Commands (run `npm install` once at the repository root; `npx playwright install chromium` for browser tests):

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on http://localhost:8082 with live reload |
| `npm test` | Interpreter, lesson and Studio round-trip tests (Node) |
| `npm run test:e2e` | Playwright browser tests (desktop and phone) against the dev server; `E2E_ROOT=deploy` tests the packaged build |
| `npm run typecheck` | TypeScript check of the JS via JSDoc; fails only on errors beyond `scripts/typecheck-baseline.json` |
| `npm run package` | `deploy/` with Vite-bundled, minified pages plus the service worker (`package:plain` skips Vite) |
| `npm run check` | typecheck + tests + browser tests |

## Deploy

```powershell
node scripts/package.mjs                  # → deploy/
node web/serve.mjs 8081 --root deploy     # test it exactly as a static host serves it
```

Upload `deploy/` to a static host: Netlify (Drop or Git), Cloudflare Pages or Vercel. Use HTTPS:
installing to the iPhone Home Screen and offline mode need it. The live phone session (`--lan`) only
exists on the dev server; deployed builds use share links instead.

URLs are clean: `/studio`, `/run`, `/demo` (old `…/studio.html` links still open and the address bar is
tidied). The package writes `_redirects` (Netlify, Cloudflare Pages) and `vercel.json` (Vercel) for this,
because `/studio` is also the name of the scripts folder. GitHub Pages can't be told this, so there only
`/studio.html` works after a reload; prefer one of the other three.

Search engines: the app's `#/learn/...` routes can't be indexed, so `npm run package` also writes a static,
readable page per lesson (`/learn/<id>/`), a course index (`/learn/`), `sitemap.xml` and `robots.txt`
(`scripts/seo.mjs`). Canonical and share links use `SITE_URL` (default `https://viewlab.pawanjoshi.dev`); when
the site moves to a custom domain, set `SITE_URL` in Netlify's environment variables and in that one default.
`node scripts/screenshots.mjs` refreshes the README screenshots and `web/og-image.png` (the share image).

Before a deploy: `npm run check` (typecheck, unit tests, browser tests), then `npm run package` and
`E2E_ROOT=deploy npx playwright test`.

## WebUI runtime (Swift → WebAssembly)

### How it works

1. Your `View` structs are rebuilt on every render. A persistent graph of `Node`s (one per view) holds
   each view's DOM element and its `@State` storage, so state survives the rebuild.
2. A state change marks its node dirty. The runtime re-renders dirty nodes, parents first: event
   handlers flush at once, other changes on a microtask.
3. Each node's children are flattened (tuples, `if`/`else`, `ForEach`) into a keyed list and diffed.
   A node is reused when both its key *and* its view type match.
4. The core only talks to the DOM through the `Renderer` protocol (`DOMRenderer` in the browser,
   `TestRenderer` in tests).

Layout currently uses CSS flexbox (`web/webui.css`); a Swift layout engine is planned.

### Build on Windows (no WSL)

Swift for Windows 6.4.3 and the matching Swift SDK for WebAssembly were installed on this PC on
2026-12-06. `scripts/install-swift-windows.ps1` installs VS 2022 Build Tools and Swift. The Wasm SDK
was installed with the same `swift sdk install <url> --checksum <sum>` command as on Linux (step 2 below).

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build.ps1
```

`scripts/swift-dev.ps1` runs a command inside the Visual Studio developer environment that SwiftPM needs
on Windows (MSVC `link.exe` and `SDKROOT`). One manual step remains: JavaScriptKit's repository contains
symlinks, and Windows lets a normal user create them only with **Developer Mode** on (Settings → System →
For developers). The script checks this and stops with that instruction when it's off. It enables git
symlinks for its own process only and doesn't change your git config.

Two Windows-specific workarounds are built into `build.ps1`:

- `swift-autolink-extract` splits paths that contain spaces, so when the project path has one the script
  mirrors `framework/` to `%USERPROFILE%\.webui-build\framework` (robocopy, `.build` excluded) and builds there.
- Not `%LOCALAPPDATA%`: some desktop-app shells redirect that folder, which breaks JavaScriptKit's
  relative symlinks.

`wasm-opt` comes from the `binaryen` npm package (`npm install` in `web/`); `scripts/optimize.mjs` runs it
with Node, so no separate Binaryen install is needed. Set `WASM_OPT` to use another binary.

Status (2026-12-06): the full Windows build ran. `Demo.wasm` went from 9.5 MB to **3.8 MB raw / 1.49 MB
gzip / 1.04 MB brotli** after `wasm-opt`. The demo's first render took about 208 ms on localhost and the
counter worked. Unit tests were not rerun on Windows.

### Build in the cloud (GitHub Actions)

`.github/workflows/build-wasm.yml` builds the runtime on GitHub's Ubuntu runners (Swift 6.4.3 + Wasm SDK)
and uploads `web/dist` as the `webui-dist` artifact. Its first run on GitHub succeeded (2026-12-06).

### Build on Linux / WSL

1. Swift toolchain via swiftly (https://www.swift.org/install/linux/), plus `libncurses6`.
2. The Swift SDK for WebAssembly that **exactly matches** the toolchain (`swift sdk install <url> --checksum <sum>`).
3. `./scripts/test.sh` runs the native unit tests; `./scripts/build.sh` writes the Wasm build to `web/dist`.
   `wasm-opt` (Binaryen) is optional; with it the build runs `scripts/optimize.mjs`.

### Results (2026-12-05, Swift 6.4.3)

- 8/8 unit tests pass. Verified in the browser: counter, text binding, toggle, add/delete, `ForEach`
  reorder keeps per-row `@State`, and removing a view resets its state.
- Size: 9.3 MB raw / 2.6 MB gzip → **4.9 MB raw / 1.25 MB brotli** after `wasm-opt -Oz`.
  First render about 100 ms on localhost.

Toolchain gotchas: WSL needed `libncurses6`; `rsync` was unreliable on `/mnt/c` (the scripts use `tar`);
keep the WSL disk off a nearly full drive, because ext4 goes read-only when it can't grow.
