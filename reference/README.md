# Reference set

ViewLab runs SwiftUI with its own interpreter and renderer, not Apple's. Learners trust what the preview shows, so a wrong preview teaches the wrong thing. This folder measures how close ViewLab is.

- [cases.js](cases.js): SwiftUI programs, each with checks for what a real iPhone shows.
- [cases-hard.js](cases-hard.js): harder cases (alignment, layout negotiation, navigation flows, observation, menus, more Swift), merged into the same set.
- [cases-harder.js](cases-harder.js): a third set (layout negotiation, number formats, editable lists, presentation styles, more Swift). Number formats assume the en_US locale.
- [COMPAT.md](COMPAT.md): the latest score, by area, with every failure and every unsupported view or modifier. Generated.
- [report.json](report.json): the same, as data. Generated.

```
npm run compat                    # run everything, rewrite COMPAT.md and report.json
npm run compat -- nav sheet       # only cases whose id contains "nav" or "sheet"
npm run compat -- --selftest      # wrong expectations that must all fail (checks the checker)
```

## What the checks are, and are not

Each check states **documented SwiftUI behaviour**:
- the text on screen;
- top-to-bottom order and same-row layout;
- sizes given explicitly by `frame`, `padding`, `spacing` or reported by `GeometryReader`;
- what a tap or typing changes;
- whether the preview says it cannot show something.

The checks look at what is on screen, not at how ViewLab builds its page, so the same checks would hold for a screenshot from Xcode.

They do **not** yet cover looks: fonts, colours, default spacing and padding, corner radii, animation curves. Those need real iOS output.

## Adding iOS ground truth (needs a Mac with Xcode)

No case has been checked on a device or simulator yet. When a Mac is available:

1. Make an Xcode project that has every case's code as its own view (each `ContentView` renamed to the case id).
2. Write a UI test, or use `ImageRenderer`, to save a PNG of each view on one simulator (for example iPhone 16, iOS 18, light mode) into `reference/ios/<id>.png`.
3. Extend `scripts/compat.mjs` to screenshot ViewLab's phone for the same case, and record a pixel-difference score next to the behaviour checks.

Keep the device, iOS version and appearance in the report, since default metrics change between iOS versions.

## Adding a case

Add an entry to `CASES` with an `id`, an `area`, a `title`, the `code`, and `checks` (the comment at the top of cases.js lists every kind). Before adding, check that the expectation is documented SwiftUI behaviour and not just what ViewLab happens to do. Run the case on its own, and if it fails, find out whether ViewLab or the case is wrong before you record the result.
