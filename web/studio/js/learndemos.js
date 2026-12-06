// Interactive demos used by Learn lessons ({ demo: "name" } blocks). Each one shows a SwiftUI idea with
// HTML and the matching Swift code side by side. They're simulations for learning, drawn in the browser:
// real SwiftUI layout can differ in small details (exact sizes, fonts), not in the idea shown.
import { h, icon } from "./icons.js";
import { highlightSwift } from "./codeeditor.js";

const code = (text) => { const pre = h("pre", { class: "lr-code ce-hl small" }); highlightSwift(pre, text); return pre; };
const seg = (options, value, onPick) => {
  const el = h("div", { class: "segmented", role: "group" });
  const draw = (v) => el.replaceChildren(...options.map(([k, l]) => h("button", { "aria-pressed": k === v, onclick: () => { draw(k); onPick(k); }, text: l })));
  draw(value);
  return el;
};
const frame = (title, ...kids) => h("div", { class: "lr-demo-frame" }, h("div", { class: "lr-demo-title" }, icon("sparkles", { size: 14 }), title), ...kids);

// ---------------------------------------------------------------- stacks
function stacks(host) {
  const st = { kind: "VStack", align: "center", spacing: 12 };
  const ALIGN = {
    VStack: [["leading", "Leading"], ["center", "Center"], ["trailing", "Trailing"]],
    HStack: [["top", "Top"], ["center", "Center"], ["bottom", "Bottom"]],
    ZStack: [["topLeading", "Top leading"], ["center", "Center"], ["bottomTrailing", "Bottom trailing"]],
  };
  const items = [["Swift", "#0a84ff", 84, 40], ["UI", "#ff9f0a", 48, 64], ["Stacks", "#30d158", 116, 30]];
  const stage = h("div", { class: "lr-stage" });
  const codeBox = h("div");
  const alignBox = h("div");
  const spacingIn = h("input", { type: "range", min: 0, max: 40, value: st.spacing, oninput: (e) => { st.spacing = Number(e.target.value); draw(); } });
  const spacingRow = h("label", { class: "lr-demo-ctl" }, h("span", { text: "spacing" }), spacingIn);
  const drawAlign = () => alignBox.replaceChildren(seg(ALIGN[st.kind], st.align, (k) => { st.align = k; draw(); }));
  const draw = () => {
    const box = h("div", { class: `lr-stack ${st.kind}` });
    const flexAlign = { leading: "flex-start", top: "flex-start", center: "center", trailing: "flex-end", bottom: "flex-end" };
    if (st.kind === "ZStack") {
      const [v, hz] = st.align === "center" ? ["center", "center"] : st.align === "topLeading" ? ["start", "start"] : ["end", "end"];
      Object.assign(box.style, { display: "grid", alignItems: v, justifyItems: hz });
    } else Object.assign(box.style, { display: "flex", flexDirection: st.kind === "VStack" ? "column" : "row", alignItems: flexAlign[st.align], gap: st.spacing + "px" });
    box.append(...items.map(([t, c, w, hgt]) => h("div", { class: "lr-chip-view", style: { background: c, width: w + "px", height: hgt + "px", gridArea: "1 / 1" }, text: t })));
    stage.replaceChildren(box);
    spacingRow.hidden = st.kind === "ZStack";
    const args = st.kind === "ZStack" ? `alignment: .${st.align}` : `alignment: .${st.align}, spacing: ${st.spacing}`;
    codeBox.replaceChildren(code(`${st.kind}(${args}) {\n    Text("Swift").frame(width: 84, height: 40).background(.blue)\n    Text("UI").frame(width: 48, height: 64).background(.orange)\n    Text("Stacks").frame(width: 116, height: 30).background(.green)\n}`));
  };
  drawAlign(); draw();
  host.append(frame("Try it: stacks and alignment",
    h("div", { class: "lr-demo-ctls" }, seg([["VStack", "VStack"], ["HStack", "HStack"], ["ZStack", "ZStack"]], st.kind, (k) => { st.kind = k; st.align = "center"; drawAlign(); draw(); }), alignBox, spacingRow),
    h("div", { class: "lr-demo-split" }, stage, codeBox),
    h("p", { class: "lr-small", text: "VStack alignment is horizontal (leading/trailing); HStack alignment is vertical (top/bottom). ZStack layers views back to front: the last view is on top." })));
}

