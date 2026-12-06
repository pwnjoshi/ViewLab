// Lab workbook, part A: layout, state, lifecycle and lists (exercises 1-19). Format: see README.md.
const S = String.raw;

export const UNITS = [
  { id: "lab-layout", title: "Layout and Styling Labs", session: "s3",
    intro: "Three short screens that practise stacks, frames, gradients, image sizing and modifier order. Test every one in a small (iPhone SE) and a large preview, in portrait and landscape.",
    projects: [
      { id: "lab-podcast-card", title: "Podcast Player Card", level: "Lab", minutes: 25,
        goal: "A full-screen gradient player with square artwork that scales with the screen instead of using fixed point sizes.",
        concepts: ["ZStack", "LinearGradient", "ignoresSafeArea()", "frame(maxWidth:)", "aspectRatio(_:contentMode:)", "Image(systemName:)", "HStack spacing"],
        steps: [
          "Put a two-colour `LinearGradient` at the back of a `ZStack` and make it ignore the safe area.",
          "Above it, add a `VStack` with the artwork tile: a `RoundedRectangle` with a symbol on top.",
          "Size the tile with `.aspectRatio(1, contentMode: .fit)` and `.frame(maxWidth: 300)`, never a fixed width and height.",
          "Add the episode title (`.title2.bold()`) and show name (`.secondary` style).",
          "Build a control row of three SF Symbols (back 15, play, forward 30) in an `HStack`, with the middle one larger.",
        ],
        tests: [
          "The gradient reaches every edge, including under the status bar and home indicator.",
          "In an iPhone SE preview the tile shrinks and nothing is clipped.",
          "Rotate to landscape: the tile stays square (it may need a `ScrollView`; explain why).",
          "Change `.fit` to `.fill` and describe what happens to the tile.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    var body: some View {
        ZStack {
            // TODO 1: a LinearGradient with two colours, top to bottom, that ignores the safe area

            VStack(spacing: 24) {
                // TODO 2: artwork tile: RoundedRectangle + a large symbol overlay
                //         square via aspectRatio, limited by frame(maxWidth:)

                // TODO 3: title and show name

                // TODO 4: HStack of three control symbols
                Text("Podcast Player")
            }
            .padding(32)
        }
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    var body: some View {
        ZStack {
            LinearGradient(colors: [.indigo, .black],
                           startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()

            VStack(spacing: 24) {
                RoundedRectangle(cornerRadius: 24)
                    .fill(.orange.gradient)
                    .overlay {
                        Image(systemName: "mic.fill")
                            .font(.system(size: 64))
                            .foregroundStyle(.white)
                    }
                    .aspectRatio(1, contentMode: .fit)
                    .frame(maxWidth: 300)
                    .shadow(radius: 12)

                VStack(spacing: 6) {
                    Text("Episode 12: Learning in Public")
                        .font(.title2.bold())
                    Text("The Study Hour")
                        .foregroundStyle(.secondary)
                }
                .multilineTextAlignment(.center)

                HStack(spacing: 40) {
                    Image(systemName: "gobackward.15")
                        .font(.title)
                    Image(systemName: "play.circle.fill")
                        .font(.system(size: 64))
                    Image(systemName: "goforward.30")
                        .font(.title)
                }
            }
            .padding(32)
            .foregroundStyle(.white)
        }
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why `aspectRatio` + `frame(maxWidth:)` and not `frame(width: 300, height: 300)`?", "Fixed points ignore the screen: 300 points is fine on a big phone but crowds an SE and overflows in landscape height. A max width with a 1:1 ratio lets the tile shrink while staying square."],
          ["Why is `ignoresSafeArea()` on the gradient and not on the whole ZStack?", "Only the background should run under the status bar. If the VStack ignored the safe area too, the title and controls could sit under the notch or home indicator."],
          ["What does the order `.fill` then `.overlay` then `.aspectRatio` mean?", "Each modifier wraps the view before it. The overlay is part of the tile, so the symbol is centred inside the square that aspectRatio later sizes."],
        ] },

      { id: "lab-member-badge", title: "Club Member Badge", level: "Lab", minutes: 25,
        goal: "A profile card with a circular avatar and a row of three statistics built from one reusable helper view.",
        concepts: ["resizable()", "scaledToFill()", "frame(width:height:)", "clipShape(Circle())", "Custom subview with let properties", "background with RoundedRectangle"],
        steps: [
          "Create a `StatColumn` view with `let value: String` and `let label: String`.",
          "Show an avatar image: `resizable()`, `scaledToFill()`, a 96 x 96 frame, then `clipShape(Circle())`.",
          "Add the member's name and role under the avatar.",
          "Add an `HStack` of three `StatColumn`s separated by `Divider()`s.",
          "Wrap the card in padding and a tinted rounded background.",
        ],
        tests: [
          "Swap the order of `.frame` and `.clipShape` and explain the difference you see.",
          "Replace the avatar with a wide asset image: it is cropped, not squashed.",
          "Remove `scaledToFill()`: the image is now stretched or letterboxed. Explain which and why.",
          "All three stat columns use the same font and spacing because they share one view.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

// TODO 1: struct StatColumn: View with value and label (value bold, label caption + secondary)

struct ContentView: View {
    var body: some View {
        VStack(spacing: 16) {
            // TODO 2: avatar: Image(systemName: "person.crop.circle.fill") or your asset,
            //         resizable, scaledToFill, 96 x 96 frame, clipped to a Circle

            Text("Member name")
                .font(.title2.bold())
            // TODO 3: role text

            // TODO 4: HStack of three StatColumns with Dividers between them
        }
        .padding(24)
        // TODO 5: tinted rounded background
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct StatColumn: View {
    let value: String
    let label: String

    var body: some View {
        VStack(spacing: 4) {
            Text(value)
                .font(.title3.bold())
            Text(label)
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
    }
}

struct ContentView: View {
    var body: some View {
        VStack(spacing: 16) {
            Image(systemName: "person.crop.circle.fill")
                .resizable()
                .scaledToFill()
                .frame(width: 96, height: 96)
                .clipShape(Circle())
                .foregroundStyle(.teal)

            VStack(spacing: 4) {
                Text("Riya Kapoor")
                    .font(.title2.bold())
                Text("Photography Club, Secretary")
                    .foregroundStyle(.secondary)
            }

            HStack {
                StatColumn(value: "24", label: "Events")
                Divider().frame(height: 32)
                StatColumn(value: "180", label: "Photos")
                Divider().frame(height: 32)
                StatColumn(value: "3", label: "Awards")
            }
        }
        .padding(24)
        .background(.teal.opacity(0.12), in: .rect(cornerRadius: 20))
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why must `resizable()` come first?", "It is a method on `Image`, not on `View`. After any other modifier the value is no longer an `Image`, so the call doesn't compile. Without it the image keeps its natural size and ignores the frame."],
          ["What changes if `clipShape` comes before `frame`?", "The image is clipped at its natural (unscaled-fill) size first, then framed. With `scaledToFill` the overflow outside the 96 x 96 frame is no longer cut off, so the picture spills past the circle."],
          ["Why a `StatColumn` view instead of copying the VStack three times?", "One definition keeps the three columns identical. A style change is made once, and the parent reads as data (value, label) rather than layout."],
        ] },

      { id: "lab-mood-lamp", title: "Mood Lamp", level: "Lab", minutes: 20,
        goal: "Tap a colour swatch to fill the screen with that colour, with the swatch row pinned to the bottom.",
        concepts: ["@State", "Color", "ForEach(id: \\.self)", "frame(maxHeight: .infinity, alignment: .bottom)", "overlay", "withAnimation"],
        steps: [
          "Add `@State private var lamp: Color = .orange` and a `let` array of five colours.",
          "Use the colour as a full-screen background that ignores the safe area.",
          "Build a row of circles with `ForEach(swatches, id: \\.self)`; tapping one sets `lamp` inside `withAnimation`.",
          "Draw a white ring around the selected swatch with an `overlay`.",
          "Pin the row to the bottom with `.frame(maxHeight: .infinity, alignment: .bottom)`.",
        ],
        tests: [
          "The colour reaches under the status bar and home indicator.",
          "The ring moves to whichever swatch you tap, and only one ring is shown.",
          "The colour fades rather than jumping.",
          "Remove the `alignment:` argument: where does the row go, and why?",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    // TODO 1: @State for the lamp colour
    private let swatches: [Color] = [.orange, .pink, .purple, .blue, .green]

    var body: some View {
        HStack(spacing: 16) {
            ForEach(swatches, id: \.self) { colour in
                Circle()
                    .fill(colour)
                    .frame(width: 44, height: 44)
                    // TODO 2: white ring when this colour is selected
                    // TODO 3: tap sets the lamp colour with animation
            }
        }
        .padding()
        // TODO 4: pin to the bottom and show the lamp colour behind everything
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    @State private var lamp: Color = .orange
    private let swatches: [Color] = [.orange, .pink, .purple, .blue, .green]

    var body: some View {
        HStack(spacing: 16) {
            ForEach(swatches, id: \.self) { colour in
                Circle()
                    .fill(colour)
                    .frame(width: 44, height: 44)
                    .overlay {
                        if colour == lamp {
                            Circle()
                                .stroke(.white, lineWidth: 3)
                                .padding(-6)
                        }
                    }
                    .onTapGesture {
                        withAnimation(.easeInOut(duration: 0.4)) {
                            lamp = colour
                        }
                    }
            }
        }
        .padding()
        .background(.ultraThinMaterial, in: Capsule())
        .padding(.bottom, 24)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
        .background(lamp)
        .ignoresSafeArea(edges: .top)
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why `@State` and not a plain `var lamp`?", "A view struct can't mutate its own stored properties from `body` or a tap closure. `@State` keeps the value in storage SwiftUI owns, and changing it re-runs `body`."],
          ["Why does `frame(maxHeight: .infinity, alignment: .bottom)` move the row?", "The frame grows to fill the screen and then places its child inside using the alignment. Without the alignment the child is centred in that big frame."],
          ["Why is `id: \\.self` acceptable here?", "Each colour appears once, so the values themselves are unique ids. With duplicates SwiftUI would confuse two rows."],
        ] },
    ] },

  { id: "lab-state", title: "State, Binding and Forms Labs", session: "s4",
    intro: "Eleven small apps that each practise one idea from the state session: who owns the data, who edits it through a binding, and how controls and forms read and write it.",
    projects: [
      { id: "lab-fan-speed", title: "Fan Speed Controller", level: "Lab", minutes: 20,
        goal: "A parent view owns the fan speed; a child dial edits it through a binding and the parent label updates.",
        concepts: ["@State", "@Binding", "$ projection", "Stepper(value:in:)", "Image(systemName:variableValue:)"],
        steps: [
          "In `ContentView`, add `@State private var speed = 0` and a label showing it.",
          "Create `FanDial` with `@Binding var speed: Int`.",
          "In `FanDial`, add a `Stepper` limited to `0...3` and a symbol whose fill follows the speed.",
          "Pass `$speed` from the parent to the child.",
        ],
        tests: [
          "Tapping + in the dial changes the parent's label.",
          "The stepper stops at 0 and 3.",
          "Change `@Binding var speed` to `var speed` and pass `speed` instead: what stops working, and why?",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct FanDial: View {
    // TODO 1: a binding to the speed owned by the parent
    private let names = ["Off", "Low", "Medium", "High"]

    var body: some View {
        VStack(spacing: 16) {
            // TODO 2: Image(systemName: "wind", variableValue: ...) sized with .font(.system(size: 60))
            // TODO 3: Stepper limited to 0...3 showing the speed name
            Text("Dial")
        }
        .padding()
    }
}

struct ContentView: View {
    // TODO 4: @State speed owned here

    var body: some View {
        VStack(spacing: 24) {
            Text("Fan is at speed 0")
                .font(.headline)
            FanDial()   // TODO 5: pass the binding
        }
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct FanDial: View {
    @Binding var speed: Int
    private let names = ["Off", "Low", "Medium", "High"]

    var body: some View {
        VStack(spacing: 16) {
            Image(systemName: "wind", variableValue: Double(speed) / 3)
                .font(.system(size: 60))
                .foregroundStyle(.blue)
            Stepper("Speed: \(names[speed])", value: $speed, in: 0...3)
        }
        .padding()
        .background(.blue.opacity(0.08), in: .rect(cornerRadius: 16))
    }
}

struct ContentView: View {
    @State private var speed = 0

    var body: some View {
        VStack(spacing: 24) {
            Text(speed == 0 ? "Fan is off" : "Fan is at speed \(speed)")
                .font(.headline)
            FanDial(speed: $speed)
        }
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why `@Binding` in the child and not `@State`?", "`@State` would give the child its own copy, initialised once. The parent's value would never change. A binding reads and writes the parent's single source of truth."],
          ["What happens with a plain `var speed: Int` in `FanDial`?", "It doesn't even compile with `$speed` in the Stepper, because a plain property has no binding. Even if you used a local `@State` copy, the parent label would not update."],
          ["Why is `names[speed]` safe here?", "The Stepper's `in: 0...3` keeps the value inside the array's indices. Without the range, a tap past 3 would crash."],
        ] },

      { id: "lab-badge-printer", title: "Badge Printer", level: "Lab", minutes: 15,
        goal: "Two text fields; a name-badge preview appears only when both contain real (non-blank) text.",
        concepts: ["TextField", "@State String", "trimmingCharacters(in:)", "Computed property", "if in a ViewBuilder"],
        steps: [
          "Add `@State` strings for the name and the organisation.",
          "Add two `TextField`s with `.textFieldStyle(.roundedBorder)`.",
          "Write a computed `canPrint` that trims whitespace from both and checks they aren't empty.",
          "Show the badge preview inside `if canPrint`.",
        ],
        tests: [
          "Typing only spaces in either field does not show the badge.",
          "Leading spaces don't appear in the badge (use the trimmed text).",
          "Clearing a field hides the badge again.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    @State private var name = ""
    @State private var organisation = ""

    // TODO 1: computed trimmed values and canPrint

    var body: some View {
        VStack(spacing: 16) {
            TextField("Name", text: $name)
                .textFieldStyle(.roundedBorder)
            // TODO 2: organisation field

            // TODO 3: if canPrint, show the badge (name large, organisation below, rounded border)
            Spacer()
        }
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    @State private var name = ""
    @State private var organisation = ""

    private var cleanName: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var cleanOrg: String { organisation.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var canPrint: Bool { !cleanName.isEmpty && !cleanOrg.isEmpty }

    var body: some View {
        VStack(spacing: 16) {
            TextField("Name", text: $name)
                .textFieldStyle(.roundedBorder)
            TextField("Organisation", text: $organisation)
                .textFieldStyle(.roundedBorder)

            if canPrint {
                VStack(spacing: 6) {
                    Text("HELLO, I AM")
                        .font(.caption.bold())
                        .foregroundStyle(.secondary)
                    Text(cleanName)
                        .font(.largeTitle.bold())
                    Text(cleanOrg)
                        .font(.headline)
                }
                .frame(maxWidth: .infinity)
                .padding()
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(.red, lineWidth: 2))
            } else {
                Text("Fill in both fields to preview the badge.")
                    .foregroundStyle(.secondary)
            }
            Spacer()
        }
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why is `canPrint` a computed property and not another `@State`?", "It is derived from the two strings. Storing it would create a second source of truth that you must remember to update on every keystroke."],
          ["Why trim instead of checking `isEmpty` directly?", "\"   \" is not empty, but it is not a name. Trimming turns blank input into an empty string."],
        ] },

      { id: "lab-water-glass", title: "Water Glass Counter", level: "Lab", minutes: 15,
        goal: "Count glasses of water from 0 to 8; the label turns a warning colour exactly at the limit.",
        concepts: ["Stepper(value:in:)", "foregroundStyle", "Ternary with Color", "ProgressView(value:total:)"],
        steps: [
          "Add `@State private var glasses = 0`.",
          "Add a `Stepper` limited to `0...8`.",
          "Show `\"\\(glasses) of 8 glasses\"` and colour it orange at 8, primary otherwise.",
          "Add a `ProgressView(value:total:)` under it.",
        ],
        tests: [
          "The + button is disabled at 8; you can't reach 9.",
          "At 7 the label is the normal colour; at 8 it flips to orange.",
          "Write `glasses == 8 ? .orange : .primary` without `Color.`: read the compiler error and explain it.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    @State private var glasses = 0
    private let goal = 8

    var body: some View {
        VStack(spacing: 20) {
            Text("\(glasses) of \(goal) glasses")
                .font(.title.bold())
                // TODO 1: orange at the goal, primary otherwise

            // TODO 2: Stepper limited to 0...goal
            // TODO 3: ProgressView showing glasses out of goal
        }
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    @State private var glasses = 0
    private let goal = 8

    var body: some View {
        VStack(spacing: 20) {
            Image(systemName: "drop.fill")
                .font(.system(size: 50))
                .foregroundStyle(.cyan)
            Text("\(glasses) of \(goal) glasses")
                .font(.title.bold())
                .foregroundStyle(glasses == goal ? Color.orange : Color.primary)

            Stepper("Glasses", value: $glasses, in: 0...goal)
            ProgressView(value: Double(glasses), total: Double(goal))

            if glasses == goal {
                Text("Daily goal reached")
                    .foregroundStyle(.orange)
            }
        }
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why `Color.orange : Color.primary` and not `.orange : .primary`?", "Both branches of a ternary must have one type. `foregroundStyle` accepts any `ShapeStyle`, so a bare `.orange` has no single type to infer; naming `Color` fixes it."],
          ["Who enforces the upper limit, the Stepper or your code?", "The Stepper's `in:` range. It disables + at the top, so no extra `if` is needed in the action."],
        ] },

      { id: "lab-size-selector", title: "Custom Size Selector", level: "Lab", minutes: 25,
        goal: "Build your own segmented control from buttons; the selected size drives a preview circle.",
        concepts: ["enum CaseIterable", "func returning some View", "Button with label", ".buttonStyle(.plain)", "background with Capsule", "animation(_:value:)"],
        steps: [
          "Define `enum ShirtSize: String, CaseIterable` with `small`, `medium`, `large` and a `diameter` property.",
          "Add `@State private var selected: ShirtSize = .medium`.",
          "Write `func segment(_ size: ShirtSize) -> some View` that returns a `Button` whose background is filled only when selected.",
          "Lay out the segments in an `HStack` with `ForEach(ShirtSize.allCases, id: \\.self)`.",
          "Show a `Circle` framed to `selected.diameter`, animated on change.",
        ],
        tests: [
          "Exactly one segment is highlighted at any time.",
          "Remove `.buttonStyle(.plain)`: the text turns the accent colour. Put it back.",
          "The circle grows and shrinks smoothly.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

enum ShirtSize: String, CaseIterable {
    case small, medium, large

    var diameter: CGFloat {
        // TODO 1: 80, 130, 180
        100
    }
}

struct ContentView: View {
    @State private var selected: ShirtSize = .medium

    // TODO 2: func segment(_ size: ShirtSize) -> some View

    var body: some View {
        VStack(spacing: 40) {
            HStack(spacing: 4) {
                // TODO 3: ForEach over all cases calling segment(_:)
            }
            .padding(4)
            .background(.gray.opacity(0.15), in: Capsule())

            Circle()
                .fill(.mint)
                .frame(width: selected.diameter, height: selected.diameter)
                // TODO 4: animate when selected changes
        }
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

enum ShirtSize: String, CaseIterable {
    case small, medium, large

    var diameter: CGFloat {
        switch self {
        case .small: 80
        case .medium: 130
        case .large: 180
        }
    }
}

struct ContentView: View {
    @State private var selected: ShirtSize = .medium

    func segment(_ size: ShirtSize) -> some View {
        Button {
            selected = size
        } label: {
            Text(size.rawValue.capitalized)
                .font(.subheadline.bold())
                .frame(maxWidth: .infinity)
                .padding(.vertical, 8)
                .background(selected == size ? Color.white : Color.clear, in: Capsule())
        }
        .buttonStyle(.plain)
    }

    var body: some View {
        VStack(spacing: 40) {
            HStack(spacing: 4) {
                ForEach(ShirtSize.allCases, id: \.self) { size in
                    segment(size)
                }
            }
            .padding(4)
            .background(.gray.opacity(0.15), in: Capsule())

            Circle()
                .fill(.mint)
                .frame(width: selected.diameter, height: selected.diameter)
                .animation(.spring, value: selected)
        }
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why can `segment` set `selected` even though it's not `mutating`?", "`selected` is `@State`. Its setter writes to SwiftUI's storage, not to the struct, so a non-mutating method may call it."],
          ["Why `some View` as the return type?", "The real type is a long nested generic (`ModifiedContent<Button<...>, ...>`). `some View` hides it while keeping a single concrete type."],
          ["Why does the enum make a good selection type?", "It has a fixed set of values, so an invalid size can't exist, and `CaseIterable` builds the segments for you."],
        ] },

      { id: "lab-pin-meter", title: "PIN Strength Meter", level: "Lab", minutes: 25,
        goal: "A PIN field that can be revealed, with three live rules shown as ticks or crosses.",
        concepts: ["SecureField", "TextField", "Group", "Toggle", "allSatisfy", "Set", "Helper view with let"],
        steps: [
          "Add `@State` for `pin` (String) and `reveal` (Bool).",
          "Inside a `Group`, show `TextField` when revealed and `SecureField` otherwise, both bound to `$pin`.",
          "Write three computed rules: at least 6 characters, digits only, not all the same digit.",
          "Make a `RuleRow` view (`let text`, `let passed`) that shows a green tick or a red cross.",
        ],
        tests: [
          "Type a PIN, toggle reveal on and off: the text is kept.",
          "\"111111\" fails only the third rule.",
          "\"12a456\" fails the digits rule.",
          "Apply `.keyboardType(.numberPad)` to the `Group` and check it reaches both fields.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

// TODO 1: struct RuleRow: View { let text: String; let passed: Bool }

struct ContentView: View {
    @State private var pin = ""
    @State private var reveal = false

    // TODO 2: longEnough, digitsOnly, notRepeated computed properties

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            // TODO 3: Group { if reveal { TextField } else { SecureField } }
            Toggle("Show PIN", isOn: $reveal)

            // TODO 4: three RuleRows
            Spacer()
        }
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct RuleRow: View {
    let text: String
    let passed: Bool

    var body: some View {
        Label(text, systemImage: passed ? "checkmark.circle.fill" : "xmark.circle.fill")
            .foregroundStyle(passed ? Color.green : Color.red)
    }
}

struct ContentView: View {
    @State private var pin = ""
    @State private var reveal = false

    private var longEnough: Bool { pin.count >= 6 }
    private var digitsOnly: Bool { !pin.isEmpty && pin.allSatisfy(\.isNumber) }
    private var notRepeated: Bool { Set(pin).count > 1 }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Group {
                if reveal {
                    TextField("PIN", text: $pin)
                } else {
                    SecureField("PIN", text: $pin)
                }
            }
            .keyboardType(.numberPad)
            .textFieldStyle(.roundedBorder)

            Toggle("Show PIN", isOn: $reveal)

            RuleRow(text: "At least 6 characters", passed: longEnough)
            RuleRow(text: "Digits only", passed: digitsOnly)
            RuleRow(text: "Not all the same digit", passed: notRepeated)
            Spacer()
        }
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why does the typed PIN survive switching fields?", "Both fields are bound to the same `@State` string. The field views are replaced, but the source of truth isn't."],
          ["What does `Group` add here?", "It lets one set of modifiers (keyboard type, style) apply to whichever branch of the `if` is shown, without repeating them."],
          ["Why `Set(pin).count > 1` for the repeat rule?", "A set keeps one copy of each character. One unique character means every digit is the same."],
        ] },

      { id: "lab-bill-math", title: "Bill Splitter: the maths", level: "Lab", playground: true, minutes: 15,
        goal: "Write and test the bill-splitting calculation in plain Swift before building the screen, using whole paise to avoid rounding surprises.",
        concepts: ["Int(String) optional", "?? default", "max(_:_:)", "Integer division and %", "struct"],
        steps: [
          "Run the file and check the output.",
          "Read `parsePaise`: why does invalid text give 0?",
          "Add a fourth test: Rs 500, 0% tip, 3 people. Predict the share first.",
          "Explain where the leftover paisa from integer division goes.",
        ],
        tests: [
          "\"abc\" produces Rs 0.00 everywhere.",
          "0 people is treated as 1.",
          "Hand-check the first case: 1250 + 10% = 1375, split 4 ways = 343.75.",
        ],
        files: [{ name: "BillMath.swift", code: S`
struct Split {
    let tip: Int      // all amounts in paise
    let total: Int
    let share: Int
}

// Whole rupees typed by the user; anything else counts as 0.
func parsePaise(_ text: String) -> Int {
    let rupees = Int(text) ?? 0
    return max(rupees, 0) * 100
}

func split(_ text: String, tipPercent: Int, people: Int) -> Split {
    let bill = parsePaise(text)
    let tip = bill * tipPercent / 100
    let total = bill + tip
    let count = max(people, 1)
    return Split(tip: tip, total: total, share: total / count)
}

func rupees(_ paise: Int) -> String {
    let p = paise % 100
    return "Rs \(paise / 100)." + (p < 10 ? "0" : "") + "\(p)"
}

let cases = [("1250", 10, 4), ("abc", 15, 2), ("999", 15, 0)]
for (text, tip, people) in cases {
    let s = split(text, tipPercent: tip, people: people)
    print("\(text): tip \(rupees(s.tip)), total \(rupees(s.total)), each \(rupees(s.share))")
}`, out: `1250: tip Rs 125.00, total Rs 1375.00, each Rs 343.75
abc: tip Rs 0.00, total Rs 0.00, each Rs 0.00
999: tip Rs 149.85, total Rs 1148.85, each Rs 1148.85
` }],
        why: [
          ["Why store paise as `Int` and not rupees as `Double`?", "Binary floating point can't represent most decimal fractions exactly, so sums drift by tiny amounts. Whole paise are exact."],
          ["Why `max(people, 1)`?", "Dividing an `Int` by zero crashes the app. The UI should prevent 0 too, but the maths shouldn't trust the UI."],
        ] },

      { id: "lab-bill-splitter", title: "Bill Splitter in Rupees", level: "Lab", minutes: 30,
        goal: "A Form that splits a bill: text amount parsed safely, segmented tip picker, people stepper, results in rupees.",
        concepts: ["Form", "Section", "TextField(text:)", "Double(String)", "Picker .segmented", "Stepper(in:)", "Text(_:format: .currency(code:))", "LabeledContent"],
        steps: [
          "Add `@State` for `amountText` (String), `tipPercent` (Int) and `people` (Int, starts at 2).",
          "Parse the amount with `Double(amountText) ?? 0` in a computed property.",
          "Add a segmented `Picker` with tags 0, 5, 10, 15, 20.",
          "Add a `Stepper` limited to `1...20`.",
          "Show tip, total and per person with `format: .currency(code: \"INR\")`.",
        ],
        tests: [
          "Typing \"abc\" shows ₹0.00 and doesn't crash.",
          "The people stepper can't go below 1.",
          "₹1,250 with 10% and 4 people shows ₹343.75 each (match the playground lab).",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    @State private var amountText = ""
    @State private var tipPercent = 10
    @State private var people = 2
    private let tips = [0, 5, 10, 15, 20]

    // TODO 1: amount, tip, total, perPerson computed properties

    var body: some View {
        Form {
            Section("Bill") {
                TextField("Amount in rupees", text: $amountText)
                    .keyboardType(.decimalPad)
                // TODO 2: Stepper for people, 1...20
            }
            Section("Tip") {
                // TODO 3: segmented Picker over tips (use .tag)
            }
            Section("Result") {
                // TODO 4: LabeledContent rows with Text(value, format: .currency(code: "INR"))
            }
        }
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    @State private var amountText = ""
    @State private var tipPercent = 10
    @State private var people = 2
    private let tips = [0, 5, 10, 15, 20]

    private var amount: Double { max(Double(amountText) ?? 0, 0) }
    private var tip: Double { amount * Double(tipPercent) / 100 }
    private var total: Double { amount + tip }
    private var perPerson: Double { total / Double(people) }

    var body: some View {
        Form {
            Section("Bill") {
                TextField("Amount in rupees", text: $amountText)
                    .keyboardType(.decimalPad)
                Stepper("People: \(people)", value: $people, in: 1...20)
            }
            Section("Tip") {
                Picker("Tip", selection: $tipPercent) {
                    ForEach(tips, id: \.self) { percent in
                        Text("\(percent)%").tag(percent)
                    }
                }
                .pickerStyle(.segmented)
            }
            Section("Result") {
                LabeledContent("Tip") {
                    Text(tip, format: .currency(code: "INR"))
                }
                LabeledContent("Total") {
                    Text(total, format: .currency(code: "INR"))
                }
                LabeledContent("Each person") {
                    Text(perPerson, format: .currency(code: "INR"))
                        .bold()
                }
            }
        }
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why keep the amount as a `String` in `@State`?", "The field must hold whatever the user types, including half-typed or invalid text. Parsing into a computed `Double` keeps bad input from breaking the maths."],
          ["Why are tip and total computed instead of stored?", "They depend only on the three inputs. Computing them means they can never be out of date."],
          ["Why `.tag(percent)` on each segment?", "The picker selects by matching tags to the selection. The tag must be the same type as `tipPercent` (`Int`) or nothing is selected."],
        ] },

      { id: "lab-smoothie", title: "Smoothie Builder", level: "Lab", minutes: 30,
        goal: "Pick a size, quantity and add-ons; see a total computed from them, printed two ways.",
        concepts: ["enum with price", "Picker", "Stepper", "Toggle", "Text specifier:", "Text format:", "Computed property"],
        steps: [
          "Create `enum CupSize` with `small` (₹80), `medium` (₹110) and `large` (₹140).",
          "Add `@State` for size, quantity (1...10) and three add-on Bools: protein (₹30), chia (₹15), honey (₹10).",
          "Compute `unitPrice` (size + add-ons) and `total` (unit price x quantity).",
          "Show the total once with `\"\\(total, specifier: \"%.2f\")\"` and once with `format: .currency(code: \"INR\")`.",
        ],
        tests: [
          "Small, 1, no add-ons: ₹80.00.",
          "Medium, 2, protein + honey: (110 + 30 + 10) x 2 = ₹300.00.",
          "Large, 3, all add-ons: (140 + 55) x 3 = ₹585.00.",
          "Compare the two lines: which one adds the ₹ sign and grouping separators?",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

enum CupSize: String, CaseIterable {
    case small, medium, large
    // TODO 1: var price: Double
}

struct ContentView: View {
    @State private var size: CupSize = .medium
    @State private var quantity = 1
    @State private var protein = false
    @State private var chia = false
    @State private var honey = false

    // TODO 2: unitPrice and total
    private var total: Double { 0 }

    var body: some View {
        Form {
            Section("Smoothie") {
                // TODO 3: Picker for size, Stepper for quantity
            }
            Section("Add-ons") {
                // TODO 4: three Toggles
            }
            Section("Total") {
                Text("Total: \(total, specifier: "%.2f")")
                // TODO 5: the same total with format: .currency(code: "INR")
            }
        }
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

enum CupSize: String, CaseIterable {
    case small, medium, large

    var price: Double {
        switch self {
        case .small: 80
        case .medium: 110
        case .large: 140
        }
    }
}

struct ContentView: View {
    @State private var size: CupSize = .medium
    @State private var quantity = 1
    @State private var protein = false
    @State private var chia = false
    @State private var honey = false

    private var unitPrice: Double {
        var price = size.price
        if protein { price += 30 }
        if chia { price += 15 }
        if honey { price += 10 }
        return price
    }

    private var total: Double { unitPrice * Double(quantity) }

    var body: some View {
        Form {
            Section("Smoothie") {
                Picker("Size", selection: $size) {
                    ForEach(CupSize.allCases, id: \.self) { cup in
                        Text(cup.rawValue.capitalized).tag(cup)
                    }
                }
                Stepper("Quantity: \(quantity)", value: $quantity, in: 1...10)
            }
            Section("Add-ons") {
                Toggle("Protein (+₹30)", isOn: $protein)
                Toggle("Chia seeds (+₹15)", isOn: $chia)
                Toggle("Honey (+₹10)", isOn: $honey)
            }
            Section("Total") {
                Text("Total: \(total, specifier: "%.2f")")
                Text(total, format: .currency(code: "INR"))
                    .font(.title2.bold())
            }
        }
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["`specifier:` or `format:`, which should you prefer?", "`specifier:` is a C-style format string: digits only, no currency or locale. `format: .currency(code:)` adds the symbol and separators for the user's locale, so prefer it for money."],
          ["Why does `CupSize` own its price?", "The price belongs with the case. A new size adds one case and one price, and the switch makes the compiler check every case is priced."],
        ] },

      { id: "lab-focus-signin", title: "Sign-in With Focus Flow", level: "Lab", minutes: 25,
        goal: "Return moves from email to password, Return in the password field signs in, and the button stays disabled until both fields are filled.",
        concepts: ["@FocusState with an enum", "focused(_:equals:)", "submitLabel", "onSubmit", "disabled()"],
        steps: [
          "Declare `enum Field: Hashable { case email, password }` and `@FocusState private var focus: Field?`.",
          "Attach `.focused($focus, equals: .email)` and `.focused($focus, equals: .password)`.",
          "Give the email field `.submitLabel(.next)` and an `onSubmit` that moves focus.",
          "Give the password field `.submitLabel(.go)` and an `onSubmit` that calls `signIn()`.",
          "`signIn()` checks `canSubmit`, clears focus (dismissing the keyboard) and shows a message.",
        ],
        tests: [
          "Return in the email field moves the cursor to the password.",
          "Return in the password field hides the keyboard and shows the message.",
          "With an empty field, the button is greyed out and Return in the password does nothing.",
          "Set `focus = .email` in `.onAppear`: the keyboard opens on launch.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    // TODO 1: enum Field and @FocusState
    @State private var email = ""
    @State private var password = ""
    @State private var message = ""

    private var canSubmit: Bool { !email.isEmpty && !password.isEmpty }

    func signIn() {
        // TODO 2: guard canSubmit, clear focus, set message
    }

    var body: some View {
        VStack(spacing: 16) {
            TextField("Email", text: $email)
                .textInputAutocapitalization(.never)
                .keyboardType(.emailAddress)
                // TODO 3: focused, submitLabel(.next), onSubmit
            SecureField("Password", text: $password)
                // TODO 4: focused, submitLabel(.go), onSubmit
            Button("Sign in", action: signIn)
                .buttonStyle(.borderedProminent)
                // TODO 5: disabled until both are filled
            Text(message)
        }
        .textFieldStyle(.roundedBorder)
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    enum Field: Hashable {
        case email, password
    }

    @FocusState private var focus: Field?
    @State private var email = ""
    @State private var password = ""
    @State private var message = ""

    private var canSubmit: Bool { !email.isEmpty && !password.isEmpty }

    func signIn() {
        guard canSubmit else { return }
        focus = nil
        message = "Signed in as \(email)"
    }

    var body: some View {
        VStack(spacing: 16) {
            TextField("Email", text: $email)
                .textInputAutocapitalization(.never)
                .keyboardType(.emailAddress)
                .focused($focus, equals: .email)
                .submitLabel(.next)
                .onSubmit { focus = .password }
            SecureField("Password", text: $password)
                .focused($focus, equals: .password)
                .submitLabel(.go)
                .onSubmit(signIn)
            Button("Sign in", action: signIn)
                .buttonStyle(.borderedProminent)
                .disabled(!canSubmit)
            Text(message)
                .foregroundStyle(.green)
        }
        .textFieldStyle(.roundedBorder)
        .padding()
        .onAppear { focus = .email }
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why one optional enum instead of two `Bool` focus states?", "Only one field can be focused at a time. A single `Field?` makes that rule part of the type; `nil` means no field and no keyboard."],
          ["Why check `canSubmit` inside `signIn()` when the button is already disabled?", "`onSubmit` in the password field also calls it, and that path isn't covered by `disabled()`."],
        ] },

      { id: "lab-reading-prefs", title: "Reading Preferences", level: "Lab", minutes: 20,
        goal: "Theme, text size and line spacing saved with @AppStorage and applied to a preview paragraph.",
        concepts: ["@AppStorage", "Slider(value:in:step:)", "Toggle", "lineSpacing", "font(.system(size:))", "UserDefaults keys"],
        steps: [
          "Add `@AppStorage(\"reader.dark\") private var dark = false` and Double values for text size (17) and line spacing (4).",
          "Build a Form with a Toggle and two Sliders (size 12...28, spacing 0...12).",
          "Show a preview paragraph using the size and spacing, on a dark or light background.",
        ],
        tests: [
          "Change all three settings, stop the app in Xcode and run it again: the values are kept.",
          "Change a key string and run again: that setting is back at its default. Explain why.",
          "The preview updates while you drag a slider.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    // TODO 1: three @AppStorage properties with unique keys

    private let sample = "SwiftUI redraws a view whenever the data it reads changes. Settings stored with AppStorage survive a relaunch."

    var body: some View {
        Form {
            Section("Settings") {
                // TODO 2: Toggle for dark theme, Sliders for size and spacing
            }
            Section("Preview") {
                Text(sample)
                    // TODO 3: font size, line spacing, colours from the settings
            }
        }
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct ContentView: View {
    @AppStorage("reader.dark") private var dark = false
    @AppStorage("reader.size") private var textSize = 17.0
    @AppStorage("reader.spacing") private var spacing = 4.0

    private let sample = "SwiftUI redraws a view whenever the data it reads changes. Settings stored with AppStorage survive a relaunch."

    var body: some View {
        Form {
            Section("Settings") {
                Toggle("Dark page", isOn: $dark)
                VStack(alignment: .leading) {
                    Text("Text size: \(Int(textSize))")
                    Slider(value: $textSize, in: 12...28, step: 1)
                }
                VStack(alignment: .leading) {
                    Text("Line spacing: \(Int(spacing))")
                    Slider(value: $spacing, in: 0...12, step: 1)
                }
            }
            Section("Preview") {
                Text(sample)
                    .font(.system(size: textSize))
                    .lineSpacing(spacing)
                    .foregroundStyle(dark ? Color.white : Color.black)
                    .padding()
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(dark ? Color.black : Color.white, in: .rect(cornerRadius: 8))
            }
        }
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["`@AppStorage` or `@State`: what's the difference here?", "Both re-run `body` on change, but `@State` lives only while the view does. `@AppStorage` writes to `UserDefaults`, so the value survives a relaunch."],
          ["Why should keys be unique and stable?", "The key is the only link to the saved value. Two properties sharing a key overwrite each other; renaming a key loses the old value."],
          ["What should not go in `@AppStorage`?", "Large data or secrets. `UserDefaults` is for small preferences; passwords belong in the Keychain."],
        ] },

      { id: "lab-event-registration", title: "Event Registration", level: "Lab", minutes: 35,
        goal: "A registration Form whose Save button is enabled only when the input is valid, followed by a summary of what was saved.",
        concepts: ["Form", "TextField", "Stepper", "Picker", "Toggle", "Validation as computed properties", "disabled()", "Optional struct as saved state"],
        steps: [
          "Add `@State` for name, email, age (18...60), city (from a `let` array) and `showPublicly`.",
          "Write `emailValid`: exactly one \"@\" with a \".\" in the part after it.",
          "Show a red caption under the email when it's non-empty and invalid.",
          "Disable Save until the trimmed name is non-empty and the email is valid.",
          "On Save, store a `Registration` struct in `@State private var saved: Registration?` and show a summary section when it isn't nil.",
        ],
        tests: [
          "\"asha@\" and \"asha.com\" show the error and keep Save disabled.",
          "\"asha@college.in\" with a name enables Save.",
          "After saving, editing a field doesn't change the summary until you save again.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct Registration {
    let name: String
    let email: String
    let age: Int
    let city: String
    let isPublic: Bool
}

struct ContentView: View {
    @State private var name = ""
    @State private var email = ""
    @State private var age = 18
    @State private var city = "Dehradun"
    @State private var showPublicly = true
    @State private var saved: Registration?
    private let cities = ["Dehradun", "Delhi", "Haldwani", "Mumbai"]

    // TODO 1: emailValid and formValid

    var body: some View {
        Form {
            Section("Your details") {
                TextField("Full name", text: $name)
                TextField("Email", text: $email)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                // TODO 2: error caption when the email is invalid
                // TODO 3: age Stepper, city Picker, public Toggle
            }
            Section {
                Button("Save") {
                    // TODO 4: store a Registration in saved
                }
                // TODO 5: disabled until valid
            }
            // TODO 6: if let saved, show a summary Section
        }
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct Registration {
    let name: String
    let email: String
    let age: Int
    let city: String
    let isPublic: Bool
}

struct ContentView: View {
    @State private var name = ""
    @State private var email = ""
    @State private var age = 18
    @State private var city = "Dehradun"
    @State private var showPublicly = true
    @State private var saved: Registration?
    private let cities = ["Dehradun", "Delhi", "Haldwani", "Mumbai"]

    private var emailValid: Bool {
        let parts = email.split(separator: "@", omittingEmptySubsequences: false)
        return parts.count == 2 && !parts[0].isEmpty && parts[1].contains(".")
    }

    private var formValid: Bool {
        !name.trimmingCharacters(in: .whitespaces).isEmpty && emailValid
    }

    var body: some View {
        Form {
            Section("Your details") {
                TextField("Full name", text: $name)
                TextField("Email", text: $email)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                if !email.isEmpty && !emailValid {
                    Text("Enter an email like name@example.com")
                        .font(.caption)
                        .foregroundStyle(.red)
                }
                Stepper("Age: \(age)", value: $age, in: 18...60)
                Picker("City", selection: $city) {
                    ForEach(cities, id: \.self) { Text($0) }
                }
                Toggle("Show my name on the attendee list", isOn: $showPublicly)
            }
            Section {
                Button("Save") {
                    saved = Registration(name: name, email: email, age: age,
                                         city: city, isPublic: showPublicly)
                }
                .disabled(!formValid)
            }
            if let saved {
                Section("Saved") {
                    LabeledContent("Name", value: saved.name)
                    LabeledContent("Email", value: saved.email)
                    LabeledContent("Age", value: "\(saved.age)")
                    LabeledContent("City", value: saved.city)
                    LabeledContent("Public", value: saved.isPublic ? "Yes" : "No")
                }
            }
        }
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why save a `Registration` snapshot instead of showing the fields directly?", "The summary should show what was submitted. Copying into an immutable struct separates the draft (still editable) from the saved record."],
          ["Why does `ForEach(cities, id: \\.self) { Text($0) }` work without `.tag`?", "With `id: \\.self` over `String`s, ForEach tags each row with its element, which matches the `String` selection. A different selection type would match nothing."],
          ["Is this email check good enough?", "It catches typos, not invalid addresses. Real validation means sending a confirmation email; client checks are for fast feedback only."],
        ] },

      { id: "lab-workout-setup", title: "Workout Setup", level: "Lab", minutes: 30,
        goal: "Tappable activity chips, a segmented intensity, a rounds stepper with a step, and an optional rest timer.",
        concepts: ["onTapGesture", "Capsule background", "Picker .segmented", "Stepper(value:in:step:)", "Toggle", "Conditional view"],
        steps: [
          "Show activities as capsule chips in an `HStack`; tapping one sets `@State private var activity`.",
          "Add `enum Intensity: String, CaseIterable` and a segmented Picker.",
          "Add a rounds Stepper from 2 to 20 in steps of 2.",
          "Add a Toggle `useRest`; when on, show a rest Stepper from 15 to 120 seconds in steps of 15.",
          "Show a one-line summary at the bottom.",
        ],
        tests: [
          "Only one chip is highlighted.",
          "Rounds go 2, 4, 6 ... 20.",
          "Set rest to 60, turn the toggle off and on again: it still shows 60. Explain why.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

enum Intensity: String, CaseIterable {
    case easy, steady, hard
}

struct ContentView: View {
    private let activities = ["Run", "Cycle", "Row", "Skip"]
    @State private var activity = "Run"
    @State private var intensity: Intensity = .steady
    @State private var rounds = 4
    @State private var useRest = false
    @State private var restSeconds = 30

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            HStack {
                // TODO 1: chips with onTapGesture, filled when selected
            }
            // TODO 2: segmented intensity Picker
            // TODO 3: rounds Stepper, step 2
            Toggle("Rest between rounds", isOn: $useRest)
            // TODO 4: rest Stepper shown only when useRest is on
            Spacer()
            // TODO 5: summary text
        }
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

enum Intensity: String, CaseIterable {
    case easy, steady, hard
}

struct ContentView: View {
    private let activities = ["Run", "Cycle", "Row", "Skip"]
    @State private var activity = "Run"
    @State private var intensity: Intensity = .steady
    @State private var rounds = 4
    @State private var useRest = false
    @State private var restSeconds = 30

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            HStack {
                ForEach(activities, id: \.self) { name in
                    Text(name)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .background(name == activity ? Color.accentColor : Color.gray.opacity(0.2),
                                    in: Capsule())
                        .foregroundStyle(name == activity ? Color.white : Color.primary)
                        .onTapGesture { activity = name }
                }
            }

            Picker("Intensity", selection: $intensity) {
                ForEach(Intensity.allCases, id: \.self) { level in
                    Text(level.rawValue.capitalized).tag(level)
                }
            }
            .pickerStyle(.segmented)

            Stepper("Rounds: \(rounds)", value: $rounds, in: 2...20, step: 2)

            Toggle("Rest between rounds", isOn: $useRest)
            if useRest {
                Stepper("Rest: \(restSeconds) s", value: $restSeconds, in: 15...120, step: 15)
            }

            Spacer()
            Text("\(activity), \(intensity.rawValue), \(rounds) rounds" +
                 (useRest ? ", \(restSeconds) s rest" : ""))
                .font(.headline)
        }
        .padding()
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why does the rest value survive hiding the stepper?", "The Stepper only displays and edits `restSeconds`. The value lives in `@State` on the parent, which stays on screen, so removing the Stepper doesn't reset it."],
          ["`onTapGesture` or `Button` for a chip?", "A Button gives VoiceOver a button trait and a pressed state for free. `onTapGesture` is fine for practice, but add `.accessibilityAddTraits(.isButton)` in a real app."],
        ] },
    ] },

  { id: "lab-lifecycle", title: "Lifecycle Labs", session: "s7",
    intro: "Two apps that make the invisible visible: instead of reading `print` output, you log lifecycle events on screen and compare them with your predictions.",
    projects: [
      { id: "lab-scene-phase", title: "Scene Phase Logger", level: "Lab", minutes: 30,
        goal: "Log every scene phase change with a timestamp into an @Observable log shown in a List, and show the current colour scheme.",
        concepts: ["@Environment(\\.scenePhase)", "onChange(of:) on a Scene", "@Observable", ".environment(_:)", "@Environment(Type.self)", "@Environment(\\.colorScheme)"],
        steps: [
          "Create `@Observable final class PhaseLog` with an array of entries (id, date, text) and an `add(_:)` method.",
          "In the `App`, read `@Environment(\\.scenePhase)` and own the log with `@State`.",
          "Inject the log with `.environment(log)` and log changes with `.onChange(of: phase) { old, new in ... }` on the `WindowGroup`.",
          "In `ContentView`, read the log with `@Environment(PhaseLog.self)` and list the entries, newest first.",
          "Add a header showing `\"Light\"` or `\"Dark\"` from `\\.colorScheme`.",
        ],
        tests: [
          "Go to the Home screen and come back: expect inactive, background, inactive, active.",
          "Open the App Switcher without leaving: only inactive then active.",
          "Switch the simulator's appearance: the header changes without a new log entry.",
        ],
        files: [
          { name: "PhaseLoggerApp.swift", code: S`
import SwiftUI

@main
struct PhaseLoggerApp: App {
    // TODO 1: read the scene phase from the environment
    // TODO 2: own a PhaseLog with @State

    var body: some Scene {
        WindowGroup {
            ContentView()
                // TODO 3: inject the log
        }
        // TODO 4: onChange(of: phase) { old, new in log.add(...) }
    }
}` },
          { name: "ContentView.swift", code: S`
import SwiftUI
import Observation

struct LogEntry: Identifiable {
    let id = UUID()
    let date: Date
    let text: String
}

@Observable
final class PhaseLog {
    var entries: [LogEntry] = []
    // TODO 5: func add(_ text: String) inserting at index 0
}

struct ContentView: View {
    // TODO 6: read the log and the colour scheme

    var body: some View {
        List {
            Text("Appearance: ?")
            // TODO 7: ForEach over the entries with time and text
        }
    }
}

#Preview {
    ContentView()
        .environment(PhaseLog())
}` },
        ],
        solution: [
          { name: "PhaseLoggerApp.swift", code: S`
import SwiftUI

@main
struct PhaseLoggerApp: App {
    @Environment(\.scenePhase) private var phase
    @State private var log = PhaseLog()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(log)
        }
        .onChange(of: phase) { old, new in
            log.add("\(describe(old)) -> \(describe(new))")
        }
    }

    private func describe(_ phase: ScenePhase) -> String {
        switch phase {
        case .active: "active"
        case .inactive: "inactive"
        case .background: "background"
        @unknown default: "unknown"
        }
    }
}` },
          { name: "ContentView.swift", code: S`
import SwiftUI
import Observation

struct LogEntry: Identifiable {
    let id = UUID()
    let date: Date
    let text: String
}

@Observable
final class PhaseLog {
    var entries: [LogEntry] = []

    func add(_ text: String) {
        entries.insert(LogEntry(date: .now, text: text), at: 0)
    }
}

struct ContentView: View {
    @Environment(PhaseLog.self) private var log
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        List {
            Section {
                Label("Appearance: \(scheme == .dark ? "Dark" : "Light")",
                      systemImage: scheme == .dark ? "moon.fill" : "sun.max.fill")
            }
            Section("Phase changes") {
                if log.entries.isEmpty {
                    Text("Leave the app and come back.")
                        .foregroundStyle(.secondary)
                }
                ForEach(log.entries) { entry in
                    HStack {
                        Text(entry.date, format: .dateTime.hour().minute().second())
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                        Text(entry.text)
                    }
                }
            }
        }
    }
}

#Preview {
    ContentView()
        .environment(PhaseLog())
}` },
        ],
        why: [
          ["Why log in the `App` and not in `ContentView`?", "At the App level `scenePhase` reflects all scenes together. Inside a view it describes that view's own scene; with one window they match, but the App is where app-wide reactions belong."],
          ["Why is the log a class with `@Observable` and not a struct in `@State`?", "Several views share one log. A class is a single shared object, and `@Observable` makes the List refresh when `entries` changes."],
          ["Why doesn't a colour-scheme change appear in the log?", "Appearance is a separate environment value. The scene stays active; only `colorScheme` changes, so `body` re-runs but `onChange(of: phase)` doesn't fire."],
        ] },

      { id: "lab-lifecycle-console", title: "Lifecycle Console", level: "Lab", minutes: 40,
        goal: "Record onAppear and onDisappear on screen for a toggled view, list rows, a pushed detail and a sheet. Predict the log before you run.",
        concepts: ["onAppear", "onDisappear", "if in ViewBuilder", "ForEach rows", "NavigationLink", "sheet(isPresented:)", "@Observable shared log"],
        steps: [
          "Create `@Observable final class Console` with `lines: [String]` and `add(_:)` that numbers each line.",
          "Own one `Console` in `ContentView` with `@State` and pass it to child views as a plain `let`.",
          "Add (a) a Toggle that shows a `Banner` view with `if`, (b) three rows with `.onAppear` in a `ForEach`, (c) a `NavigationLink` to `Detail`, (d) a button that presents `SheetPage`.",
          "Give every one of these views `.onAppear` and `.onDisappear` calls that add a line.",
          "Show the log in its own section with a Clear button.",
          "Before each test, write your predicted log on paper.",
        ],
        tests: [
          "Toggle the banner on and off: two lines, appear then disappear.",
          "Push the detail and go back: the root logs disappear then appear again around the detail's lines.",
          "Open and close the sheet: the root does not log disappear. Explain why.",
          "Compare your predicted order with the actual order for each test.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI
import Observation

@Observable
final class Console {
    var lines: [String] = []
    func add(_ text: String) {
        lines.append("\(lines.count + 1). \(text)")
    }
}

struct Banner: View {
    let console: Console
    var body: some View {
        Text("I am the banner")
        // TODO 1: onAppear / onDisappear logging
    }
}

struct Detail: View {
    let console: Console
    var body: some View {
        Text("Detail screen")
        // TODO 2: onAppear / onDisappear logging
    }
}

struct SheetPage: View {
    let console: Console
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        Button("Close") { dismiss() }
        // TODO 3: onAppear / onDisappear logging
    }
}

struct ContentView: View {
    @State private var console = Console()
    @State private var showBanner = false
    @State private var showSheet = false

    var body: some View {
        NavigationStack {
            List {
                Section("Things to try") {
                    Toggle("Show banner", isOn: $showBanner)
                    // TODO 4: if showBanner { Banner(...) }
                    // TODO 5: ForEach(1...3) rows that log onAppear
                    // TODO 6: NavigationLink to Detail
                    // TODO 7: Button presenting SheetPage
                }
                Section("Log") {
                    ForEach(console.lines, id: \.self) { Text($0).font(.caption.monospaced()) }
                    Button("Clear", role: .destructive) { console.lines.removeAll() }
                }
            }
            .navigationTitle("Lifecycle")
            // TODO 8: root onAppear / onDisappear, and the sheet modifier
        }
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI
import Observation

@Observable
final class Console {
    var lines: [String] = []
    func add(_ text: String) {
        lines.append("\(lines.count + 1). \(text)")
    }
}

struct Banner: View {
    let console: Console
    var body: some View {
        Text("I am the banner")
            .onAppear { console.add("Banner appear") }
            .onDisappear { console.add("Banner disappear") }
    }
}

struct Detail: View {
    let console: Console
    var body: some View {
        Text("Detail screen")
            .navigationTitle("Detail")
            .onAppear { console.add("Detail appear") }
            .onDisappear { console.add("Detail disappear") }
    }
}

struct SheetPage: View {
    let console: Console
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        Button("Close") { dismiss() }
            .onAppear { console.add("Sheet appear") }
            .onDisappear { console.add("Sheet disappear") }
    }
}

struct ContentView: View {
    @State private var console = Console()
    @State private var showBanner = false
    @State private var showSheet = false

    var body: some View {
        NavigationStack {
            List {
                Section("Things to try") {
                    Toggle("Show banner", isOn: $showBanner)
                    if showBanner {
                        Banner(console: console)
                    }
                    ForEach(1...3, id: \.self) { n in
                        Text("Row \(n)")
                            .onAppear { console.add("Row \(n) appear") }
                    }
                    NavigationLink("Open detail") {
                        Detail(console: console)
                    }
                    Button("Show sheet") { showSheet = true }
                }
                Section("Log") {
                    ForEach(console.lines, id: \.self) { Text($0).font(.caption.monospaced()) }
                    Button("Clear", role: .destructive) { console.lines.removeAll() }
                }
            }
            .navigationTitle("Lifecycle")
            .onAppear { console.add("Root appear") }
            .onDisappear { console.add("Root disappear") }
            .sheet(isPresented: $showSheet) {
                SheetPage(console: console)
            }
        }
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why doesn't the root log disappear when the sheet opens?", "A sheet is presented over the root; the root stays in the hierarchy (you can still see its edge behind the card). A push replaces the visible screen in the stack, so the root does disappear."],
          ["Why log on screen instead of with `print`?", "Previews don't show the console reliably, and on-screen lines can be compared side by side with your prediction during the test."],
          ["Why is `onAppear` not the same as `init`?", "SwiftUI may create a view struct many times, and earlier than it is shown. `onAppear` runs when the view actually goes on screen, so do work there, not in `init`."],
        ] },
    ] },

  { id: "lab-lists", title: "List Labs", session: "s5",
    intro: "Three data-driven lists: adding items into sections, computed footers, and expandable rows controlled by your own bindings.",
    projects: [
      { id: "lab-grocery-planner", title: "Grocery Planner", level: "Lab", minutes: 30,
        goal: "Add items from a text field into the aisle chosen in a picker; ignore blank and duplicate names; show counts in each section footer.",
        concepts: ["List", "Section(header:footer:)", "ForEach over enum cases", "Identifiable struct", "onSubmit", "filter", "lowercased()"],
        steps: [
          "Define `enum Aisle: String, CaseIterable, Identifiable` (produce, dairy, bakery) with `var id: Self { self }`.",
          "Define `struct GroceryItem: Identifiable` with `id = UUID()`, `name` and `aisle`.",
          "Add a TextField with `.onSubmit(addItem)` and a Picker for the aisle in the first section.",
          "In `addItem()`, trim the name, return if it's empty or already in the list (ignoring case), append it and clear the field.",
          "Add one Section per aisle with the matching items and a footer with the count.",
        ],
        tests: [
          "Submitting an empty or spaces-only field adds nothing.",
          "Adding \"Milk\" then \"milk\" leaves one item.",
          "The field clears after each add, and the footer count updates.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

enum Aisle: String, CaseIterable, Identifiable {
    case produce, dairy, bakery
    var id: Self { self }
}

struct GroceryItem: Identifiable {
    let id = UUID()
    let name: String
    let aisle: Aisle
}

struct ContentView: View {
    @State private var items: [GroceryItem] = []
    @State private var draft = ""
    @State private var aisle: Aisle = .produce

    func addItem() {
        // TODO 1: trim, ignore blank and duplicates, append, clear draft
    }

    var body: some View {
        NavigationStack {
            List {
                Section("New item") {
                    TextField("Item name", text: $draft)
                        // TODO 2: onSubmit
                    // TODO 3: Picker over Aisle.allCases
                }
                // TODO 4: ForEach(Aisle.allCases) { aisle in Section { rows } header: {} footer: {} }
            }
            .navigationTitle("Groceries")
        }
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

enum Aisle: String, CaseIterable, Identifiable {
    case produce, dairy, bakery
    var id: Self { self }
}

struct GroceryItem: Identifiable {
    let id = UUID()
    let name: String
    let aisle: Aisle
}

struct ContentView: View {
    @State private var items: [GroceryItem] = []
    @State private var draft = ""
    @State private var aisle: Aisle = .produce

    func addItem() {
        let name = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty else { return }
        let exists = items.contains { $0.name.lowercased() == name.lowercased() }
        guard !exists else { return }
        items.append(GroceryItem(name: name, aisle: aisle))
        draft = ""
    }

    var body: some View {
        NavigationStack {
            List {
                Section("New item") {
                    TextField("Item name", text: $draft)
                        .submitLabel(.done)
                        .onSubmit(addItem)
                    Picker("Aisle", selection: $aisle) {
                        ForEach(Aisle.allCases) { a in
                            Text(a.rawValue.capitalized).tag(a)
                        }
                    }
                }
                ForEach(Aisle.allCases) { a in
                    let rows = items.filter { $0.aisle == a }
                    Section {
                        ForEach(rows) { item in
                            Text(item.name)
                        }
                    } header: {
                        Text(a.rawValue.capitalized)
                    } footer: {
                        Text(rows.count == 1 ? "1 item" : "\(rows.count) items")
                    }
                }
            }
            .navigationTitle("Groceries (\(items.count))")
        }
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why give each item a `UUID` instead of using the name as the id?", "Ids must stay stable and unique. A name could be edited later or (in another app) repeated; a UUID never changes for that item."],
          ["Why is the duplicate check in `addItem()` and not in the view?", "It is a rule about the data. Keeping it in one function means every way of adding an item obeys it."],
          ["Why is `let rows = ...` allowed inside `ForEach`'s closure?", "View builders accept local `let` declarations. It avoids filtering the array twice (rows and footer)."],
        ] },

      { id: "lab-course-catalogue", title: "Course Catalogue List", level: "Lab", minutes: 30,
        goal: "Grow a list in stages: static rows, then data-driven rows, then semester sections with a total-credits footer.",
        concepts: ["List", "Identifiable", "ForEach", "Section footer", "reduce", "specifier:", ".listStyle(.insetGrouped)", "filter"],
        steps: [
          "Stage 1: write three static `Text` rows in a `List` to see the default style.",
          "Stage 2: create `struct Course: Identifiable` (code, title, credits, rating, semester) and a `let` array of at least six courses.",
          "Show each course as a row: title and code on the left, credits and rating (one decimal) on the right.",
          "Stage 3: group by semester with one `Section` per semester.",
          "Add a footer with that semester's total credits using `reduce(0) { $0 + $1.credits }`.",
          "Apply `.listStyle(.insetGrouped)`.",
        ],
        tests: [
          "Each footer total matches your hand sum.",
          "A rating of 4.25 shows as 4.2 or 4.3 (check which, and why).",
          "Add a course to semester 2: only that section and its total change.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct Course: Identifiable {
    let id = UUID()
    let code: String
    let title: String
    let credits: Int
    let rating: Double
    let semester: Int
}

let catalogue: [Course] = [
    // TODO 1: at least six courses across semesters 1 and 2
    Course(code: "CS101", title: "Programming Basics", credits: 4, rating: 4.5, semester: 1),
]

struct ContentView: View {
    private let semesters = [1, 2]

    var body: some View {
        List {
            // Stage 1: replace these with data-driven rows
            Text("Course A")
            Text("Course B")
            Text("Course C")
            // TODO 2: one Section per semester, rows for its courses, footer with total credits
        }
        // TODO 3: inset grouped style
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct Course: Identifiable {
    let id = UUID()
    let code: String
    let title: String
    let credits: Int
    let rating: Double
    let semester: Int
}

let catalogue: [Course] = [
    Course(code: "CS101", title: "Programming Basics", credits: 4, rating: 4.5, semester: 1),
    Course(code: "MA101", title: "Calculus", credits: 4, rating: 3.8, semester: 1),
    Course(code: "PH101", title: "Physics", credits: 3, rating: 4.1, semester: 1),
    Course(code: "CS201", title: "Data Structures", credits: 4, rating: 4.7, semester: 2),
    Course(code: "CS202", title: "Mobile App Development", credits: 3, rating: 4.9, semester: 2),
    Course(code: "MA201", title: "Discrete Maths", credits: 3, rating: 3.6, semester: 2),
]

struct CourseRow: View {
    let course: Course

    var body: some View {
        HStack {
            VStack(alignment: .leading) {
                Text(course.title)
                    .font(.headline)
                Text(course.code)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            VStack(alignment: .trailing) {
                Text("\(course.credits) cr")
                Label("\(course.rating, specifier: "%.1f")", systemImage: "star.fill")
                    .font(.caption)
                    .foregroundStyle(.orange)
            }
        }
    }
}

struct ContentView: View {
    private let semesters = [1, 2]

    var body: some View {
        List {
            ForEach(semesters, id: \.self) { semester in
                let courses = catalogue.filter { $0.semester == semester }
                let total = courses.reduce(0) { $0 + $1.credits }
                Section {
                    ForEach(courses) { course in
                        CourseRow(course: course)
                    }
                } header: {
                    Text("Semester \(semester)")
                } footer: {
                    Text("Total credits: \(total)")
                }
            }
        }
        .listStyle(.insetGrouped)
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why is the total computed with `reduce` and not stored?", "It is derived from the courses. Storing it would mean updating it by hand whenever a course is added or removed."],
          ["Why does `ForEach(courses)` need no `id:`?", "`Course` conforms to `Identifiable`, so ForEach uses its `id` property."],
          ["Why move the row into `CourseRow`?", "The List body then reads as structure (sections of rows), and the row layout can be previewed and changed on its own."],
        ] },

      { id: "lab-syllabus-accordion", title: "Exam Syllabus Accordion", level: "Lab", minutes: 40,
        goal: "Each unit is a DisclosureGroup. A mode switch chooses between \"many open\" (a Set of ids) and \"one open\" (an optional id), both driven by custom bindings.",
        concepts: ["DisclosureGroup(isExpanded:)", "Binding(get:set:)", "Set<ID>", "Optional ID", "Picker .segmented", "toolbar", "disabled()"],
        steps: [
          "Create `struct SyllabusUnit: Identifiable` with `id: Int`, `title` and `topics: [String]`, and a `let` array of four units.",
          "Add `@State` for `mode` (an enum with `many` and `one`), `openSet: Set<Int>` and `openOne: Int?`.",
          "Write `func isOpen(_ id: Int) -> Binding<Bool>` using `Binding(get:set:)` that reads and writes the right state for the current mode.",
          "Build each row with `DisclosureGroup(isExpanded: isOpen(unit.id))`.",
          "Add Expand all (only in many mode) and Collapse all buttons to the toolbar.",
        ],
        tests: [
          "In one-open mode, opening unit B closes unit A.",
          "In many-open mode, several units stay open together.",
          "Expand all opens every unit; it is disabled in one-open mode.",
          "Replace the bindings with one shared `@State var open = false`: every row opens together. Explain why.",
        ],
        files: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct SyllabusUnit: Identifiable {
    let id: Int
    let title: String
    let topics: [String]
}

let syllabus: [SyllabusUnit] = [
    SyllabusUnit(id: 1, title: "Unit 1: Swift basics", topics: ["Optionals", "Structs and classes", "Closures"]),
    SyllabusUnit(id: 2, title: "Unit 2: Layout", topics: ["Stacks", "Frames", "Modifiers"]),
    SyllabusUnit(id: 3, title: "Unit 3: State", topics: ["@State", "@Binding", "@Observable"]),
    SyllabusUnit(id: 4, title: "Unit 4: Lists", topics: ["List and ForEach", "Sections", "DisclosureGroup"]),
]

enum OpenMode: String, CaseIterable {
    case many = "Many open"
    case one = "One open"
}

struct ContentView: View {
    @State private var mode: OpenMode = .many
    @State private var openSet: Set<Int> = []
    @State private var openOne: Int?

    func isOpen(_ id: Int) -> Binding<Bool> {
        // TODO 1: Binding(get: { ... }, set: { newValue in ... }) for both modes
        .constant(false)
    }

    var body: some View {
        NavigationStack {
            List {
                Picker("Mode", selection: $mode) {
                    ForEach(OpenMode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)

                ForEach(syllabus) { unit in
                    // TODO 2: DisclosureGroup(isExpanded: isOpen(unit.id)) with topic rows
                    Text(unit.title)
                }
            }
            .navigationTitle("Syllabus")
            // TODO 3: toolbar with Expand all and Collapse all
        }
    }
}

#Preview {
    ContentView()
}` }],
        solution: [{ name: "ContentView.swift", code: S`
import SwiftUI

struct SyllabusUnit: Identifiable {
    let id: Int
    let title: String
    let topics: [String]
}

let syllabus: [SyllabusUnit] = [
    SyllabusUnit(id: 1, title: "Unit 1: Swift basics", topics: ["Optionals", "Structs and classes", "Closures"]),
    SyllabusUnit(id: 2, title: "Unit 2: Layout", topics: ["Stacks", "Frames", "Modifiers"]),
    SyllabusUnit(id: 3, title: "Unit 3: State", topics: ["@State", "@Binding", "@Observable"]),
    SyllabusUnit(id: 4, title: "Unit 4: Lists", topics: ["List and ForEach", "Sections", "DisclosureGroup"]),
]

enum OpenMode: String, CaseIterable {
    case many = "Many open"
    case one = "One open"
}

struct ContentView: View {
    @State private var mode: OpenMode = .many
    @State private var openSet: Set<Int> = []
    @State private var openOne: Int?

    func isOpen(_ id: Int) -> Binding<Bool> {
        Binding(
            get: {
                mode == .many ? openSet.contains(id) : openOne == id
            },
            set: { newValue in
                switch mode {
                case .many:
                    if newValue { openSet.insert(id) } else { openSet.remove(id) }
                case .one:
                    openOne = newValue ? id : nil
                }
            }
        )
    }

    var body: some View {
        NavigationStack {
            List {
                Picker("Mode", selection: $mode) {
                    ForEach(OpenMode.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)

                ForEach(syllabus) { unit in
                    DisclosureGroup(isExpanded: isOpen(unit.id)) {
                        ForEach(unit.topics, id: \.self) { topic in
                            Label(topic, systemImage: "circle")
                        }
                    } label: {
                        Text(unit.title)
                            .font(.headline)
                    }
                }
            }
            .navigationTitle("Syllabus")
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button("Expand all") {
                        openSet = Set(syllabus.map(\.id))
                    }
                    .disabled(mode == .one)
                    Button("Collapse all") {
                        openSet = []
                        openOne = nil
                    }
                }
            }
        }
    }
}

#Preview {
    ContentView()
}` }],
        why: [
          ["Why does one shared `Bool` open every row?", "Every DisclosureGroup is bound to the same value, so opening one sets it to `true` for all of them. Each row needs its own answer to \"am I open?\", which is what the per-id binding gives."],
          ["Why does an optional id enforce \"one open\"?", "An `Int?` can hold at most one id. Opening B writes B's id, which automatically means A is no longer the open one."],
          ["Why build a `Binding(get:set:)` instead of storing a Bool per unit?", "The open state lives in one collection that is easy to reset (Collapse all) and to switch between modes. The custom binding just translates it into the `Bool` that DisclosureGroup expects."],
        ] },
    ] },
];
