import Foundation

// A move rotates the chosen orbit and the next smaller one. The outermost
// unaligned orbit can always be solved without disturbing the larger rings.
struct Orbit: Equatable {
    let stage: Int
    private(set) var slots: [Int]
    private(set) var moves: [Int] = []

    init(stage: Int = 1) {
        let level = min(999_999, max(1, stage))
        self.stage = level
        var seed = UInt64(level)
        slots = (0..<(level < 5 ? 3 : 4)).map { _ in
            seed = seed &* 6364136223846793005 &+ 1442695040888963407
            return Int(seed >> 61)
        }
        if solved { slots[0] = 1 }
    }

    var solved: Bool { slots.allSatisfy { $0 == 0 } }
    var direction: Int { stage.isMultiple(of: 2) ? -1 : 1 }

    // A signed one-based index encodes the ring and turn direction.
    var hint: Int? {
        guard let i = slots.firstIndex(where: { $0 != 0 }) else { return nil }
        return (i + 1) * (slots[i] > 4 ? 1 : -1)
    }

    private mutating func rotate(_ move: Int) {
        let i = abs(move) - 1
        let step = move.signum()
        slots[i] = (slots[i] + 8 + step) % 8
        if i + 1 < slots.count {
            slots[i + 1] = (slots[i + 1] + 8 + direction * step) % 8
        }
    }

    mutating func turn(_ move: Int) {
        guard !solved, move != 0, (-slots.count...slots.count).contains(move) else { return }
        rotate(move)
        moves.append(move)
    }

    mutating func undo() {
        if let last = moves.popLast() { rotate(-last) }
    }

    var save: String { ([stage] + moves).map { String($0) }.joined(separator: ",") }

    init(save: String) {
        let values = save.split(separator: ",").compactMap { Int($0) }
        self.init(stage: values.first ?? 1)
        for move in values.dropFirst() { turn(move) }
    }
}