// ---------------------------------------------------------------- modifier order
function modifierOrder(host) {
  const PALETTE = {
    padding: { swift: ".padding()", wrap: (el) => h("div", { class: "lr-mod", style: { padding: "14px" } }, el) },
    blue: { swift: ".background(.blue)", wrap: (el) => h("div", { class: "lr-mod", style: { background: "#0a84ff" } }, el) },
    yellow: { swift: ".background(.yellow)", wrap: (el) => h("div", { class: "lr-mod", style: { background: "#ffd60a" } }, el) },
    border: { swift: ".border(.red, width: 3)", wrap: (el) => h("div", { class: "lr-mod", style: { boxShadow: "inset 0 0 0 3px #ff3b30" } }, h("div", { style: { padding: "0" } }, el)) },
    frame: { swift: ".frame(width: 220)", wrap: (el) => h("div", { class: "lr-mod", style: { width: "220px", display: "flex", justifyContent: "center" } }, el) },
    capsule: { swift: ".clipShape(.capsule)", wrap: (el) => h("div", { class: "lr-mod", style: { borderRadius: "999px", overflow: "hidden" } }, el) },
  };
  let list = ["padding", "blue"];
  const stage = h("div", { class: "lr-stage" });
  const codeBox = h("div");
  const listBox = h("ol", { class: "lr-mod-list" });
  const draw = () => {
    let el = h("span", { class: "lr-mod-text", text: "Hello" });
    for (const m of list) el = PALETTE[m].wrap(el);
    stage.replaceChildren(el);
    codeBox.replaceChildren(code(`Text("Hello")\n${list.map((m) => "    " + PALETTE[m].swift).join("\n")}`));
    listBox.replaceChildren(...list.map((m, i) => h("li", {},
      h("code", { text: PALETTE[m].swift }),
      h("button", { class: "btn btn-ghost btn-small", title: "Move up", disabled: i === 0, onclick: () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(); } }, icon("arrow.up", { size: 12 })),
      h("button", { class: "btn btn-ghost btn-small", title: "Move down", disabled: i === list.length - 1, onclick: () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; draw(); } }, icon("arrow.down", { size: 12 })),
      h("button", { class: "btn btn-ghost btn-small", title: "Remove", onclick: () => { list.splice(i, 1); draw(); } }, icon("xmark", { size: 12 })))));
  };
  draw();
  host.append(frame("Try it: modifier order",
    h("div", { class: "lr-demo-ctls" },
      h("span", { class: "lr-small", text: "Add:" }),
      ...Object.entries(PALETTE).map(([k, v]) => h("button", { class: "btn btn-small", onclick: () => { list.push(k); draw(); } }, v.swift)),
      h("button", { class: "btn btn-ghost btn-small", onclick: () => { list = list.slice().reverse(); draw(); } }, icon("rotate.right", { size: 12 }), "Reverse")),
    h("div", { class: "lr-demo-split" }, h("div", {}, stage, listBox), codeBox),
    h("p", { class: "lr-small", text: "Each modifier wraps the view above it in a new view. So .padding().background(.blue) colours the padded area, but .background(.blue).padding() colours only the text, then adds clear space around it." })));
}

