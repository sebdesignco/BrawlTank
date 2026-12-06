import SwiftUI
import UIKit
import WebKit

/// Hostet das Spiel (Game/index.html aus dem App-Bundle) in einer WKWebView
/// und reicht Haptik-Wünsche des Spiels an die Taptic Engine weiter.
struct GameView: UIViewRepresentable {

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(context.coordinator, name: "haptic")

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.scrollView.backgroundColor = .black
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsLinkPreview = false
        #if DEBUG
        webView.isInspectable = true
        #endif

        if let index = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Game") {
            webView.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler {
        private let light = UIImpactFeedbackGenerator(style: .light)
        private let medium = UIImpactFeedbackGenerator(style: .medium)
        private let heavy = UIImpactFeedbackGenerator(style: .heavy)

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let kind = message.body as? String else { return }
            switch kind {
            case "heavy": heavy.impactOccurred()
            case "medium": medium.impactOccurred()
            default: light.impactOccurred()
            }
        }
    }
}
