# ViewLab

**Build and learn iPhone apps in your browser. No Mac needed.**

**Try it: <https://viewlab.pawanjoshi.dev>**

[![CI](https://github.com/pwnjoshi/ViewLab/actions/workflows/ci.yml/badge.svg)](https://github.com/pwnjoshi/ViewLab/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

ViewLab lets you design iPhone screens, write SwiftUI and watch it run on a phone preview, practise Swift in a
playground, and prepare for Swift/SwiftUI exams, all in one browser tab. No account, nothing to install,
and it works offline once loaded.

![ViewLab landing page](docs/screenshots/landing.png)

## What's inside

### Live SwiftUI previews
Edit SwiftUI code and the phone beside it updates as you type. The code really runs: `if`/`switch`,
functions, `@State`, `@Binding`, `@Observable` objects, navigation, sheets and alerts all behave as in Swift,
and errors show with their line number.

![Live SwiftUI preview: modifier order](docs/screenshots/live-preview.png)

![Live SwiftUI preview: NavigationStack push](docs/screenshots/live-navigation.png)

### Learn: an exam-focused Swift and SwiftUI course
Nine sessions, from "Exam essentials" to Charts, with runnable examples, predict-the-output cells, bug hunts,
quizzes, viva cards, an exam-traps page, a timed mock exam, a 4–5 hour cram plan and a 38-lab practical workbook.
Progress is saved in your browser.

![Learn course hub](docs/screenshots/learn.png)

### Studio: design apps visually
Start from a template, add screens and views from a library, edit them in an inspector or as code, preview them on
nine iPhone and iPad sizes, run them in a simulator window or on your own phone, and export real SwiftUI for Xcode.

![Studio editor](docs/screenshots/studio.png)

### Swift Playground
Plain Swift that runs as you type, with results beside each line and Swift-style error messages.

![Swift Playground](docs/screenshots/playground.png)

## Run it locally

You need a current LTS version of [Node.js](https://nodejs.org) (CI uses Node 24). Nothing else is required to run the site.

```bash
git clone https://github.com/pwnjoshi/ViewLab.git
cd ViewLab
node web/serve.mjs
```

Open <http://localhost:8080> (landing page) or <http://localhost:8080/studio> (the app).
Add `--lan` to open it on your phone over Wi-Fi with a QR code.

## Development

```bash
npm install                        # dev tools: tests, type check, bundler
npm install --prefix web           # runtime helpers used by the build
npx playwright install chromium    # browser for the end-to-end tests

npm test                           # Swift interpreter, lesson and Studio tests
npm run typecheck                  # TypeScript checks on the JavaScript (JSDoc)
npm run test:e2e                   # browser tests, desktop and phone
npm run package                    # production build in deploy/
```

Every push and pull request runs the full check in GitHub Actions: type check, unit tests, browser tests,
packaging, then the browser tests again on the packaged site.

The [developer guide](docs/DEVELOPMENT.md) covers the architecture, the Swift interpreter, the live SwiftUI engine,
the Swift → WebAssembly runtime, testing and deployment. Plans and known limits are in the [roadmap](docs/ROADMAP.md).

## Tech

Plain HTML, CSS and JavaScript modules: no framework and no backend. Everything runs in the browser and your data
stays on your device.

- **Swift interpreter** written in JavaScript (`web/studio/js/pg/`) runs Playground code and lesson examples.
- **Live SwiftUI engine** (`web/studio/js/swiftui/live.js`) draws the views that interpreted SwiftUI code builds.
- **Studio** keeps a project model that renders to the preview and converts to and from SwiftUI code.
- **Installable web app** with a service worker for offline use.
- **Experimental:** a SwiftUI-style framework written in Swift and compiled to WebAssembly (`framework/`).

## Deploy

`npm run package` writes a static site to `deploy/`. Host it on Netlify, Cloudflare Pages or Vercel; the build
includes their config for clean URLs (`/studio` rather than `/studio.html`). Netlify can build straight from this
repository using `netlify.toml`.

## Limits, honestly

- ViewLab is **not Apple's SwiftUI**. It reimplements part of the API to run in a browser, so layouts are close but
  not pixel-exact, animations jump, and networking, files and SwiftData don't run. To ship an app to the App Store you
  still need Xcode on a Mac; ViewLab's code export gives you a starting project.
- The Swift interpreter covers a large teaching subset of Swift, not the whole language. Its results were checked
  against the real Swift compiler for the course and test programs.
- SF Pro and SF Symbols can't be bundled for the web; ViewLab uses the Inter font and SF-style icons instead.

## License

[MIT](LICENSE) © 2026 Pawan Joshi. The bundled Inter font is under the SIL Open Font License
(`web/studio/fonts/Inter-OFL.txt`).

Swift, SwiftUI, Xcode, iPhone, iPad and Mac are trademarks of Apple Inc. ViewLab is an independent project and is not
affiliated with or endorsed by Apple.
