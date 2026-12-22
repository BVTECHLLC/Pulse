import SwiftUI

struct OrbitView: View {
    @AppStorage("orbit.save") private var save = ""
    @State private var orbit = Orbit()
    @State private var hint: Int?
    @Environment(\.accessibilityReduceMotion) private var reduced
    @Environment(\.dynamicTypeSize) private var typeSize
    private let colors: [Color] = [.mint, .yellow, .cyan, .pink]

    var body: some View {
        GeometryReader { box in
            let wide = box.size.width >= 600 && !typeSize.isAccessibilitySize
            let layout = wide ? AnyLayout(HStackLayout(spacing: 20)) : AnyLayout(VStackLayout(spacing: 12))
            ScrollView {
                layout {
                    wheel.frame(maxWidth: wide ? min(box.size.width * 0.45, max(200, box.size.height - 44)) : 330)
                    controls
                }
                .padding().frame(maxWidth: 1040)
                .frame(maxWidth: .infinity, minHeight: box.size.height)
            }
        }
        .background(NightSky())
        .onAppear { orbit = Orbit(save: save) }
        .onChange(of: orbit) { state in save = state.save; hint = nil }
    }

    private var wheel: some View {
        GeometryReader { box in
            let side = box.size.width
            ZStack {
                Circle().fill(.black.opacity(0.25))
                ForEach(0..<8, id: \.self) { tick in
                    Capsule().fill(tick == 0 ? Color.white : .white.opacity(0.23))
                        .frame(width: tick == 0 ? 5 : 3, height: side * 0.05)
                        .offset(y: -side * 0.47)
                        .rotationEffect(.degrees(Double(tick) * 45))
                }
                ForEach(orbit.slots.indices, id: \.self) { i in
                    ring(i, radius: side * (0.4 - CGFloat(i) * 0.095))
                }
                Image(systemName: orbit.solved ? "lock.open.fill" : "lock.fill")
                    .foregroundColor(orbit.solved ? .mint : .secondary)
            }
            .frame(width: side, height: side)
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }

    private func ring(_ i: Int, radius: CGFloat) -> some View {
        let color = colors[i]
        return ZStack {
            Circle().stroke(color.opacity(0.34), lineWidth: 2)
            Circle().fill(color)
                .frame(width: 19, height: 19)
                .overlay(Text("\(i + 1)").font(.caption2.bold()).foregroundColor(.black))
                .shadow(color: color, radius: orbit.slots[i] == 0 ? 9 : 3)
                .offset(y: -radius)
                .rotationEffect(.degrees(Double(orbit.slots[i]) * 45))
                .animation(reduced ? nil : .easeOut(duration: 0.19), value: orbit.slots[i])
        }
        .frame(width: radius * 2, height: radius * 2)
    }

    private var controls: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Stage \(orbit.stage)  ·  \(orbit.moves.count) moves")
                .font(.title3.bold().monospacedDigit())
            if orbit.solved {
                Label("Orbits aligned", systemImage: "sparkles").foregroundColor(.mint)
                Button("Next stage") {
                    orbit = Orbit(stage: orbit.stage == 999_999 ? 1 : orbit.stage + 1)
                }
                .buttonStyle(.borderedProminent).controlSize(.large)
            } else {
                Text("Line up every moon at the top. Turning a ring moves the next smaller ring \(orbit.direction == 1 ? "with it" : "in reverse").")
                    .foregroundStyle(.secondary).font(.callout)
                ForEach(orbit.slots.indices, id: \.self) { i in
                    HStack {
                        Text("Ring \(i + 1)").foregroundColor(colors[i]).bold()
                        if orbit.slots[i] == 0 { Image(systemName: "checkmark") }
                        Spacer()
                        turnButton(-(i + 1))
                        turnButton(i + 1)
                    }
                }
                if let hint {
                    Text("Try ring \(abs(hint)) \(hint > 0 ? "clockwise" : "counterclockwise").")
                        .foregroundColor(.yellow)
                }
            }
            HStack {
                Button("Undo") { orbit.undo() }.disabled(orbit.moves.isEmpty)
                Button("Reset") { orbit = Orbit(stage: orbit.stage); hint = nil }
                Button("Hint") { hint = orbit.hint }.disabled(orbit.solved)
            }
            .buttonStyle(.bordered)
            .controlSize(.large)
        }
        .frame(maxWidth: 480, alignment: .leading)
    }

    private func turnButton(_ move: Int) -> some View {
        let slot = orbit.slots[abs(move) - 1]
        return Button { orbit.turn(move) } label: {
            Image(systemName: move > 0 ? "arrow.clockwise" : "arrow.counterclockwise")
                .frame(width: 52, height: 44)
                .background(hint == move ? Color.yellow.opacity(0.28) : .white.opacity(0.09),
                            in: RoundedRectangle(cornerRadius: 13))
        }
        .accessibilityLabel("Turn ring \(abs(move)) \(move > 0 ? "clockwise" : "counterclockwise")")
        .accessibilityValue(slot == 0 ? "Aligned" : "\(slot) clockwise steps from the top")
    }
}