// ---------------------------------------------------------------- @State and @Binding
function stateBinding(host) {
  let mode = "binding";
  let parent = 0, childOwn = 0;
  const view = h("div", { class: "lr-demo-split" });
  const log = h("div", { class: "lr-demo-log" });
  const say = (t) => { log.prepend(h("div", { text: t })); while (log.children.length > 4) log.lastChild.remove(); };
  const draw = () => {
    const childValue = mode === "binding" ? parent : childOwn;
    const phone = h("div", { class: "lr-mini-phone" },
      h("div", { class: "lr-mini-label", text: "ContentView (@State count)" }),
      h("div", { class: "lr-big", text: String(parent) }),
      h("button", { class: "btn btn-small", onclick: () => { parent++; say("Parent's count changed → SwiftUI re-runs ContentView.body"); draw(); } }, "Parent +1"),
      h("div", { class: "lr-mini-child" },
        h("div", { class: "lr-mini-label", text: mode === "binding" ? "CounterView (@Binding count)" : "CounterView (its own @State)" }),
        h("div", { class: "lr-big small", text: String(childValue) }),
        h("button", { class: "btn btn-small btn-primary", onclick: () => {
          if (mode === "binding") { parent++; say("Child wrote through the binding → the parent's @State changed → both update"); }
          else { childOwn++; say("Child changed its own copy → the parent never hears about it"); }
          draw();
        } }, "Child +1")));
    const src = mode === "binding"
      ? `struct ContentView: View {\n    @State private var count = 0     // source of truth\n\n    var body: some View {\n        Text("\\(count)")\n        Button("Parent +1") { count += 1 }\n        CounterView(count: $count)  // pass a binding\n    }\n}\n\nstruct CounterView: View {\n    @Binding var count: Int          // reads and writes the parent's value\n\n    var body: some View {\n        Button("Child +1") { count += 1 }\n    }\n}`
      : `struct ContentView: View {\n    @State private var count = 0\n\n    var body: some View {\n        Text("\\(count)")\n        Button("Parent +1") { count += 1 }\n        CounterView()                // no binding passed\n    }\n}\n\nstruct CounterView: View {\n    @State private var count = 0     // a second, separate source of truth\n\n    var body: some View {\n        Button("Child +1") { count += 1 }\n    }\n}`;
    view.replaceChildren(h("div", {}, phone, log), code(src));
  };
  draw();
  host.append(frame("Try it: @State and @Binding",
    h("div", { class: "lr-demo-ctls" }, seg([["binding", "Child uses @Binding"], ["own", "Child has its own @State"]], mode, (k) => { mode = k; parent = 0; childOwn = 0; log.replaceChildren(); draw(); })),
    view,
    h("p", { class: "lr-small", text: "One source of truth: @State owns the value; @Binding is a two-way reference to someone else's value, created with $." })));
}

// ---------------------------------------------------------------- NavigationPath
function navPath(host) {
  let path = [];
  let lastCode = "@State private var path = NavigationPath()";
  const COURSES = ["Swift", "SwiftUI", "Charts"];
  const phone = h("div", { class: "lr-mini-phone nav" });
  const side = h("div");
  const draw = () => {
    const top = path[path.length - 1];
    let title, rows;
    if (!top) { title = "Courses"; rows = COURSES.map((c) => ["course", c]); }
    else if (top[0] === "course") { title = top[1]; rows = [1, 2, 3].map((n) => ["lesson", `${top[1]} lesson ${n}`]); }
    else { title = top[1]; rows = []; }
    phone.replaceChildren(
      h("div", { class: "lr-nav-bar" }, path.length ? h("button", { class: "lr-nav-back", onclick: () => { path.pop(); lastCode = "path.removeLast()        // or tap Back"; draw(); } }, icon("chevron.left", { size: 14 }), path.length > 1 ? path[path.length - 2][1] : "Courses") : h("span")),
      h("div", { class: "lr-nav-title", text: title }),
      rows.length ? h("div", { class: "lr-nav-list" }, rows.map(([kind, label]) => h("button", { class: "lr-nav-row", onclick: () => {
        path.push([kind, label]);
        lastCode = kind === "course" ? `path.append(Route.course("${label}"))` : `path.append(Route.lesson("${label}"))`;
        draw();
      } }, h("span", { text: label }), icon("chevron.right", { size: 13 })))) : h("p", { class: "lr-small", text: "Lesson screen. Push more, go back, or pop to root." }),
      path.length > 1 ? h("button", { class: "btn btn-small", onclick: () => { path = []; lastCode = "path = NavigationPath()  // pop to root\n// typed array: path.removeAll()"; draw(); } }, "Pop to root") : null);
    side.replaceChildren(
      h("div", { class: "lr-mini-label", text: "The path (bottom → top)" }),
      h("ol", { class: "lr-path" }, path.length ? path.map(([k, l]) => h("li", { text: `Route.${k}("${l}")` })) : [h("li", { class: "empty", text: "empty: showing the root view" })]),
      h("div", { class: "lr-mini-label", text: "Last change" }), code(lastCode),
      code(`NavigationStack(path: $path) {\n    CourseList()\n        .navigationDestination(for: Route.self) { route in\n            switch route {\n            case .course(let name): CourseView(name: name)\n            case .lesson(let name): LessonView(name: name)\n            }\n        }\n}`));
  };
  draw();
  host.append(frame("Try it: NavigationStack with a path", h("div", { class: "lr-demo-split" }, phone, side),
    h("p", { class: "lr-small", text: "The stack shows whatever the path holds. Append to push, removeLast() to go back, empty it to pop to root." })));
}

