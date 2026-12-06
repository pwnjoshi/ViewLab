# Learn: lesson format

Each session is one ES module, `sN.js`, exporting a plain object. `s1.js` is the reference: copy its style.
`course.js` lists the sessions in order. `learn.js` (in `js/`) renders them; `demos.js` holds interactive demos.

## Session object

| Field | Meaning |
|---|---|
| `id`, `n` | `"s3"`, `3` |
| `title`, `minutes`, `covers`, `summary` | Shown on the course page |
| `goals` | 4–6 "you will be able to" lines |
| `sections` | `[{ id, title, blocks: [...] }]`: the lesson, in order |
| `projects` | App projects (see below) |
| `traps` | `[[codeOrConcept, result], ...]`: the exam-trap cheat sheet |
| `quiz` | `[{ q, code?, options: [...], answer: index, why? }]`: MCQs, 15–20 |
| `viva` | `[[question, answer], ...]`: spoken-exam and interview answers, 12–18 |

Text fields accept inline `` `code` `` and `**bold**`. Nothing else is parsed; there is no HTML.

## Blocks

| Block | Renders as | Checked by `scripts/test-learn.mjs` |
|---|---|---|
| `{ p: "text" }` | Paragraph | |
| `{ h: "text" }` | Sub-heading | |
| `{ list: ["...", ...] }` | Bullet list | |
| `{ table: [[head...], [row...], ...] }` | Table; first row is the header | |
| `{ tip: "text" }` | Tip callout | |
| `{ trap: "text" }` | Exam-trap callout | |
| `{ code: "swift", caption?: "text" }` | Read-only Swift/SwiftUI code with a Copy button | |
| `{ run: "swift", out: "exact output" }` | Editable code with Run; plain Swift only | Must print exactly `out` |
| `{ predict: "swift", out: "...", options: [...] }` | "What does this print?" then reveal by running | Must print `out`; `options` must contain `out` |
| `{ fails: "swift", why: "text" }` | Code that doesn't compile, with the reason | Must be rejected |
| `{ demo: "name" }` | Interactive demo from `demos.js` | |
| `{ studio: "template", text: "..." }` | Button that opens a Studio template | |
| `{ bughunt: "swiftui", bugs: [[label, what, fix], ...], caption? }` | Code with `// [A]` markers; the learner writes what's wrong, then reveals the key | Each label has a `[label]` marker |
| `{ reveal: "question", answer: "text", code?: "swift" }` | Predict-then-reveal for things the Playground can't run (SwiftUI redraws, lifecycle logs, compiler errors) | `answer` present |
| `{ preview: "swiftui", caption? }` | Editable SwiftUI beside a live phone. The code really runs (Playground interpreter + `swiftui/live.js`): `if`/`switch`, functions, structs, classes, `@State`, `@Binding`, `@Observable`, `@Environment(\.dismiss)`, NavigationStack, sheets, alerts, List/Form and the common controls and modifiers. Edits re-run it and keep `@State`; `print` shows under the phone. Not run: networking, files, SwiftData, real maps, animations (changes jump) | |

`run`, `predict` and `fails` run in the Playground interpreter, which is plain Swift with no SwiftUI and
almost no Foundation. Everything else (SwiftUI, Codable, SwiftData, Charts) goes in `code` blocks.

## Projects

```js
{ id, title, level: "Practice" | "Lab" | "Capstone", goal, concepts: [...], steps: [...], tests: [...],
  files: [{ name: "ContentView.swift", code, out? }],
  playground: true,   // plain Swift: opens in the Playground; each file needs `out`, and is checked
  studio: "settings", // optional: a Studio template with a similar layout to start from
  solution: [{ name, code }], // optional: hidden behind "Show solution"; then `files` is the starter code
  why: [[question, answer], ...], // optional: reflection questions about this build, shown after the tests
  bugs: [[label, what, fix], ...] // optional: for "fix the broken file" projects (the starter has `// [A]` markers)
}
```

For a `playground: true` project every file in `files` needs `out`, and so does every `solution` file you want checked.

## Lab workbook

`labs-a.js` and `labs-b.js` export `UNITS`, joined in `labs.js`:

```js
{ id: "lab-binding", title: "State and Binding", session: "s4", intro: "text", projects: [ ...projects ] }
```

Project ids are unique across sessions and labs. Every lab is an original exercise: never copy university or
textbook code or wording.

## Writing rules

- Every output shown must come from a checked block. Run `node scripts/test-learn.mjs sN`.
- Then compile the same samples with real Swift: `$env:LEARN_DUMP="dir"; node scripts/test-learn.mjs`,
  then `scripts/check-with-swiftc.ps1 -Dir dir`.
- Don't print class instances, sets or dictionaries with more than one key: real Swift prints module-qualified
  class names and unordered collections in any order. Print `.sorted()` or individual values.
- Target iOS 17. Name the version when an API is newer (for example `Tab` in `TabView` is iOS 18).
