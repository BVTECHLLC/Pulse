import XCTest
@testable import BVArcade

final class ArcadeTests: XCTestCase {
    func testCatalogAndFixedLocations() throws {
        XCTAssertEqual(Game.games.count, 34)
        XCTAssertEqual(Set(Game.games.map(\.id)).count, Game.games.count)
        XCTAssertEqual(Game.games.filter { $0.address == nil }.map(\.id), ["orbit-lock"])
        let excluded = Set(["slots", "holdem", "poker", "roulette", "plinko", "blackjack", "multiplayer"])
        for game in Game.games {
            XCTAssertFalse(excluded.contains(game.id))
            XCTAssertFalse(game.permits(nil))
            guard game.genre != .offline else { continue }
            let location = try XCTUnwrap(game.address)
            XCTAssertTrue(game.permits(location))
            XCTAssertEqual(location.scheme, "https")
            XCTAssertEqual(location.host, game.id == "kart" ? "portal.bvtech.org" : "bvtech.org")
            XCTAssertFalse(game.permits(URL(string: location.absoluteString + "?other=1")))
            XCTAssertFalse(game.permits(URL(string: "https://bvtech.org/arcade/slots/")))
            XCTAssertFalse(game.permits(URL(string: "https://bvtech.org.example.net/arcade/")))
            XCTAssertFalse(game.permits(URL(string: "file:///var/tmp/arcade")))
        }
    }

    func testEveryHintFinishesAndSavesRestore() {
        for stage in 1...1000 {
            var original = Orbit(stage: stage)
            XCTAssertFalse(original.solved)
            XCTAssertEqual(original.slots.count, stage < 5 ? 3 : 4)
            let limit = 4 * original.slots.count
            var count = 0
            while let move = original.hint, count < limit {
                original.turn(move)
                count += 1
                XCTAssertEqual(Orbit(save: original.save), original)
            }
            XCTAssertTrue(original.solved)
            XCTAssertNil(original.hint)
            let finished = original
            original.turn(1)
            XCTAssertEqual(original, finished)
            while !original.moves.isEmpty { original.undo() }
            XCTAssertEqual(original, Orbit(stage: stage))
        }
    }

    func testTurnAndUndoInBothDirections() {
        for stage in [1, 2, 5, 6, 999999] {
            let start = Orbit(stage: stage)
            for index in 0..<start.slots.count {
                for step in [-1, 1] {
                    var board = start
                    board.turn((index + 1) * step)
                    for i in board.slots.indices {
                        let delta = i == index ? step : (i == index + 1 ? step * board.direction : 0)
                        XCTAssertEqual(board.slots[i], (start.slots[i] + delta + 8) % 8)
                    }
                    board.undo()
                    XCTAssertEqual(board, start)
                }
            }
        }
    }

    func testInvalidInputAndBounds() {
        var board = Orbit(save: "bad")
        for move in [Int.min, -5, 0, 5, Int.max] { board.turn(move) }
        board.undo()
        XCTAssertEqual(board, Orbit())
        XCTAssertEqual(Orbit(stage: -1).stage, 1)
        XCTAssertEqual(Orbit(stage: Int.max).stage, 999999)
    }
}
