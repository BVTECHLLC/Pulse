import SwiftUI

@main
struct Arcade: App {
    var body: some Scene {
        WindowGroup {
            LibraryView()
                .preferredColorScheme(.dark)
                .tint(.mint)
        }
    }
}

extension Genre {
    var color: Color {
        switch self {
        case .offline: return .mint
        case .action: return .pink
        case .learn: return .cyan
        case .puzzle: return .purple
        }
    }
}

struct NightSky: View {
    var body: some View {
        LinearGradient(colors: [Color(red: 0.055, green: 0.12, blue: 0.23),
                                Color(red: 0.03, green: 0.035, blue: 0.09)],
                       startPoint: .topLeading, endPoint: .bottomTrailing)
            .ignoresSafeArea()
    }
}

struct LibraryView: View {
    @AppStorage("saved.games") private var saved = ""
    @State private var filter = "All"
    @State private var search = ""
    @Environment(\.dynamicTypeSize) private var size

    private var favorites: Set<String> {
        Set(saved.split(separator: ",").map(String.init))
    }

    private var visible: [Game] {
        Game.games.filter { game in
            let matches = filter == "All" || filter == game.genre.rawValue ||
                (filter == "Favorites" && favorites.contains(game.id))
            return matches && (search.isEmpty || game.title.localizedCaseInsensitiveContains(search))
        }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack {
                            ForEach(["All", "Favorites"] + Genre.allCases.map(\.rawValue), id: \.self) { name in
                                Button(name) { filter = name }
                                    .font(.subheadline.bold())
                                    .padding(.horizontal, 15)
                                    .frame(minHeight: 44)
                                    .background(filter == name ? Color.mint : .white.opacity(0.09), in: Capsule())
                                    .foregroundColor(filter == name ? .black : .white)
                                    .accessibilityAddTraits(filter == name ? .isSelected : [])
                            }
                        }
                    }
                    if visible.isEmpty {
                        Text(filter == "Favorites" && search.isEmpty
                             ? "Tap a heart beside any game to save it here."
                             : "No matching games. Try another category or title.")
                            .foregroundStyle(.secondary)
                    }
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: size.isAccessibilitySize ? 280 : 248), spacing: 12)], spacing: 12) {
                        ForEach(visible) { game in
                            card(game)
                        }
                    }
                }
                .padding()
                .frame(maxWidth: 1150)
                .frame(maxWidth: .infinity)
            }
            .background(NightSky())
            .navigationTitle("BVTech Arcade")
            .searchable(text: $search, prompt: "Find a game")
            .navigationDestination(for: Game.self) { game in
                Group {
                    if game.genre == .offline { OrbitView() }
                    else { WebGame(game: game) }
                }
                .navigationTitle(game.title)
                .navigationBarTitleDisplayMode(.inline)
            }
        }
    }

    private func card(_ game: Game) -> some View {
        let color = game.genre.color
        let selected = favorites.contains(game.id)
        return HStack(spacing: 2) {
            NavigationLink(value: game) {
                VStack(alignment: .leading, spacing: 10) {
                    Image(systemName: game.symbol)
                        .font(.title2.bold()).foregroundColor(color)
                        .frame(width: 48, height: 48)
                        .background(color.opacity(0.16), in: Circle())
                        .accessibilityHidden(true)
                    Text(game.title).font(.title3.bold()).foregroundColor(.white)
                    Text(game.genre == .offline ? "Play offline" : "\(game.genre.rawValue) · Online")
                        .font(.subheadline).foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(16)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            Button {
                var updated = favorites
                if selected { updated.remove(game.id) } else { updated.insert(game.id) }
                saved = updated.sorted().joined(separator: ",")
            } label: {
                Image(systemName: selected ? "heart.fill" : "heart")
                    .font(.title3).foregroundColor(selected ? .pink : .secondary)
                    .frame(width: 48, height: 52)
                    .contentShape(Rectangle())
            }
            .padding(.trailing, 5)
            .accessibilityLabel(selected ? "Remove \(game.title) from favorites" : "Add \(game.title) to favorites")
        }
        .background(LinearGradient(colors: [color.opacity(0.18), .white.opacity(0.04)],
                                   startPoint: .topLeading, endPoint: .bottomTrailing),
                    in: RoundedRectangle(cornerRadius: 22))
        .overlay(RoundedRectangle(cornerRadius: 22).stroke(color.opacity(0.24)))
    }
}
