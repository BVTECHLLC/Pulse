import SwiftUI
import WebKit

struct WebGame: View {
    let game: Game
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @State private var loading = true
    @State private var suspended = false
    @State private var failure: String?
    @State private var session = UUID()
    @State private var confirmReload = false

    var body: some View {
        ZStack {
            NightSky()
            if let failure {
                VStack(spacing: 18) {
                    Image(systemName: "wifi.exclamationmark").font(.largeTitle)
                    Text(failure).multilineTextAlignment(.center)
                    Button("Try again", action: restart).buttonStyle(.borderedProminent)
                    Button("Back to games") { dismiss() }
                    Text("Orbit Lock works offline.").foregroundStyle(.secondary)
                }.padding()
            } else {
                GamePage(game: game, suspended: suspended || phase != .active,
                         loading: $loading, failure: $failure, home: { dismiss() })
                    .id(session)
                    .allowsHitTesting(!suspended)
                    .accessibilityHidden(suspended)
                if loading {
                    ProgressView("Opening \(game.title)").padding(24)
                        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 18))
                }
                if suspended || phase != .active {
                    NightSky()
                    VStack(spacing: 16) {
                        Text("Welcome back").font(.title.bold())
                        Text("Online games may have continued.").foregroundStyle(.secondary)
                        Button("Return to game") { suspended = false }
                            .buttonStyle(.borderedProminent)
                    }
                }
            }
        }
        .onChange(of: phase) { if $0 != .active { suspended = true } }
        .toolbar {
            Button { confirmReload = true } label: { Image(systemName: "arrow.clockwise") }
                .accessibilityLabel("Reload game")
        }
        .confirmationDialog("Reloading may discard this round.", isPresented: $confirmReload, titleVisibility: .visible) {
            Button("Reload game", role: .destructive, action: restart)
        }
    }

    private func restart() {
        loading = true
        failure = nil
        suspended = false
        session = UUID()
    }
}

private struct GamePage: UIViewRepresentable {
    let game: Game
    let suspended: Bool
    @Binding var loading: Bool
    @Binding var failure: String?
    let home: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.limitsNavigationsToAppBoundDomains = true
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = .all
        let page = WKWebView(frame: .zero, configuration: config)
        page.isOpaque = false
        page.allowsLinkPreview = false
        page.navigationDelegate = context.coordinator
        context.coordinator.open(page)
        return page
    }

    func updateUIView(_ page: WKWebView, context: Context) {
        if context.coordinator.muted != suspended {
            context.coordinator.muted = suspended
            page.setAllMediaPlaybackSuspended(suspended, completionHandler: nil)
        }
    }

    static func dismantleUIView(_ page: WKWebView, coordinator: Coordinator) {
        coordinator.detached = true
        page.navigationDelegate = nil
        page.stopLoading()
        page.setAllMediaPlaybackSuspended(true, completionHandler: nil)
    }

    // Closed list of game documents and first-party resources. No browser,
    // native script bridge, client-supplied URLs or popup windows.
    final class Coordinator: NSObject, WKNavigationDelegate {
        let parent: GamePage
        var detached = false
        var muted = false

        init(_ parent: GamePage) { self.parent = parent }

        func open(_ page: WKWebView) {
            guard let url = parent.game.address else { return }
            let id = parent.game.id
            // Use one filter per resource to stay within WebKit's URL filter syntax.
            var allowed = [String]()
            if id == "kart" {
                allowed = ["^https://portal[.]bvtech[.]org/kart/", "^wss://portal[.]bvtech[.]org/kart/ws$"]
            } else {
                let site = "^https://bvtech[.]org"
                allowed = [
                    site + "/arcade/\(id)/",
                    site + "/arcade/art/",
                    site + "/assets/css/bv-mobile[.]css",
                    site + "/assets/css/sections-v1[.]css",
                    site + "/api/arcade/mp/stats/beat$",
                    site + "/api/arcade/mp/stats/overview[?]game=" + id + "$"
                ]
                for script in ["arcade", "arcade-live", "arcade-audio", "action", "brain"] {
                    allowed.append(site + "/arcade/\(script)[.]js")
                }
                for sheet in ["arcade", "action", "brain", "field-v1", "field-cards-v1"] {
                    allowed.append(site + "/arcade/\(sheet)[.]css")
                }
                if id == "connect4" {
                    allowed += [site + "/arcade/mp[.]js", site + "/arcade/profanity[.]js"]
                }
                if id == "neon-breach" { allowed.append(site + "/api/arcade/mp/neon/today") }
            }
            func rule(_ filter: String, _ action: String) -> [String: [String: String]] {
                ["trigger": ["url-filter": filter], "action": ["type": action]]
            }
            let rules = [rule(".*", "block")] + allowed.map { rule($0, "ignore-previous-rules") }
            guard let data = try? JSONSerialization.data(withJSONObject: rules),
                  let source = String(data: data, encoding: .utf8) else {
                DispatchQueue.main.async { [weak self] in self?.fail() }
                return
            }
            WKContentRuleListStore.default().compileContentRuleList(
                forIdentifier: "BVGame-\(id)", encodedContentRuleList: source
            ) { [weak self, weak page] list, _ in
                guard let self, !self.detached, let page else { return }
                guard let list else { self.fail(); return }
                page.configuration.userContentController.add(list)
                page.load(URLRequest(url: url, timeoutInterval: 25))
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let sameGame = parent.game.permits(action.request.url)
            if sameGame && action.targetFrame?.isMainFrame == true &&
                action.request.httpMethod == "GET" && !action.shouldPerformDownload {
                decisionHandler(.allow)
            } else {
                decisionHandler(.cancel)
                if action.navigationType == .linkActivated,
                   (action.request.url?.absoluteString.hasPrefix("https://bvtech.org/arcade/") == true ||
                    action.request.url?.absoluteString.hasPrefix("https://arcade.bvtech.org/") == true) {
                    parent.home()
                }
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                     decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
            guard response.isForMainFrame, response.canShowMIMEType,
                  parent.game.permits(response.response.url),
                  let http = response.response as? HTTPURLResponse, (200..<300).contains(http.statusCode)
            else { decisionHandler(.cancel); fail(); return }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            if !detached { parent.loading = false }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { fail() }
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { fail() }
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { fail() }

        private func fail() {
            if !detached { parent.failure = "The game couldn’t open. Check your connection and try again." }
        }
    }
}