// ---------------------------------------------------------------- Swift Charts marks
function chartMarks(host) {
  const data = [["Mon", 2], ["Tue", 3.5], ["Wed", 1.5], ["Thu", 4], ["Fri", 3]];
  const avg = data.reduce((m, d) => m + d[1], 0) / data.length;
  const COLORS = ["#0a84ff", "#30d158", "#ff9f0a", "#bf5af2", "#ff375f"];
  let mark = "bar";
  const svgBox = h("div", { class: "lr-chart" });
  const codeBox = h("div");
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const draw = () => {
    const W = 360, H = 200, L = 30, B = 24, T = 10, max = 5;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "lr-chart-svg", role: "img", "aria-label": `${mark} chart of study hours per day` });
    const x = (i) => L + (i + 0.5) * ((W - L - 10) / data.length);
    const y = (v) => T + (1 - v / max) * (H - T - B);
    if (mark !== "sector") {
      for (let v = 0; v <= max; v++) {
        svg.append(el("line", { x1: L, x2: W - 10, y1: y(v), y2: y(v), class: "grid" }));
        const t = el("text", { x: L - 6, y: y(v) + 4, class: "axis", "text-anchor": "end" }); t.textContent = v; svg.append(t);
      }
      data.forEach(([d], i) => { const t = el("text", { x: x(i), y: H - 6, class: "axis", "text-anchor": "middle" }); t.textContent = d; svg.append(t); });
    }
    const bw = 34;
    if (mark === "bar" || mark === "rule") data.forEach(([, v], i) => svg.append(el("rect", { x: x(i) - bw / 2, y: y(v), width: bw, height: y(0) - y(v), rx: 4, fill: mark === "rule" ? "#8e8e93" : "#0a84ff", opacity: mark === "rule" ? 0.45 : 1 })));
    if (mark === "area") svg.append(el("path", { d: `M${x(0)},${y(0)} ` + data.map(([, v], i) => `L${x(i)},${y(v)}`).join(" ") + ` L${x(data.length - 1)},${y(0)} Z`, fill: "#0a84ff", opacity: 0.35 }));
    if (mark === "line" || mark === "area") svg.append(el("path", { d: data.map(([, v], i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" "), fill: "none", stroke: "#0a84ff", "stroke-width": 2.5 }));
    if (mark === "point" || mark === "line") data.forEach(([, v], i) => svg.append(el("circle", { cx: x(i), cy: y(v), r: mark === "point" ? 6 : 4, fill: "#0a84ff" })));
    if (mark === "rule") {
      svg.append(el("line", { x1: L, x2: W - 10, y1: y(avg), y2: y(avg), stroke: "#ff375f", "stroke-width": 2, "stroke-dasharray": "5 4" }));
      const t = el("text", { x: W - 12, y: y(avg) - 6, class: "axis strong", "text-anchor": "end" }); t.textContent = `Average ${avg.toFixed(1)}`; svg.append(t);
    }
    if (mark === "sector") {
      const total = data.reduce((m, d) => m + d[1], 0);
      let a0 = -Math.PI / 2;
      const cx = W / 2 - 60, cy = H / 2, R = 80, r = 48;
      data.forEach(([d, v], i) => {
        const a1 = a0 + (v / total) * Math.PI * 2;
        const p = (a, rad) => `${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`;
        const large = a1 - a0 > Math.PI ? 1 : 0;
        svg.append(el("path", { d: `M${p(a0 + 0.02, R)} A${R},${R} 0 ${large} 1 ${p(a1 - 0.02, R)} L${p(a1 - 0.02, r)} A${r},${r} 0 ${large} 0 ${p(a0 + 0.02, r)} Z`, fill: COLORS[i] }));
        const t = el("text", { x: W - 110, y: 40 + i * 24, class: "axis" }); t.textContent = `${d}  ${Math.round((v / total) * 100)}%`; svg.append(t);
        svg.append(el("rect", { x: W - 128, y: 30 + i * 24, width: 12, height: 12, rx: 3, fill: COLORS[i] }));
        a0 = a1;
      });
    }
    svgBox.replaceChildren(svg);
    const body = {
      bar: `BarMark(\n        x: .value("Day", item.day),\n        y: .value("Hours", item.hours)\n    )`,
      line: `LineMark(\n        x: .value("Day", item.day),\n        y: .value("Hours", item.hours)\n    )\n    PointMark(\n        x: .value("Day", item.day),\n        y: .value("Hours", item.hours)\n    )`,
      point: `PointMark(\n        x: .value("Day", item.day),\n        y: .value("Hours", item.hours)\n    )`,
      area: `AreaMark(\n        x: .value("Day", item.day),\n        y: .value("Hours", item.hours)\n    )\n    .opacity(0.35)\n    LineMark(\n        x: .value("Day", item.day),\n        y: .value("Hours", item.hours)\n    )`,
      rule: `BarMark(\n        x: .value("Day", item.day),\n        y: .value("Hours", item.hours)\n    )\n    .foregroundStyle(.gray.opacity(0.45))`,
      sector: `SectorMark(\n        angle: .value("Hours", item.hours),\n        innerRadius: .ratio(0.6),\n        angularInset: 2\n    )\n    .foregroundStyle(by: .value("Day", item.day))`,
    }[mark];
    const extra = mark === "rule" ? `\n    RuleMark(y: .value("Average", average))\n        .foregroundStyle(.pink)\n        .lineStyle(StrokeStyle(lineWidth: 2, dash: [5, 4]))\n        .annotation(position: .top, alignment: .trailing) {\n            Text("Average \\(average, specifier: "%.1f")")\n        }` : "";
    codeBox.replaceChildren(code(`import Charts\n\nChart {\n    ForEach(study) { item in\n    ${body}\n    }${extra}\n}\n.frame(height: 200)`));
  };
  draw();
  host.append(frame("Try it: one dataset, six marks",
    h("div", { class: "lr-demo-ctls" }, seg([["bar", "BarMark"], ["line", "LineMark"], ["point", "PointMark"], ["area", "AreaMark"], ["rule", "RuleMark"], ["sector", "SectorMark"]], mark, (k) => { mark = k; draw(); })),
    h("div", { class: "lr-demo-split" }, svgBox, codeBox),
    h("p", { class: "lr-small", text: "Data: study hours per day, as an array of Identifiable structs (day: String, hours: Double). The chart picks axes, scales and colours for you; modifiers customise them." })));
}

export const DEMOS = { stacks, "modifier-order": modifierOrder, "state-binding": stateBinding, "nav-path": navPath, "chart-marks": chartMarks };
