// Session 8: Swift Charts. Format reference for all sessions: see learn/README.md.
const S = String.raw;

export default {
  id: "s8", n: 8, minutes: 50,
  title: "Swift Charts",
  covers: "All mark types, customization and interaction",
  summary: "Draw bar, line, point, area, rule, rectangle and sector charts with Swift Charts, customise axes, colours and legends, add selection and scrolling, and prepare the data in plain Swift.",
  goals: [
    "Build a `Chart` from an array of `Identifiable` structs using `.value(_:_:)`",
    "Pick the right mark for the question and combine marks in one chart",
    "Customise colours, axes, scales, legends and annotations",
    "Add selection (`chartXSelection`, `chartAngleSelection`) and scrolling, and know they need iOS 17",
    "Group, sort, average and accumulate data in plain Swift before it reaches the chart",
  ],
  sections: [
    { id: "basics", title: "What Swift Charts is", blocks: [
      { p: "**Swift Charts** is Apple's framework for drawing charts declaratively in SwiftUI. You describe **marks** (bars, lines, points…) for your data; Charts works out the axes, scales, colours, legend and accessibility for you." },
      { p: "Add `import Charts` next to `import SwiftUI`. A `Chart` is an ordinary SwiftUI view: you can put it in a `VStack`, give it a `.frame(height:)`, and drive it from `@State`." },
      { code: S`
import SwiftUI
import Charts

struct SubjectHours: Identifiable {
    let subject: String
    let hours: Double
    var id: String { subject }
}

struct HoursChart: View {
    let data = [
        SubjectHours(subject: "Maths", hours: 8.5),
        SubjectHours(subject: "Physics", hours: 4.5),
        SubjectHours(subject: "English", hours: 2.5),
    ]

    var body: some View {
        Chart(data) { item in
            BarMark(
                x: .value("Subject", item.subject),
                y: .value("Hours", item.hours)
            )
        }
        .frame(height: 220)
    }
}`, caption: "The smallest useful chart: one BarMark per element" },
      { list: [
        "`Chart(data) { item in ... }` loops over the data, like `List` or `ForEach`. The data must be `Identifiable`, or you pass `id:`.",
        "Each **mark** is one visual element: here one bar per subject.",
        "`.value(\"Subject\", item.subject)` is a **PlottableValue**: a label plus a value. The label describes the data (VoiceOver reads it); it is not drawn on the axis.",
        "A `String` on an axis gives **categories**; a number gives a **continuous** scale; a `Date` gives a time scale.",
      ] },
      { h: "Availability" },
      { table: [["API", "Minimum iOS"],
        ["`Chart`, `BarMark`, `LineMark`, `PointMark`, `AreaMark`, `RuleMark`, `RectangleMark`", "iOS 16"],
        ["Axes, scales, legends, `annotation`, `chartOverlay` + `ChartProxy`", "iOS 16"],
        ["`SectorMark` (pie and donut)", "iOS 17"],
        ["`chartXSelection`, `chartYSelection`, `chartAngleSelection`", "iOS 17"],
        ["`chartScrollableAxes`, `chartXVisibleDomain`, `chartScrollPosition`", "iOS 17"]] },
      { trap: "Charts is **iOS 16+**, not iOS 15. Pie charts (`SectorMark`) and the built-in selection modifiers are **iOS 17+**. Before iOS 17 there was no pie mark, and selection was done by hand with `chartOverlay`." },
      { demo: "chart-marks" },
      { p: "The demo draws the same data with each mark. Notice that only the mark type changes; the data and the `.value` calls stay the same. That is the core idea of Swift Charts." },
    ] },

    { id: "data", title: "Data for a chart", blocks: [
      { p: "Charts don't read files or databases. They draw an array you prepare. Model each row as a **struct**, and make it `Identifiable` so `Chart` can tell the rows apart." },
      { code: S`
// 1. Identifiable with a stored id
struct Score: Identifiable {
    let id = UUID()
    let student: String
    let marks: Int
}
Chart(scores) { s in
    BarMark(x: .value("Student", s.student), y: .value("Marks", s.marks))
}

// 2. Not Identifiable: say which property is unique
Chart(scores, id: \.student) { s in
    BarMark(x: .value("Student", s.student), y: .value("Marks", s.marks))
}

// 3. A plain array of strings: the string is its own id
Chart(subjects, id: \.self) { name in
    BarMark(x: .value("Subject", name), y: .value("Count", name.count))
}

// 4. ForEach inside Chart: needed when you mix data marks with other marks
Chart {
    ForEach(days.indices, id: \.self) { i in
        LineMark(x: .value("Day", days[i]), y: .value("Hours", hours[i]))
    }
    RuleMark(y: .value("Target", 3))
}`, caption: "Four ways to feed data to a Chart" },
      { p: "Prepare the data in plain Swift first. This part runs in the Playground (it uses a computed `id` instead of `UUID()`, which needs Foundation):" },
      { run: S`
struct SubjectHours: Identifiable {
    let subject: String
    let hours: Double
    var id: String { subject }
}

let data = [
    SubjectHours(subject: "Maths", hours: 8.5),
    SubjectHours(subject: "Physics", hours: 4.5),
    SubjectHours(subject: "English", hours: 2.5),
]
print(data.count)
print(data.map { $0.id })
print(data[0].subject, data[0].hours)`, out: `3\n["Maths", "Physics", "English"]\nMaths 8.5` },
      { h: "Plottable types" },
      { table: [["Swift type", "Axis kind", "Example"],
        ["`String`", "Categorical: one slot per distinct value", "`.value(\"Subject\", \"Maths\")`"],
        ["`Int`, `Double`, `Float`", "Quantitative: a continuous number line", "`.value(\"Hours\", 2.5)`"],
        ["`Date`", "Temporal: a time line", "`.value(\"Day\", date, unit: .day)`"]] },
      { p: "Only **Plottable** types can go in `.value`. For an enum, plot its `rawValue` string. A custom struct can't be plotted directly: plot one of its properties." },
      { trap: "Categories appear on the axis **in the order they first appear in the data**, not alphabetically. To control bar order, **sort the array** before charting." },
      { fails: S`
struct SubjectHours {
    let subject: String
    let hours: Double
}
let rows = [SubjectHours(subject: "Maths", hours: 2)]
let first: SubjectHours = rows.first`, why: "`first` returns an optional (`SubjectHours?`) because the array might be empty. Unwrap it with `if let`, `guard let` or `??`. The same applies to dictionary lookups when you build chart data." },
      { h: "Quick charts from tuples" },
      { p: "For a throwaway chart you may not want a struct at all: an array of tuples such as `(\"Mon\", 3)` is enough. But a tuple **can't conform to any protocol**, so it can't be `Identifiable` (or `Hashable`). You must tell `Chart` or `ForEach` which element is the id, with a key path to a tuple element: `\\.0` is the first element." },
      { code: S`
import SwiftUI
import Charts

struct StepsChart: View {
    let steps: [(day: String, count: Int)] = [
        ("Mon", 4200), ("Tue", 6100), ("Wed", 3900), ("Thu", 7400),
    ]

    var body: some View {
        // Form 1: the data goes to Chart, with an explicit id
        Chart(steps, id: \.day) { item in
            BarMark(x: .value("Day", item.day), y: .value("Steps", item.count))
        }

        // Form 2: ForEach inside Chart, needed when you add other marks
        Chart {
            ForEach(steps, id: \.0) { item in
                LineMark(x: .value("Day", item.0), y: .value("Steps", item.1))
            }
            RuleMark(y: .value("Goal", 5000))
        }
    }
}`, caption: "\\.day and \\.0 name the same element: labels are just names for positions." },
      { list: [
        "`Chart(steps) { ... }` without `id:` is a compile error: the tuple isn't `Identifiable`.",
        "The id must be **unique**: with two \"Mon\" rows, `id: \\.0` gives two marks the same identity. Total per day first, or switch to a struct with its own id.",
        "Tuples are fine for a demo or an exam answer. For real data, a struct is clearer and can be `Identifiable`, `Codable` and tested.",
      ] },
      { run: S`
let steps: [(day: String, count: Int)] = [("Mon", 4200), ("Tue", 6100), ("Mon", 900)]
print(steps[0].day, steps[0].0, steps[1].count)

var totals: [String: Int] = [:]
for item in steps { totals[item.day, default: 0] += item.count }
let unique = totals.sorted { $0.key < $1.key }.map { (day: $0.key, count: $0.value) }
for item in unique { print(item.day, item.count) }`, out: "Mon Mon 6100\nMon 5100\nTue 6100" },
    ] },

    { id: "bars", title: "BarMark", blocks: [
      { p: "`BarMark` compares values across **categories**. Which axis gets the category decides the direction." },
      { code: S`
// Vertical bars: category on x
BarMark(x: .value("Subject", item.subject), y: .value("Hours", item.hours))

// Horizontal bars: swap them, category on y
BarMark(x: .value("Hours", item.hours), y: .value("Subject", item.subject))`, caption: "Swap x and y to turn the bars sideways" },
      { tip: "Use horizontal bars when the category names are long (subject names, product names). They don't overlap." },
      { h: "Stacked, grouped and normalised bars" },
      { code: S`
struct ExamScore: Identifiable {
    let id = UUID()
    let subject: String
    let exam: String      // "Mid-term" or "Final"
    let marks: Int
}

// Stacked (the default): bars that share an x value stack on top of each other
Chart(scores) { s in
    BarMark(x: .value("Subject", s.subject), y: .value("Marks", s.marks))
        .foregroundStyle(by: .value("Exam", s.exam))
}

// Grouped: side by side instead of stacked
Chart(scores) { s in
    BarMark(x: .value("Subject", s.subject), y: .value("Marks", s.marks))
        .foregroundStyle(by: .value("Exam", s.exam))
        .position(by: .value("Exam", s.exam))
}

// 100% stacked: each bar is scaled to the full height
Chart(scores) { s in
    BarMark(x: .value("Subject", s.subject), y: .value("Marks", s.marks), stacking: .normalized)
        .foregroundStyle(by: .value("Exam", s.exam))
}`, caption: "foregroundStyle(by:) colours by series; position(by:) groups" },
      { h: "Range bars" },
      { code: S`
// A floating bar from low to high (temperature range, min/max marks)
BarMark(
    x: .value("Day", d.day),
    yStart: .value("Lowest", d.low),
    yEnd: .value("Highest", d.high)
)

// A timeline (Gantt) bar: horizontal, from start to end
BarMark(
    xStart: .value("Start", task.startHour),
    xEnd: .value("End", task.endHour),
    y: .value("Task", task.name)
)`, caption: "yStart/yEnd and xStart/xEnd draw ranges" },
      { table: [["You want", "Write"],
        ["Vertical bars", "`BarMark(x: category, y: number)`"],
        ["Horizontal bars", "`BarMark(x: number, y: category)`"],
        ["Stacked by series", "`.foregroundStyle(by: .value(\"Series\", s))`"],
        ["Grouped side by side", "add `.position(by: .value(\"Series\", s))`"],
        ["100% stacked", "`BarMark(..., stacking: .normalized)`"],
        ["Floating range", "`BarMark(x:, yStart:, yEnd:)`"],
        ["Rounded bars", "`.cornerRadius(6)`"]] },
      { trap: "`foregroundStyle(by:)` alone gives **stacked** bars. Students expect grouped bars and are surprised. Grouping needs `.position(by:)`." },
      { h: "Switching stacked and grouped with if" },
      { p: "A chart's content closure is a result builder, like a view's `body`, so it accepts `if` and `if`/`else`. Use it to let the user flip between stacked and grouped bars:" },
      { code: S`
struct ExamChart: View {
    let scores: [ExamScore]
    @State private var grouped = false

    var body: some View {
        VStack {
            Picker("Layout", selection: $grouped) {
                Text("Stacked").tag(false)
                Text("Grouped").tag(true)
            }
            .pickerStyle(.segmented)

            Chart(scores) { s in
                if grouped {
                    BarMark(x: .value("Subject", s.subject), y: .value("Marks", s.marks))
                        .foregroundStyle(by: .value("Exam", s.exam))
                        .position(by: .value("Exam", s.exam))
                } else {
                    BarMark(x: .value("Subject", s.subject), y: .value("Marks", s.marks))
                        .foregroundStyle(by: .value("Exam", s.exam))
                }
            }
            .animation(.easeInOut, value: grouped)
        }
    }
}`, caption: "Both branches must be chart content (marks), not views like Text." },
      { tip: "`if` without `else` also works, for example `if showGoal { RuleMark(y: .value(\"Goal\", 50)) }` to toggle a target line." },
      { p: "The data side: bars usually show **totals per category**, so you add up the rows first, then sort for bar order." },
      { run: S`
let subjects = ["Maths", "Physics", "Maths", "English", "Physics", "Maths"]
let hours = [2.0, 1.0, 1.5, 1.0, 2.0, 2.5]

var totals: [String: Double] = [:]
for i in subjects.indices {
    totals[subjects[i], default: 0.0] += hours[i]
}
let bars = totals.sorted { $0.value > $1.value }
for bar in bars {
    print(bar.key, bar.value)
}`, out: "Maths 6.0\nPhysics 3.0\nEnglish 1.0" },
    ] },

    { id: "lines", title: "LineMark, PointMark and AreaMark", blocks: [
      { h: "LineMark: trends" },
      { p: "`LineMark` joins points in x order. Use it for a **trend over time** (days, weeks, months)." },
      { code: S`
struct WeekScore: Identifiable {
    let id = UUID()
    let student: String
    let week: Int
    let marks: Int
}

// One line per student, coloured, with a legend
Chart(scores) { s in
    LineMark(x: .value("Week", s.week), y: .value("Marks", s.marks))
        .foregroundStyle(by: .value("Student", s.student))
        .interpolationMethod(.catmullRom)
}

// One line per student, all the same colour
Chart(scores) { s in
    LineMark(
        x: .value("Week", s.week),
        y: .value("Marks", s.marks),
        series: .value("Student", s.student)
    )
}`, caption: "Two ways to split data into several lines" },
      { trap: "Without `foregroundStyle(by:)` or `series:`, **all** points join into one zigzag line, even if they belong to different students." },
      { table: [["interpolationMethod", "Shape"],
        ["`.linear` (default)", "Straight segments between points"],
        ["`.catmullRom`", "Smooth curve through every point (can overshoot)"],
        ["`.monotone`", "Smooth curve that never overshoots between points"],
        ["`.stepStart`, `.stepCenter`, `.stepEnd`", "Steps: the value jumps, like a price or level change"],
        ["`.cardinal`", "Smooth curve with adjustable tension"]] },
      { h: "PointMark: scatter plots" },
      { p: "`PointMark` draws a dot per row. With two numbers on the axes it shows **correlation**: do more study hours go with higher marks?" },
      { code: S`
Chart(students) { s in
    PointMark(
        x: .value("Study hours", s.hours),
        y: .value("Marks", s.marks)
    )
    .foregroundStyle(by: .value("Year", s.year))
    .symbol(by: .value("Year", s.year))   // different shape per year
    .symbolSize(80)
}`, caption: "symbol(by:) gives each series its own shape: helpful for colour-blind readers" },
      { h: "AreaMark: volume over time" },
      { code: S`
// Stacked areas: each subject's hours stack to the weekly total
Chart(logs) { log in
    AreaMark(
        x: .value("Week", log.week),
        y: .value("Hours", log.hours)
    )
    .foregroundStyle(by: .value("Subject", log.subject))
}

// A band between two values
AreaMark(
    x: .value("Week", p.week),
    yStart: .value("Lowest", p.low),
    yEnd: .value("Highest", p.high)
)
.opacity(0.3)`, caption: "AreaMark stacks by series, like BarMark" },
      { p: "A **cumulative** line (total so far) needs a running total. Compute it before charting:" },
      { predict: S`
let daily = [3.0, 2.5, 3.0, 2.5]
var running = 0.0
var cumulative: [Double] = []
for h in daily {
    running += h
    cumulative.append(running)
}
print(cumulative)`, out: "[3.0, 5.5, 8.5, 11.0]", options: ["[3.0, 5.5, 8.5, 11.0]", "[3.0, 2.5, 3.0, 2.5]", "[11.0, 8.5, 5.5, 3.0]", "[3, 5.5, 8.5, 11]"] },
    ] },

    { id: "special", title: "RuleMark, RectangleMark and SectorMark", blocks: [
      { h: "RuleMark: thresholds and averages" },
      { p: "`RuleMark` draws a straight line across the plot. Give it only `y:` for a horizontal line (a target or average), or only `x:` for a vertical line (a date or a selection)." },
      { code: S`
Chart {
    ForEach(days) { d in
        BarMark(x: .value("Day", d.day), y: .value("Hours", d.hours))
    }
    RuleMark(y: .value("Average", average))
        .foregroundStyle(.red)
        .lineStyle(StrokeStyle(lineWidth: 2, dash: [5, 3]))
        .annotation(position: .top, alignment: .leading) {
            Text("Average")
                .font(.caption)
        }
}`, caption: "Bars plus an average line: compute average first" },
      { run: S`
let hours = [3.0, 2.5, 3.0, 2.5, 2.5, 6.5, 0.0]
let total = hours.reduce(0.0, +)
let average = total / Double(hours.count)
print(total)
print(average)
print((average * 100).rounded() / 100)`, out: "20.0\n2.857142857142857\n2.86" },
      { trap: "Average over **all** days, including the zero day, unless the question says otherwise. Dropping zero days changes the line. And `Int / Int` truncates: convert to `Double` before dividing." },
      { h: "RectangleMark: heat maps" },
      { code: S`
struct Cell: Identifiable {
    let id = UUID()
    let day: String      // "Mon" ... "Sun"
    let slot: String     // "Morning", "Afternoon", "Evening"
    let minutes: Int
}

Chart(cells) { c in
    RectangleMark(
        x: .value("Day", c.day),
        y: .value("Slot", c.slot)
    )
    .foregroundStyle(by: .value("Minutes", c.minutes))
}`, caption: "Two categories on the axes, a number as the colour" },
      { p: "With **categories** on both axes, each `RectangleMark` fills one cell of a grid. Colouring by a **number** gives a gradient, so darker cells mean more minutes." },
      { h: "SectorMark: pie and donut (iOS 17)" },
      { code: S`
Chart(bySubject) { item in
    SectorMark(
        angle: .value("Hours", item.hours),
        innerRadius: .ratio(0.6),     // leave out for a full pie
        angularInset: 2               // gap between slices, in points
    )
    .cornerRadius(4)
    .foregroundStyle(by: .value("Subject", item.subject))
}
.frame(height: 240)`, caption: "A donut chart. Remove innerRadius for a pie" },
      { list: [
        "`angle:` is the size of the slice. Charts adds up all the values and gives each slice its share of 360 degrees. You don't have to pass percentages.",
        "`innerRadius: .ratio(0.6)` cuts a hole 60% of the radius: a **donut**. `.inset(20)` and `.fixed(50)` are the other options.",
        "`angularInset:` separates the slices; `.cornerRadius` rounds them.",
        "A sector chart has no axes. The legend from `foregroundStyle(by:)` says which colour is which.",
      ] },
      { p: "You still compute percentages when you want to **label** the slices:" },
      { run: S`
let subjects = ["Maths", "Chemistry", "Physics", "English"]
let hours = [8.5, 4.5, 4.5, 2.5]
let total = hours.reduce(0.0, +)
for i in subjects.indices {
    let percent = hours[i] / total * 100
    print("\(subjects[i]): \(percent)%")
}`, out: "Maths: 42.5%\nChemistry: 22.5%\nPhysics: 22.5%\nEnglish: 12.5%" },
      { trap: "A pie with many small slices is hard to read. Keep it to about 5 slices; group the rest into \"Other\", or use a bar chart." },
    ] },

    { id: "choose", title: "Which mark for which question", blocks: [
      { table: [["The question", "Mark", "Example"],
        ["Compare values across categories", "`BarMark`", "Hours per subject"],
        ["Trend over time", "`LineMark`", "Hours per day this week"],
        ["Correlation between two numbers", "`PointMark`", "Study hours vs marks"],
        ["Part of a whole", "`SectorMark`", "Share of time per subject"],
        ["A threshold, target or average", "`RuleMark`", "Daily target of 3 hours"],
        ["Volume or cumulative amount over time", "`AreaMark`", "Hours per subject, stacked per week"],
        ["A value for each cell of a matrix", "`RectangleMark`", "Minutes per day and time slot"],
        ["A range (min to max)", "`BarMark` with `yStart`/`yEnd`", "Lowest and highest marks per test"]] },
      { h: "Combining marks" },
      { p: "Put several marks in the same `Chart` and they share the axes. Use `Chart { ForEach(...) { ... } }` when the marks come from different data, or several marks inside one `Chart(data)` closure when they come from the same row." },
      { code: S`
// Line with a dot on every point: two marks per row
Chart(byDay) { d in
    LineMark(x: .value("Day", d.day), y: .value("Hours", d.hours))
    PointMark(x: .value("Day", d.day), y: .value("Hours", d.hours))
}

// Bars plus one average rule: the rule isn't per row, so use ForEach
Chart {
    ForEach(byDay) { d in
        BarMark(x: .value("Day", d.day), y: .value("Hours", d.hours))
    }
    RuleMark(y: .value("Average", average))
}`, caption: "Marks drawn later sit on top" },
      { trap: "Putting the `RuleMark` inside `Chart(data) { ... }` draws one rule **per row**, all on top of each other. It looks right but creates many identical marks. Put it outside a `ForEach`." },
    ] },

    { id: "customize", title: "Customising a chart", blocks: [
      { h: "Colours" },
      { code: S`
// One fixed colour for every bar: no legend
BarMark(x: .value("Subject", s.subject), y: .value("Hours", s.hours))
    .foregroundStyle(.teal)

// Colour by category: automatic palette and a legend
    .foregroundStyle(by: .value("Subject", s.subject))

// Choose the colour for each category
Chart(data) { s in
    BarMark(x: .value("Subject", s.subject), y: .value("Hours", s.hours))
        .foregroundStyle(by: .value("Subject", s.subject))
}
.chartForegroundStyleScale([
    "Maths": Color.blue,
    "Physics": Color.orange,
    "English": Color.purple,
])`, caption: "foregroundStyle vs foregroundStyle(by:) vs chartForegroundStyleScale" },
      { table: [["Modifier", "Applies to", "Effect"],
        ["`.foregroundStyle(.red)`", "A mark", "Same colour for every mark, no legend"],
        ["`.foregroundStyle(by: .value(...))`", "A mark", "Colour per value, automatic legend"],
        ["`.chartForegroundStyleScale([...])`", "The Chart", "Which colour each value gets"]] },
      { h: "Axes and scale" },
      { code: S`
Chart(byDay) { d in
    BarMark(x: .value("Day", d.date, unit: .day), y: .value("Hours", d.hours))
}
.chartXAxis {
    AxisMarks(values: .stride(by: .day)) { value in
        AxisGridLine()
        AxisTick()
        AxisValueLabel(format: .dateTime.weekday(.abbreviated))   // Mon, Tue...
    }
}
.chartYAxis {
    AxisMarks(position: .leading, values: .automatic(desiredCount: 4)) { value in
        AxisGridLine()
        AxisValueLabel {
            if let hours = value.as(Double.self) {
                Text("\(hours, format: .number) h")
            }
        }
    }
}
.chartYScale(domain: 0...8)
.chartXAxisLabel("Day")
.chartYAxisLabel("Hours")
.frame(height: 240)`, caption: "Custom axes, a fixed y range and axis titles" },
      { list: [
        "`AxisMarks` describes the marks on one axis: `AxisGridLine` (line across the plot), `AxisTick` (small tick) and `AxisValueLabel` (the text).",
        "`values:` picks where they go: `.automatic(desiredCount:)`, `.stride(by: .day)` for dates, or an explicit array.",
        "`.chartXAxis(.hidden)` removes an axis completely.",
        "`.chartYScale(domain: 0...8)` fixes the range, so the chart doesn't jump when the data changes.",
        "`.value(\"Day\", date, unit: .day)` groups dates by day, so a bar is one day wide. Use `.month` for monthly bars.",
      ] },
      { trap: "Without `unit:`, a `Date` is a single instant: bars become very thin and two entries from the same day don't share one bar." },
      { h: "Legend, annotations and accessibility" },
      { code: S`
Chart(bySubject) { s in
    BarMark(x: .value("Subject", s.subject), y: .value("Hours", s.hours))
        .foregroundStyle(by: .value("Subject", s.subject))
        .annotation(position: .top) {
            Text("\(s.hours, format: .number)")
                .font(.caption)
        }
        .accessibilityLabel(s.subject)
        .accessibilityValue("\(s.hours, format: .number) hours")
}
.chartLegend(position: .bottom)   // or .chartLegend(.hidden)`, caption: "Labels on bars, legend position and VoiceOver text" },
      { p: "Charts are accessible by default: VoiceOver reads each mark using the `.value` labels, and offers an **Audio Graph** that plays the data as tones. `accessibilityLabel` and `accessibilityValue` replace the default text with something clearer." },
      { tip: "Hide the legend when the colour only repeats the axis (bars coloured by the same subject that's already on the x axis). Keep it when colour carries a second variable." },
      { p: "Annotations often mark the **maximum**. Find it in plain Swift:" },
      { run: S`
struct DayHours {
    let day: String
    let hours: Double
}
let week = [
    DayHours(day: "Mon", hours: 3),
    DayHours(day: "Tue", hours: 2.5),
    DayHours(day: "Sat", hours: 6.5),
    DayHours(day: "Sun", hours: 0),
]
if let best = week.max(by: { $0.hours < $1.hours }) {
    print("Best:", best.day, best.hours)
}
print(week.map { $0.hours }.max()!)`, out: "Best: Sat 6.5\n6.5" },
    ] },

    { id: "interaction", title: "Selection and scrolling", blocks: [
      { h: "chartXSelection (iOS 17)" },
      { p: "`chartXSelection(value:)` binds to an **optional** `@State` of the x axis's type. When the user touches or drags on the chart, Charts sets it to the x value under the finger; when they let go, it becomes `nil`. You draw the highlight yourself, usually a `RuleMark` at the selected value." },
      { code: S`
struct WeekView: View {
    let byDay: [DayTotal]                   // day: String, hours: Double
    @State private var selectedDay: String?

    var body: some View {
        Chart {
            ForEach(byDay) { d in
                LineMark(x: .value("Day", d.day), y: .value("Hours", d.hours))
                PointMark(x: .value("Day", d.day), y: .value("Hours", d.hours))
            }
            if let selectedDay {
                RuleMark(x: .value("Day", selectedDay))
                    .foregroundStyle(.gray.opacity(0.4))
                    .annotation(position: .top) {
                        Text(selectedDay)
                            .font(.caption)
                    }
            }
        }
        .chartXSelection(value: $selectedDay)
        .frame(height: 220)
    }
}`, caption: "The x axis holds String, so the selection is String?" },
      { trap: "The binding's type must match the axis: `String?` for a categorical String axis, `Date?` for dates, `Double?` or `Int?` for numbers. A non-optional binding doesn't compile." },
      { h: "chartAngleSelection for pie charts (iOS 17)" },
      { p: "`chartAngleSelection(value:)` gives you a **number on the angle scale**, not the slice. With slices of 8.5, 4.5, 4.5 and 2.5 hours, the scale runs from 0 to 20. A selected value of 10 lands in the second slice. You find the slice with a running total:" },
      { run: S`
let subjects = ["Maths", "Chemistry", "Physics", "English"]
let hours = [8.5, 4.5, 4.5, 2.5]

func slice(at value: Double) -> String? {
    var running = 0.0
    for i in subjects.indices {
        running += hours[i]
        if value <= running { return subjects[i] }
    }
    return nil
}
print(slice(at: 3) ?? "none")
print(slice(at: 10) ?? "none")
print(slice(at: 19.9) ?? "none")
print(slice(at: 25) ?? "none")`, out: "Maths\nChemistry\nEnglish\nnone" },
      { code: S`
@State private var selectedAngle: Double?

Chart(bySubject) { s in
    SectorMark(angle: .value("Hours", s.hours), innerRadius: .ratio(0.6))
        .foregroundStyle(by: .value("Subject", s.subject))
        .opacity(selectedSubject == nil || selectedSubject == s.subject ? 1 : 0.4)
}
.chartAngleSelection(value: $selectedAngle)

// selectedSubject is computed from selectedAngle with the running-total search above`, caption: "Dim the slices that aren't selected" },
      { h: "Scrolling (iOS 17)" },
      { code: S`
Chart(last30Days) { d in
    BarMark(x: .value("Day", d.date, unit: .day), y: .value("Hours", d.hours))
}
.chartScrollableAxes(.horizontal)
.chartXVisibleDomain(length: 3600 * 24 * 7)   // show 7 days at a time
.chartScrollPosition(initialX: startDate)`, caption: "A scrolling chart showing one week at a time" },
      { p: "For a **date** axis, `length:` is in **seconds**. For a **categorical** axis it is the number of categories, for example `chartXVisibleDomain(length: 5)`." },
      { h: "Before iOS 17: chartOverlay and ChartProxy" },
      { code: S`
Chart(byDay) { d in
    BarMark(x: .value("Day", d.day), y: .value("Hours", d.hours))
}
.chartOverlay { proxy in
    GeometryReader { geo in
        Rectangle()
            .fill(.clear)
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { drag in
                        let origin = geo[proxy.plotAreaFrame].origin
                        let x = drag.location.x - origin.x
                        selectedDay = proxy.value(atX: x, as: String.self)
                    }
                    .onEnded { _ in selectedDay = nil }
            )
    }
}`, caption: "iOS 16: convert the touch position into a data value yourself" },
      { list: [
        "`chartOverlay` places a view over the chart and hands you a `ChartProxy`.",
        "`proxy.value(atX:as:)` turns a screen position into a data value; `proxy.position(forX:)` does the reverse.",
        "`plotAreaFrame` is the plot rectangle. On iOS 17 it is deprecated in favour of the optional `plotFrame`.",
        "On iOS 17, prefer `chartXSelection`: much less code.",
      ] },
    ] },

    { id: "prep", title: "Preparing chart data in plain Swift", blocks: [
      { p: "Exams ask about the data side as often as the chart syntax: group raw rows, total them, sort them, and derive averages, percentages and running totals. All of this is plain Swift." },
      { h: "Grouping with Dictionary(grouping:by:)" },
      { run: S`
struct StudySession {
    let day: String
    let subject: String
    let hours: Double
}
let sessions = [
    StudySession(day: "Mon", subject: "Maths", hours: 2),
    StudySession(day: "Mon", subject: "Physics", hours: 1),
    StudySession(day: "Tue", subject: "Maths", hours: 1),
    StudySession(day: "Wed", subject: "Physics", hours: 2),
    StudySession(day: "Thu", subject: "Maths", hours: 2.5),
]

let grouped = Dictionary(grouping: sessions, by: { $0.subject })
print(grouped.keys.sorted())
print(grouped["Maths"]!.count)

let totals = grouped.mapValues { rows in rows.reduce(0.0) { $0 + $1.hours } }
for subject in totals.keys.sorted() {
    print(subject, totals[subject]!)
}`, out: `["Maths", "Physics"]\n3\nMaths 5.5\nPhysics 3.0` },
      { table: [["Step", "Code", "Result type"],
        ["Group rows by a key", "`Dictionary(grouping: rows, by: { $0.subject })`", "`[String: [StudySession]]`"],
        ["Total each group", "`.mapValues { $0.reduce(0.0) { $0 + $1.hours } }`", "`[String: Double]`"],
        ["Same total in one loop", "`totals[s.subject, default: 0.0] += s.hours`", "`[String: Double]`"],
        ["Order for the chart", "`.sorted { $0.value > $1.value }`", "`[(key: String, value: Double)]`"]] },
      { trap: "A dictionary has **no order**. Never chart `dict.keys` directly: the bars could come out in any order. Sort first." },
      { h: "Sorting with a tie-breaker" },
      { predict: S`
let totals = ["Physics": 4.5, "Maths": 8.5, "Chemistry": 4.5, "English": 2.5]
let rows = totals.sorted {
    $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key
}
print(rows.map { $0.key })`, out: `["Maths", "Chemistry", "Physics", "English"]`, options: [`["Maths", "Chemistry", "Physics", "English"]`, `["Maths", "Physics", "Chemistry", "English"]`, `["Chemistry", "English", "Maths", "Physics"]`, `["English", "Chemistry", "Physics", "Maths"]`] },
      { p: "Without the tie-breaker, Physics and Chemistry (both 4.5) could swap places between runs, because the dictionary's order isn't fixed. The tie-breaker makes the bar order stable." },
      { h: "Filling in missing categories" },
      { p: "A line over the week needs all 7 days, including days with no study. Map over the list of days, not over the data:" },
      { run: S`
let days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
let logged = ["Mon": 3.0, "Wed": 2.0, "Sat": 4.5]
let line = days.map { logged[$0] ?? 0.0 }
print(line)
print(line.count)`, out: "[3.0, 0.0, 2.0, 0.0, 0.0, 4.5, 0.0]\n7" },
      { fails: S`
var totals: [String: Double] = [:]
totals["Maths"] += 2.5`, why: "`totals[\"Maths\"]` is `Double?`, and `+=` doesn't work on an optional. Write `totals[\"Maths\", default: 0] += 2.5`." },
      { predict: S`
let hours = [2, 3, 4]
let average = hours.reduce(0, +) / hours.count
let exact = Double(hours.reduce(0, +)) / Double(hours.count)
print(average, exact)`, out: "3 3.0", options: ["3 3.0", "3.0 3.0", "3 3", "Compile error"] },
      { predict: S`
let hours = [1, 2]
print(hours.reduce(0, +) / hours.count)
print(Double(hours.reduce(0, +)) / Double(hours.count))`, out: "1\n1.5", options: ["1\n1.5", "1.5\n1.5", "2\n1.5", "1\n1"] },
      { trap: "An `Int` average truncates: the average of 1 and 2 hours is `1`, not `1.5`. A `RuleMark` at that value is in the wrong place. Convert to `Double` before dividing." },
    ] },

    { id: "bughunt-charts", title: "Bug hunt: charts that compile but mislead", blocks: [
      { p: "This chart builds without errors, yet five things are wrong with what it shows or how it behaves. Find each one." },
      { bughunt: S`
import SwiftUI
import Charts

struct Sale: Identifiable {
    let id: Int
    let month: String
    let region: String
    let amount: Double
}

struct SalesChart: View {
    let sales: [Sale]                                          // unsorted months
    @State private var picked: String?

    var average: Double {
        Double(Int(sales.map { $0.amount }.reduce(0, +)) / sales.count)   // [A]
    }

    var body: some View {
        Chart {
            ForEach(sales) { s in
                LineMark(x: .value("Month", s.month), y: .value("Amount", s.amount))   // [B]
                RuleMark(y: .value("Average", average))                                 // [C]
            }
        }
        .foregroundStyle(.blue)                                                         // [D]
        .chartXSelection(value: $picked)
        .chartYAxisLabel("Amount")
        .overlay {
            if let picked { Text(picked) }                                              // [E]
        }
    }
}`, bugs: [
        ["A", "The total is converted to `Int` before dividing, so the average is truncated and the rule sits too low. (It also divides by zero when `sales` is empty.)", "`sales.isEmpty ? 0 : sales.map { $0.amount }.reduce(0, +) / Double(sales.count)`."],
        ["B", "Several regions share months but there is no `foregroundStyle(by:)` or `series:`, so one zigzag line joins every point. Months also appear in data order, not calendar order.", "Add `.foregroundStyle(by: .value(\"Region\", s.region))` and sort the data by month first."],
        ["C", "The `RuleMark` is inside the `ForEach`, so one identical rule is drawn per row.", "Move it out of the `ForEach`, after it, inside `Chart { }`."],
        ["D", "A fixed `.foregroundStyle(.blue)` on the whole chart colours every series the same and gives no legend.", "Remove it and colour by region with `foregroundStyle(by:)`."],
        ["E", "The overlay covers the whole chart and doesn't say which value was picked or where; it also shows nothing useful about the amount.", "Show a `RuleMark(x:)` at the picked month with an `.annotation` that lists the amounts for that month."],
      ], caption: "Five defects that are only visible on screen." },
    ] },
  ],

  projects: [
    { id: "study-dashboard", title: "Study tracker dashboard", level: "Lab",
      goal: "Build a SwiftUI dashboard that charts a week of study sessions: hours per subject (bars), hours per day (line with selection and an average line) and the time split (donut with selection).",
      concepts: ["Identifiable structs", "Data aggregation", "BarMark", "LineMark + PointMark", "RuleMark with annotation", "SectorMark donut", "chartXSelection", "chartAngleSelection", "chartForegroundStyleScale"],
      steps: [
        "Create an iOS App project in Xcode (iOS 17 deployment target). Charts needs no package: it ships with iOS.",
        "Add `StudyData.swift`: the `StudySession` model, sample data and the aggregation functions. Check the totals by hand: Maths 8.5, Chemistry 4.5, Physics 4.5, English 2.5; 20 hours in all.",
        "Add `ContentView.swift` with three charts in a `ScrollView`.",
        "Bar chart: horizontal bars of hours per subject, sorted highest first, with the value as an annotation.",
        "Line chart: hours per day (all 7 days, Sunday is 0), with points, a dashed average `RuleMark` at 2.86 h, and `chartXSelection` showing the selected day's hours.",
        "Donut: `SectorMark` with `innerRadius: .ratio(0.6)`, and `chartAngleSelection` that dims the other slices and shows the selected subject below.",
        "Use `chartForegroundStyleScale` so each subject has the same colour in the bar chart and the donut.",
      ],
      files: [
        { name: "StudyTrackerApp.swift", code: S`
import SwiftUI

@main
struct StudyTrackerApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}` },
        { name: "StudyData.swift", code: S`
import Foundation

struct StudySession: Identifiable {
    let id = UUID()
    let day: String
    let subject: String
    let hours: Double
}

struct SubjectTotal: Identifiable {
    let subject: String
    let hours: Double
    var id: String { subject }
}

struct DayTotal: Identifiable {
    let day: String
    let hours: Double
    var id: String { day }
}

enum StudyData {
    static let days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

    static let sessions: [StudySession] = [
        StudySession(day: "Mon", subject: "Maths", hours: 2),
        StudySession(day: "Mon", subject: "Physics", hours: 1),
        StudySession(day: "Tue", subject: "Chemistry", hours: 1.5),
        StudySession(day: "Tue", subject: "Maths", hours: 1),
        StudySession(day: "Wed", subject: "English", hours: 1),
        StudySession(day: "Wed", subject: "Physics", hours: 2),
        StudySession(day: "Thu", subject: "Maths", hours: 2.5),
        StudySession(day: "Fri", subject: "Physics", hours: 1.5),
        StudySession(day: "Fri", subject: "Chemistry", hours: 1),
        StudySession(day: "Sat", subject: "Maths", hours: 3),
        StudySession(day: "Sat", subject: "English", hours: 1.5),
        StudySession(day: "Sat", subject: "Chemistry", hours: 2),
    ]

    /// Total hours per subject, highest first; ties in name order.
    static func totalsBySubject(_ sessions: [StudySession]) -> [SubjectTotal] {
        var totals: [String: Double] = [:]
        for s in sessions {
            totals[s.subject, default: 0] += s.hours
        }
        return totals
            .map { SubjectTotal(subject: $0.key, hours: $0.value) }
            .sorted { $0.hours != $1.hours ? $0.hours > $1.hours : $0.subject < $1.subject }
    }

    /// Total hours for every day of the week, in order; days without sessions are 0.
    static func totalsByDay(_ sessions: [StudySession]) -> [DayTotal] {
        days.map { day in
            let hours = sessions
                .filter { $0.day == day }
                .reduce(0) { $0 + $1.hours }
            return DayTotal(day: day, hours: hours)
        }
    }

    static func average(_ totals: [DayTotal]) -> Double {
        guard !totals.isEmpty else { return 0 }
        return totals.reduce(0) { $0 + $1.hours } / Double(totals.count)
    }

    /// The subject whose slice contains this value on the angle scale.
    static func subject(atAngleValue value: Double, in totals: [SubjectTotal]) -> String? {
        var running = 0.0
        for item in totals {
            running += item.hours
            if value <= running { return item.subject }
        }
        return nil
    }
}` },
        { name: "ContentView.swift", code: S`
import SwiftUI
import Charts

struct ContentView: View {
    private let bySubject = StudyData.totalsBySubject(StudyData.sessions)
    private let byDay = StudyData.totalsByDay(StudyData.sessions)

    @State private var selectedDay: String?
    @State private var selectedAngle: Double?

    private let subjectColors: KeyValuePairs<String, Color> = [
        "Maths": .blue,
        "Chemistry": .green,
        "Physics": .orange,
        "English": .purple,
    ]

    private var dailyAverage: Double { StudyData.average(byDay) }

    private var selectedSubject: String? {
        guard let selectedAngle else { return nil }
        return StudyData.subject(atAngleValue: selectedAngle, in: bySubject)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 28) {
                    subjectBars
                    weekLine
                    timeSplit
                }
                .padding()
            }
            .navigationTitle("Study tracker")
        }
    }

    // Hours per subject: horizontal bars, already sorted highest first.
    private var subjectBars: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Hours per subject").font(.headline)
            Chart(bySubject) { item in
                BarMark(
                    x: .value("Hours", item.hours),
                    y: .value("Subject", item.subject)
                )
                .foregroundStyle(by: .value("Subject", item.subject))
                .cornerRadius(4)
                .annotation(position: .trailing) {
                    Text("\(item.hours, format: .number) h")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .accessibilityLabel(item.subject)
                .accessibilityValue("\(item.hours, format: .number) hours")
            }
            .chartForegroundStyleScale(subjectColors)
            .chartLegend(.hidden)
            .frame(height: 200)
        }
    }

    // Hours per day: line + points, an average rule and a selection rule.
    private var weekLine: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Hours per day").font(.headline)
            Chart {
                ForEach(byDay) { item in
                    LineMark(
                        x: .value("Day", item.day),
                        y: .value("Hours", item.hours)
                    )
                    .interpolationMethod(.monotone)
                    PointMark(
                        x: .value("Day", item.day),
                        y: .value("Hours", item.hours)
                    )
                }

                RuleMark(y: .value("Average", dailyAverage))
                    .foregroundStyle(.red)
                    .lineStyle(StrokeStyle(lineWidth: 1, dash: [5, 3]))
                    .annotation(position: .top, alignment: .leading) {
                        Text("Average \(dailyAverage, format: .number.precision(.fractionLength(2))) h")
                            .font(.caption)
                            .foregroundStyle(.red)
                    }

                if let selectedDay,
                   let hours = byDay.first(where: { $0.day == selectedDay })?.hours {
                    RuleMark(x: .value("Day", selectedDay))
                        .foregroundStyle(.gray.opacity(0.4))
                        .annotation(position: .top) {
                            Text("\(selectedDay): \(hours, format: .number) h")
                                .font(.caption.bold())
                                .padding(4)
                                .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 4))
                        }
                }
            }
            .chartXSelection(value: $selectedDay)
            .chartYScale(domain: 0...8)
            .chartYAxisLabel("Hours")
            .frame(height: 240)
        }
    }

    // Share of time per subject: a donut with angle selection.
    private var timeSplit: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Time split").font(.headline)
            Chart(bySubject) { item in
                SectorMark(
                    angle: .value("Hours", item.hours),
                    innerRadius: .ratio(0.6),
                    angularInset: 2
                )
                .cornerRadius(4)
                .foregroundStyle(by: .value("Subject", item.subject))
                .opacity(selectedSubject == nil || selectedSubject == item.subject ? 1 : 0.4)
            }
            .chartForegroundStyleScale(subjectColors)
            .chartAngleSelection(value: $selectedAngle)
            .chartLegend(position: .bottom)
            .frame(height: 260)

            Text(selectionText)
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
    }

    private var selectionText: String {
        guard let subject = selectedSubject,
              let item = bySubject.first(where: { $0.subject == subject }) else {
            return "Touch a slice to see its share."
        }
        let total = bySubject.reduce(0) { $0 + $1.hours }
        let percent = Int((item.hours / total * 100).rounded())
        return "\(subject): \(item.hours.formatted()) h (\(percent)%)"
    }
}

#Preview {
    ContentView()
}` },
      ],
      tests: [
        "The bars read Maths, Chemistry, Physics, English from the top: sorted, with the 4.5 h tie in name order.",
        "The line has 7 points and Sunday is at 0. The average line is labelled 2.86 h.",
        "Drag across the line chart: a grey rule follows your finger and shows that day's hours; it disappears when you let go.",
        "Touch the Maths slice: the other slices dim and the text reads `Maths: 8.5 h (43%)`.",
        "Maths is blue in both the bar chart and the donut.",
        "Remove `.chartYScale(domain: 0...8)` and explain what changes. Then turn on VoiceOver and check each bar is read as a subject and its hours.",
        "Remove the tie-breaker from `totalsBySubject` and explain why Chemistry and Physics may now swap.",
      ] },

    { id: "chart-data", title: "Chart data preparation", level: "Practice", playground: true,
      goal: "Turn raw study sessions into the exact arrays each chart needs: sorted bar rows, a full week for the line, the average for a RuleMark, the best day for an annotation, percentages for a donut, a running total and the angle ranges for selection.",
      concepts: ["Structs", "Dictionaries with default:", "Sorting with a tie-breaker", "map/filter/reduce", "Running totals", "Optionals"],
      steps: [
        "Model a session as a struct with `day`, `subject` and `hours`.",
        "Total hours per subject with `dict[key, default: 0.0] += value`, then sort highest first, ties by name.",
        "Build the week by mapping over all 7 day names, so a day with no sessions becomes 0.",
        "Compute the total and the average (over all 7 days) for the RuleMark.",
        "Find the best day with `max(by:)` for an annotation.",
        "Compute each subject's percentage of the total for the donut labels.",
        "Compute the running total for a cumulative line, and the angle range of each slice.",
        "Extend it: add a Sunday session and predict which numbers change before you run it.",
      ],
      files: [{ name: "ChartData.swift", code: S`
struct StudySession {
    let day: String
    let subject: String
    let hours: Double
}

struct Row {
    let label: String
    let value: Double
}

let days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
let sessions = [
    StudySession(day: "Mon", subject: "Maths", hours: 2),
    StudySession(day: "Mon", subject: "Physics", hours: 1),
    StudySession(day: "Tue", subject: "Chemistry", hours: 1.5),
    StudySession(day: "Tue", subject: "Maths", hours: 1),
    StudySession(day: "Wed", subject: "English", hours: 1),
    StudySession(day: "Wed", subject: "Physics", hours: 2),
    StudySession(day: "Thu", subject: "Maths", hours: 2.5),
    StudySession(day: "Fri", subject: "Physics", hours: 1.5),
    StudySession(day: "Fri", subject: "Chemistry", hours: 1),
    StudySession(day: "Sat", subject: "Maths", hours: 3),
    StudySession(day: "Sat", subject: "English", hours: 1.5),
    StudySession(day: "Sat", subject: "Chemistry", hours: 2),
]

// 1. Bars: hours per subject, highest first, ties by name
var bySubject: [String: Double] = [:]
for s in sessions {
    bySubject[s.subject, default: 0.0] += s.hours
}
let subjectRows = bySubject
    .map { Row(label: $0.key, value: $0.value) }
    .sorted { $0.value != $1.value ? $0.value > $1.value : $0.label < $1.label }
print("Bars:")
for r in subjectRows {
    print("  \(r.label): \(r.value) h")
}

// 2. Line: every day of the week, in order
let dayRows = days.map { day in
    Row(label: day, value: sessions.filter { $0.day == day }.reduce(0.0) { $0 + $1.hours })
}
print("Line:", dayRows.map { $0.value })

// 3. RuleMark: the daily average over all 7 days
let total = dayRows.reduce(0.0) { $0 + $1.value }
let average = total / Double(dayRows.count)
print("Total:", total)
print("Average:", (average * 100).rounded() / 100)
print("Above average:", dayRows.filter { $0.value > average }.map { $0.label })

// 4. Annotation: the best day
if let best = dayRows.max(by: { $0.value < $1.value }) {
    print("Best day:", best.label, best.value)
}

// 5. Donut labels: percentage of the total
print("Donut:")
for r in subjectRows {
    print("  \(r.label): \(r.value / total * 100)%")
}

// 6. Cumulative line: running total
var running = 0.0
var cumulative: [Double] = []
for r in dayRows {
    running += r.value
    cumulative.append(running)
}
print("Cumulative:", cumulative)

// 7. Angle ranges for chartAngleSelection
print("Angles:")
var start = 0.0
for r in subjectRows {
    print("  \(r.label): \(start) to \(start + r.value)")
    start += r.value
}`, out: `Bars:
  Maths: 8.5 h
  Chemistry: 4.5 h
  Physics: 4.5 h
  English: 2.5 h
Line: [3.0, 2.5, 3.0, 2.5, 2.5, 6.5, 0.0]
Total: 20.0
Average: 2.86
Above average: ["Mon", "Wed", "Sat"]
Best day: Sat 6.5
Donut:
  Maths: 42.5%
  Chemistry: 22.5%
  Physics: 22.5%
  English: 12.5%
Cumulative: [3.0, 5.5, 8.5, 11.0, 13.5, 20.0, 20.0]
Angles:
  Maths: 0.0 to 8.5
  Chemistry: 8.5 to 13.0
  Physics: 13.0 to 17.5
  English: 17.5 to 20.0` }],
      tests: [
        "The bar rows are sorted highest first, and Chemistry comes before Physics (same hours, name order).",
        "The line has 7 values and Sunday is `0.0`.",
        "The percentages add up to 100.",
        "The last cumulative value equals the total.",
        "Add `StudySession(day: \"Sun\", subject: \"English\", hours: 2)` and check: the average becomes 3.14, English rises to 4.5 h, and Sunday is no longer 0.",
      ] },

    { id: "fix-broken-chart", title: "Fix the broken chart file", level: "Practice",
      goal: "A practice-time chart file that doesn't compile. Five lines marked [A] to [E] each hold one error. Read the compiler message, fix the line, and explain the rule behind it.",
      concepts: ["import Charts", "Identifiable data for Chart", "PlottableValue with .value", "Optional selection bindings", "InterpolationMethod cases"],
      steps: [
        "Paste the file into a new iOS 17 project and build. Read the first error before touching anything.",
        "Fix one marker at a time and rebuild: one error can hide others further down.",
        "For each fix, write one sentence with the rule (for example: Chart data needs an identity).",
        "When it builds, tap a day to check that the selection rule appears, then compare with the solution.",
      ],
      files: [{ name: "PracticeChart.swift", code: S`
import SwiftUI                                         // [A]

struct PracticeDay {                                   // [B]
    let day: String
    let minutes: Int
}

struct PracticeChart: View {
    let rows = [
        PracticeDay(day: "Mon", minutes: 20),
        PracticeDay(day: "Tue", minutes: 35),
        PracticeDay(day: "Wed", minutes: 15),
        PracticeDay(day: "Thu", minutes: 40),
    ]
    @State private var selectedDay: String = ""        // [D]

    var body: some View {
        Chart(rows) { row in
            LineMark(x: .value("Day", row.day), y: row.minutes)    // [C]
                .interpolationMethod(.smooth)                      // [E]
            PointMark(x: .value("Day", row.day), y: .value("Minutes", row.minutes))
        }
        .chartXSelection(value: $selectedDay)
        .frame(height: 220)
        .padding()
    }
}` }],
      solution: [{ name: "PracticeChart.swift", code: S`
import SwiftUI
import Charts                                          // [A] Chart and the marks live here

struct PracticeDay: Identifiable {                     // [B] Chart(rows) needs Identifiable
    let day: String
    let minutes: Int
    var id: String { day }
}

struct PracticeChart: View {
    let rows = [
        PracticeDay(day: "Mon", minutes: 20),
        PracticeDay(day: "Tue", minutes: 35),
        PracticeDay(day: "Wed", minutes: 15),
        PracticeDay(day: "Thu", minutes: 40),
    ]
    @State private var selectedDay: String?            // [D] selection binding must be optional

    var body: some View {
        Chart {
            ForEach(rows) { row in
                LineMark(x: .value("Day", row.day), y: .value("Minutes", row.minutes))   // [C]
                    .interpolationMethod(.monotone)                                      // [E]
                PointMark(x: .value("Day", row.day), y: .value("Minutes", row.minutes))
            }
            if let selectedDay {
                RuleMark(x: .value("Day", selectedDay))
                    .foregroundStyle(.gray.opacity(0.4))
            }
        }
        .chartXSelection(value: $selectedDay)
        .frame(height: 220)
        .padding()
    }
}

#Preview {
    PracticeChart()
}` }],
      bugs: [
        ["A", "`Chart`, `LineMark` and `PointMark` are not in scope: the file never imports the framework.", "Add `import Charts`."],
        ["B", "`Chart(rows)` needs `Identifiable` elements (or an `id:` key path); `PracticeDay` is neither.", "Conform to `Identifiable` with `var id: String { day }`, or write `Chart(rows, id: \\.day)`."],
        ["C", "`y:` expects a `PlottableValue`, not a bare `Int`.", "`y: .value(\"Minutes\", row.minutes)`."],
        ["D", "`chartXSelection(value:)` takes a binding to an **optional** (nothing selected is `nil`); `Binding<String>` doesn't match.", "`@State private var selectedDay: String?`."],
        ["E", "`InterpolationMethod` has no `.smooth` case.", "Use `.monotone` (or `.catmullRom`, which can overshoot)."],
      ],
      tests: [
        "The solution builds with no errors or warnings on an iOS 17 target.",
        "Undo each fix one at a time and match the compiler message to its marker.",
        "Drag across the chart: a grey rule follows the selected day and disappears when you let go.",
        "Change `.monotone` to `.catmullRom` and describe the difference in the curve.",
      ],
      why: [
        ["Why did the solution move the marks into `ForEach` inside `Chart { }`?", "So the selection `RuleMark` can sit outside the per-row content. In `Chart(rows) { }` every mark is drawn once per row."],
        ["Why is the selection optional?", "Before the user touches the chart, and after they lift their finger, nothing is selected. `nil` represents that state."],
      ] },
  ],

  traps: [
    ["Minimum iOS for `Chart` and `BarMark`", "iOS 16"],
    ["Minimum iOS for `SectorMark` and `chartXSelection`", "iOS 17"],
    ["`.value(\"Hours\", h)`: is the label drawn on the axis?", "No. It describes the data for accessibility; use `chartYAxisLabel` for an axis title"],
    ["`Chart(data)` where the struct isn't `Identifiable`", "Compile error: make it `Identifiable` or pass `id:`"],
    ["Category order on the axis", "Order of first appearance in the data, not alphabetical: sort the array"],
    ["`BarMark(x: number, y: category)`", "Horizontal bars"],
    ["Bars with `foregroundStyle(by:)` only", "Stacked, not grouped"],
    ["Grouped bars", "Add `.position(by: .value(...))`"],
    ["LineMark for several students without `foregroundStyle(by:)` or `series:`", "One zigzag line through every point"],
    ["`.interpolationMethod(.catmullRom)` vs `.monotone`", "Both smooth; catmullRom can overshoot, monotone can't"],
    ["`RuleMark(y:)` vs `RuleMark(x:)`", "Horizontal line vs vertical line"],
    ["`RuleMark` inside `Chart(data) { }`", "One rule per row; put it outside the `ForEach`"],
    ["`SectorMark(angle:)` values", "Raw values; Charts works out each share of the total"],
    ["Donut vs pie", "Donut sets `innerRadius: .ratio(0.6)` (or similar); pie leaves it out"],
    ["`.foregroundStyle(.red)` vs `.foregroundStyle(by:)`", "Fixed colour, no legend vs colour per value with a legend"],
    ["Date x value without `unit:`", "Each date is an instant: thin bars, same-day rows not combined"],
    ["`chartXSelection(value: $day)` where `day` is `String`", "Compile error: the binding must be optional (`String?`)"],
    ["`chartAngleSelection` result", "A number on the angle scale, not the slice: find the slice with a running total"],
    ["`chartXVisibleDomain(length:)` on a date axis", "Seconds: 7 days is `3600 * 24 * 7`"],
    ["`[1, 2].reduce(0, +) / 2` as an average", "`1`: integer division; convert to `Double`"],
    ["`Chart(tuples) { ... }` with an array of tuples", "Compile error: tuples can't be Identifiable; pass `id: \\.0`"],
    ["`id: \\.0` when the first elements repeat", "Two marks share an id: total the data first or use a struct"],
    ["`if grouped { ... } else { ... }` inside `Chart`", "Allowed: the chart builder supports if/else"],
    ["`.interpolationMethod(.smooth)`", "Compile error: no such case; use `.monotone` or `.catmullRom`"],
  ],

  quiz: [
    { q: "Which import do you need for `BarMark`?", options: ["import SwiftUI", "import Charts", "import SwiftCharts", "import UIKit"], answer: 1 },
    { q: "What is the minimum iOS version for `Chart`?", options: ["iOS 14", "iOS 15", "iOS 16", "iOS 17"], answer: 2 },
    { q: "Which mark needs iOS 17?", options: ["BarMark", "RuleMark", "RectangleMark", "SectorMark"], answer: 3, why: "Pie and donut charts arrived in iOS 17. The other marks are iOS 16." },
    { q: "How do you turn vertical bars into horizontal bars?", options: ["Add `.horizontal()`", "Swap the x and y values", "Use `HBarMark`", "Rotate the Chart with `.rotationEffect`"], answer: 1, why: "The category goes on the y axis and the number on the x axis." },
    { q: "Bars use `.foregroundStyle(by: .value(\"Exam\", s.exam))` and share x values. How are they drawn?", options: ["Side by side", "Stacked", "Overlapping, the last one on top", "Compile error"], answer: 1, why: "Stacking is the default. Add `.position(by:)` to group them." },
    { q: "Which modifier makes bars grouped side by side?", options: ["`.position(by:)`", "`.stacking(.grouped)`", "`.symbol(by:)`", "`.chartLegend(.grouped)`"], answer: 0 },
    { q: "Which mark best shows whether study hours relate to marks?", options: ["SectorMark", "AreaMark", "PointMark", "RuleMark"], answer: 2, why: "Two numbers per row and a question about correlation: a scatter plot." },
    { q: "Which mark draws a horizontal target line at 3 hours?", options: ["`RuleMark(x: .value(\"Target\", 3))`", "`LineMark(y: .value(\"Target\", 3))`", "`RuleMark(y: .value(\"Target\", 3))`", "`BarMark(y: .value(\"Target\", 3))`"], answer: 2, why: "A `RuleMark` with only `y:` spans the width at that y value." },
    { q: "What does `innerRadius: .ratio(0.6)` do on a `SectorMark`?", options: ["Makes the chart 60% smaller", "Cuts a hole: a donut", "Shows only 60% of the data", "Rounds the slice corners"], answer: 1 },
    { q: "Several students' scores are drawn with `LineMark` and no `foregroundStyle(by:)` or `series:`. What appears?", options: ["One line per student", "Nothing", "A single line through all points", "A compile error"], answer: 2 },
    { q: "Which interpolation method makes a smooth line that never overshoots the data?", options: [".linear", ".catmullRom", ".monotone", ".stepStart"], answer: 2 },
    { q: "Which mark suits a day-by-time-slot heat map?", options: ["RectangleMark", "AreaMark", "SectorMark", "PointMark"], answer: 0 },
    { q: "What type should `selectedDay` be for `.chartXSelection(value: $selectedDay)` on a String x axis?", options: ["String", "String?", "Int?", "Binding<String>"], answer: 1, why: "It's `nil` when nothing is selected, so the state must be optional, and its type must match the axis." },
    { q: "What does `chartAngleSelection` give you?", options: ["The index of the slice", "The selected struct", "A value on the angle scale", "An angle in degrees"], answer: 2, why: "You map the value to a slice with a running total of the slice values." },
    { q: "Which modifier sets a custom colour for each category?", options: ["`.foregroundStyle(.blue)`", "`.chartForegroundStyleScale([...])`", "`.tint(...)`", "`.chartColors([...])`"], answer: 1 },
    { q: "On a date axis, what unit is `chartXVisibleDomain(length:)` in?", options: ["Days", "Data points", "Seconds", "Points on screen"], answer: 2 },
    { q: "Before iOS 17, how did you find the data value under a touch?", options: ["`chartXSelection`", "`chartOverlay` with `ChartProxy.value(atX:as:)`", "`onTapGesture` on each mark", "It wasn't possible"], answer: 1 },
    { q: "What does this print?", code: "let totals = [\"B\": 2.0, \"A\": 2.0, \"C\": 5.0]\nlet rows = totals.sorted { $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key }\nprint(rows.map { $0.key })", options: ["[\"C\", \"A\", \"B\"]", "[\"C\", \"B\", \"A\"]", "[\"A\", \"B\", \"C\"]", "Any order"], answer: 0, why: "Highest value first; the tie between A and B is broken by name." },
    { q: "What does this print?", code: "let h = [1, 2]\nprint(h.reduce(0, +) / h.count)", options: ["1.5", "2", "1", "Compile error"], answer: 2, why: "`Int / Int` truncates. Convert to `Double` for the average line." },
    { q: "Why does a weekly line chart map over all day names instead of over the grouped dictionary?", options: ["Dictionaries can't be charted", "So days with no data appear as 0 and the order is fixed", "Because map is faster", "LineMark requires 7 points"], answer: 1 },
    { q: "What does `.value(\"Day\", date, unit: .day)` do?", options: ["Formats the label as a day name", "Groups each date into a whole-day bin", "Converts the date to an Int", "Hides the time from VoiceOver"], answer: 1 },
    { q: "Why does `Chart(data) { ... }` fail when `data` is `[(String, Int)]`?", options: ["Charts can't plot Int", "Tuples can't conform to Identifiable", "Tuples must be labelled", "Chart needs a ForEach"], answer: 1, why: "Give the id explicitly: `Chart(data, id: \\.0)`." },
    { q: "What does `\\.0` refer to for an element of type `(day: String, count: Int)`?", options: ["The count", "The day", "The index in the array", "Nothing: compile error"], answer: 1 },
    { q: "How can one Chart switch between stacked and grouped bars at runtime?", options: ["It can't; use two Chart views", "`if grouped { ... .position(by:) } else { ... }` inside the chart content", "`.chartStyle(.grouped)`", "`BarMark(stacking: .grouped)`"], answer: 1 },
    { q: "Which interpolation method does NOT exist?", options: ["`.monotone`", "`.catmullRom`", "`.smooth`", "`.stepCenter`"], answer: 2 },
  ],

  viva: [
    ["What is Swift Charts?", "Apple's declarative charting framework for SwiftUI, introduced in iOS 16. You describe marks for your data, and it handles the scales, axes, legend and accessibility."],
    ["What is a mark?", "One visual element drawn for a data value: a bar, line point, dot, area, rule, rectangle or sector. A chart is a collection of marks that share axes."],
    ["What does `.value(\"Hours\", h)` create?", "A `PlottableValue`: a label and a value of a Plottable type such as String, Int, Double or Date. The type decides whether the axis is categorical, numeric or a time scale."],
    ["Why must chart data be Identifiable?", "`Chart(data)` loops like `ForEach` and needs a stable identity for each row, for updates and animation. If the type isn't Identifiable, pass `id:` with a unique property."],
    ["How do you choose a chart type?", "By the question: compare categories with bars, show a trend over time with a line, correlation with points, part of a whole with a sector, and a threshold with a rule."],
    ["Stacked vs grouped bars?", "Bars that share an x value and are split with `foregroundStyle(by:)` stack by default. Adding `position(by:)` with the same value puts them side by side."],
    ["How do you draw several lines in one chart?", "Split the rows into series with `foregroundStyle(by:)`, which also colours them and adds a legend, or with `series:` in `LineMark` when they should share a colour."],
    ["How do you add an average line?", "Compute the average in Swift, then add `RuleMark(y: .value(\"Average\", average))` inside the `Chart`, outside the `ForEach`, often with a dashed `lineStyle` and an `annotation`."],
    ["How do you make a donut chart?", "Use `SectorMark(angle:)` with `innerRadius:` such as `.ratio(0.6)`, and colour slices with `foregroundStyle(by:)`. It needs iOS 17."],
    ["foregroundStyle vs foregroundStyle(by:)?", "`foregroundStyle(.red)` paints every mark the same colour. `foregroundStyle(by:)` maps a data value to colours from a scale and creates a legend; `chartForegroundStyleScale` picks those colours."],
    ["How do you customise an axis?", "With `chartXAxis` or `chartYAxis` and `AxisMarks`, choosing `values:` and the content: `AxisGridLine`, `AxisTick` and `AxisValueLabel` with a format. `chartYScale(domain:)` fixes the range."],
    ["How does chartXSelection work?", "It binds to an optional `@State` of the x axis's type. Charts sets it while the user touches the chart and resets it to nil afterwards; you draw the highlight yourself, usually a `RuleMark`."],
    ["How did you do selection before iOS 17?", "With `chartOverlay`, a `GeometryReader` and a drag gesture, converting the touch position to a data value with `ChartProxy.value(atX:as:)`."],
    ["How do you make a chart scroll?", "On iOS 17, add `chartScrollableAxes(.horizontal)` and `chartXVisibleDomain(length:)` to say how much is visible; on a date axis the length is in seconds."],
    ["Are charts accessible?", "Yes. VoiceOver reads each mark using the `.value` labels and offers Audio Graphs. You can improve the text with `accessibilityLabel` and `accessibilityValue` on marks."],
    ["Why prepare data before charting?", "Charts draw exactly the rows you give them. Grouping, totals, sorting, filling missing days and averages belong in the model, where they can be tested in plain Swift."],
    ["Can you chart an array of tuples?", "Yes, but tuples can't conform to protocols, so they can't be Identifiable. Pass the id explicitly, `Chart(data, id: \\.0)` or `ForEach(data, id: \\.0)`, and make sure that element is unique. For anything lasting, use a struct."],
    ["How do you let the user switch between stacked and grouped bars?", "Keep a Bool in @State bound to a segmented Picker, and inside the Chart content write `if grouped { BarMark(...).position(by:) } else { BarMark(...) }`. The chart content builder supports if/else."],
    ["How do you approach a chart file that doesn't compile?", "Fix the first error first and rebuild, because one error can cause others. Typical causes: missing `import Charts`, data that isn't Identifiable, a bare value where `.value(label, x)` is needed, a non-optional selection binding, and wrong enum cases."],
  ],
};
