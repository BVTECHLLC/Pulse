import Foundation

enum Genre: String, CaseIterable {
    case offline = "Offline", learn = "Learn", puzzle = "Puzzle", action = "Action"
}

struct Game: Identifiable, Hashable {
    let id: String
    let title: String
    let genre: Genre
    let symbol: String

    private init(_ id: String, _ title: String, _ genre: Genre, _ symbol: String) {
        self.id = id
        self.title = title
        self.genre = genre
        self.symbol = symbol
    }

    var address: URL? {
        if genre == .offline { return nil }
        if id == "kart" { return URL(string: "https://portal.bvtech.org/kart/") }
        return URL(string: "https://bvtech.org/arcade/\(id)/")
    }

    func permits(_ url: URL?) -> Bool {
        guard let address, let url else { return false }
        return address.absoluteString == url.absoluteString
    }

    static let games: [Game] = [
        Game("orbit-lock", "Orbit Lock", .offline, "scope"),
        Game("kart", "Volt Rush", .action, "flag.checkered"),
        Game("rover-logic", "Rover Logic", .learn, "cpu"),
        Game("starfall", "Starfall Rescue", .puzzle, "star.fill"),
        Game("orbit-weave", "Orbit Weave", .puzzle, "circle.hexagongrid.fill"),
        Game("bit-harbor", "Bit Harbor", .learn, "ferry.fill"),
        Game("fiber-grove", "Fiber Grove", .learn, "leaf.fill"),
        Game("atlas-dash", "Atlas Dash", .learn, "globe.americas.fill"),
        Game("tidal-courier", "Tidal Courier", .learn, "water.waves"),
        Game("lantern-house", "Lantern House", .puzzle, "house.fill"),
        Game("rune-caravan", "Rune Caravan", .puzzle, "diamond.fill"),
        Game("bloom-bakery", "Bloom Bakery", .puzzle, "birthday.cake.fill"),
        Game("cliffside", "Cliffside", .action, "mountain.2.fill"),
        Game("moonwake", "Moonwake", .action, "sailboat.fill"),
        Game("star-choir", "Star Choir", .action, "star.circle.fill"),
        Game("echo-beat", "Echo Beat", .action, "music.note"),
        Game("neon-breach", "Neon Breach", .action, "bolt.circle.fill"),
        Game("connect4", "Volt Connect 4", .puzzle, "circle.grid.3x3.fill"),
        Game("2048", "2048 Volt", .puzzle, "square.grid.2x2.fill"),
        Game("match", "Volt Match", .puzzle, "rectangle.on.rectangle"),
        Game("minesweeper", "Volt Mines", .puzzle, "flag.fill"),
        Game("simon", "Volt Memory", .puzzle, "brain.head.profile"),
        Game("skywire", "Skywire", .action, "bolt.fill"),
        Game("frostline", "Frostline", .action, "snowflake"),
        Game("prism-rally", "Prism Rally", .action, "steeringwheel"),
        Game("reef-wardens", "Reef Wardens", .action, "fish.fill"),
        Game("mosslight", "Mosslight", .action, "sparkles"),
        Game("snake", "Neon Snake", .action, "waveform.path"),
        Game("pong", "Volt Pong", .action, "circle.lefthalf.filled"),
        Game("breakout", "Brick Volt", .action, "square.grid.3x3.fill"),
        Game("flappy", "Flappy Volt", .action, "bird.fill"),
        Game("rocks", "Volt Rocks", .action, "moon.stars.fill"),
        Game("tetris", "Volt Blocks", .action, "square.stack.3d.up.fill"),
        Game("invaders", "Volt Invaders", .action, "shield.fill")
    ]
}
