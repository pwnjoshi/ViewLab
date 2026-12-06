# Roadmap

## Status (2026-12-06)

| Phase | Scope | Status |
|---|---|---|
| A | Phone preview (QR + live reload), installable web app, offline deploy build | **Done, tested in the browser** |
| Studio | Landing page, projects, wizard, editor, inspector, import/export, Run on iPhone | **Done, tested in the browser**; not yet tested on a physical iPhone |
| Code editor | Editable SwiftUI per screen with a live canvas, diagnostics, Issues list, completion, two-way selection | **Done, tested in the browser.** The preview is a parser for a SwiftUI *subset*; anything else is a warning |
| B | Swift runtime breadth: layout engine, `List`, `NavigationStack`, `TabView`, `Image`, shapes, animation, `@Observable` | Builds on Windows (Swift 6.4.3 + Wasm SDK, 2026-12-06): 3.8 MB raw / 1.04 MB brotli after wasm-opt. Needs Developer Mode for symlinks; the GitHub Actions workflow is the alternative |
| C | Studio ↔ runtime: compile the exported code with WebUI itself, so the preview *is* real Swift | Blocked on B, plus a build service |
| D | Compatibility suite and benchmarks | Partly possible now (Studio); the rest needs B |

## How we'll know it's better (measurable, not feature counts)

1. **Coverage:** the share of a fixed set of real SwiftUI sample screens that WebUI compiles *unchanged*.
   This is the main number to report.
2. **Correctness:** exported Studio projects compile in Xcode with zero edits. This needs one Mac run per release.
3. **Speed:** first render under 300 ms on a mid-range iPhone over Wi-Fi; edit-to-phone latency under 1.5 s.
4. **Size:** Wasm transfer under 1.5 MB (currently 1.25 MB brotli).

## "Every iOS framework": what's realistic

Apple ships a few hundred frameworks. Many need hardware, entitlements, or Apple services that a browser
cannot reach. So we split them into three tiers instead of promising "all":

| Tier | Frameworks | Browser equivalent |
|---|---|---|
| **1: Build** | SwiftUI (core views, navigation, lists, forms, controls), Observation, Swift Charts (subset), Foundation basics (via swift-foundation on Wasm) | DOM, SVG, our layout engine |
| **2: Map to web APIs** | URLSession → `fetch`; UserDefaults → `localStorage`; CoreLocation → Geolocation; AVFoundation playback → `<audio>`/`<video>`; camera capture → `getUserMedia`; notifications → Web Push (installed web apps on iOS 16.4+); MapKit → a web map library; PhotosUI picker → `<input type=file>` | Needs a permission prompt per API; behaviour differs from iOS |
| **3: Not possible in a browser** | HealthKit, HomeKit, CallKit, NFC (Core NFC), ARKit/RealityKit with full fidelity, App Clips, widgets/Live Activities, StoreKit/in-app purchase, iCloud/CloudKit private data, background modes | Out of scope. Say so plainly in the docs and the UI |

## Not planned

- Running Apple's real SwiftUI in the browser (closed-source, Apple platforms only).
- Building `.ipa` files on Windows with an iOS SDK copied from Xcode. Apple's licence only allows the SDK
  on Apple-branded computers. Native builds go through Xcode on a Mac (or a Mac CI service).

## Swift Playground: known gaps

- It's an interpreter for a Swift subset, not swiftc. Compile-time checks (types, exhaustiveness, unused
  results) happen only when the line runs.
- Not supported: SwiftUI/UIKit, most of Foundation (Date, URL, JSON, networking), async/await, actors,
  key paths, custom subscripts and operators, macros, result builders, `Codable`.
- The 38 runnable test programs print the same output under real `swiftc` 6.4.3 (checked on Windows).
  That covers only what the tests cover; untested programs may still differ.
- Class instances print as `Name`, while real Swift prints a module-qualified name such as
  `__lldb_expr_5.Name`. Dictionaries keep insertion order; real Swift's order is unspecified.

## Known gaps in the Studio today

- One screen-level layout per screen (List or Scroll); no free-form positioning, no custom fonts or images.
- The code editor's live preview understands the subset the Studio can draw: the 17 library views, their
  common modifiers, `NavigationStack`, `List`/`Form`/`ScrollView` roots, `toolbar` and `alert`. `ForEach`
  over ranges or literal/`@State` arrays and `if` with conditions on starting `@State` values are previewed.
  Sheets, `.onAppear`/`.task`, custom views, computed properties, `Color`, `.opacity` and similar are kept in
  the file but shown as "not previewed".
  Closing that gap properly means phase C: running the real code through the Swift runtime.
- `@State` is per screen; there is no shared app model (`@Observable`) or data flow between screens yet.
- Actions are navigate / alert only; no custom logic (that needs the Swift runtime, Phase C).
- The preview approximates iOS metrics; it isn't pixel-identical to UIKit rendering.
- Landscape and iPad layouts are approximations of iOS's (safe areas, iPad top tab bar, readable widths); no
  split view, sidebar or multitasking sizes yet. Dynamic Type sizes aren't simulated.
- Liquid Glass is imitated with CSS (blur, saturation, rim light). It doesn't bend the content behind it.
