import UIKit
import WebKit

/// Mostra Bere a schermo intero. I link verso altri siti si aprono in Safari; i file scaricati passano da «Condividi».
final class WebAppController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandlerWithReply {
    private let start = URL(string: Bundle.main.object(forInfoDictionaryKey: "BereURL") as! String)!
    private var webView: WKWebView!
    private var files: [ObjectIdentifier: URL] = [:]

    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        // L'app di prova inclusa non ha un dominio: il limite vale solo per quella pubblicata.
        config.limitsNavigationsToAppBoundDomains = start.scheme == "https"
        config.setURLSchemeHandler(LocalSite(), forURLScheme: LocalSite.scheme)
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "bere")
        config.allowsInlineMediaPlayback = true
        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.isOpaque = false
        webView.backgroundColor = .systemBackground
        view.backgroundColor = .systemBackground
        view.addSubview(webView)
        Reminders.shared.onChange = { [weak self] in self?.refreshState() }
        NotificationCenter.default.addObserver(
            forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.refreshState() }
        load()
    }

    /// La pagina parte sapendo già se le notifiche sono permesse.
    private func load() {
        Reminders.shared.state { [weak self] state in
            guard let self else { return }
            self.setScripts(state)
            self.webView.load(URLRequest(url: self.start))
        }
    }

    private func json(_ state: [String: Any]) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: state) else { return "null" }
        return String(decoding: data, as: UTF8.self)
    }

    private func setScripts(_ state: [String: Any]) {
        let content = webView.configuration.userContentController
        content.removeAllUserScripts()
        // standalone: l'app web si crede già installata, altrimenti spiegherebbe come aggiungerla alla Home da Safari.
        // randomUUID: manca nelle pagine servite dall'app stessa.
        content.addUserScript(WKUserScript(source: """
        Object.defineProperty(navigator, 'standalone', { get: () => true });
        window.bereNative = \(json(state));
        if (!crypto.randomUUID) crypto.randomUUID = () => {
          const b = crypto.getRandomValues(new Uint8Array(16));
          b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
          const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
          return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
        };
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    private func refreshState() {
        Reminders.shared.state { [weak self] state in
            guard let self else { return }
            self.setScripts(state)
            self.webView.evaluateJavaScript("window.bereNative = \(self.json(state)); window.dispatchEvent(new Event('bere:native')); 0")
        }
    }

    // MARK: Messaggi dalla pagina (src/native/bridge.ts)

    func userContentController(
        _ controller: WKUserContentController,
        didReceive message: WKScriptMessage,
        replyHandler reply: @escaping (Any?, String?) -> Void
    ) {
        guard message.frameInfo.isMainFrame, let page = message.frameInfo.request.url, isOurs(page),
              let body = message.body as? [String: Any], let type = body["type"] as? String
        else { return reply(nil, "rifiutato") }
        let reminders = Reminders.shared
        switch type {
        case "request":
            reminders.request { reply($0, nil) }
        case "headphones":
            reminders.setHeadphones(body["on"] as? Bool ?? false)
            reminders.state { reply($0, nil) }
        case "plan":
            guard let value = body["plan"], JSONSerialization.isValidJSONObject(value),
                  let data = try? JSONSerialization.data(withJSONObject: value),
                  let plan = try? JSONDecoder().decode(Plan.self, from: data)
            else { return reply(nil, "piano non valido") }
            reminders.apply(plan) { $0 ? reply(true, nil) : reply(nil, "non programmate") }
        case "clear":
            reminders.clear()
            reply(true, nil)
        case "test":
            reminders.test { $0 ? reply(true, nil) : reply(nil, "non inviata") }
        case "drinks":
            reply(reminders.drinks.map { ["id": $0.id, "userId": $0.userId, "at": $0.at, "ml": $0.ml.map { $0 as Any } ?? NSNull()] as [String: Any] }, nil)
        case "ack":
            let ids = Set(body["ids"] as? [String] ?? [])
            reminders.drinks.removeAll { ids.contains($0.id) }
            reply(true, nil)
        default:
            reply(nil, "sconosciuto")
        }
    }

    private func isOurs(_ url: URL) -> Bool {
        if url.scheme == "blob" || url.scheme == "about" { return true }
        return url.scheme == start.scheme && url.host == start.host && url.path.hasPrefix("/bere-app")
    }

    // MARK: Navigazione

    func webView(
        _ webView: WKWebView,
        decidePolicyFor action: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if action.shouldPerformDownload { return decisionHandler(.download) }
        // I riquadri interni (iframe) non aprono Safari.
        if isOurs(url) || action.targetFrame?.isMainFrame == false { return decisionHandler(.allow) }
        if ["https", "mailto", "tel"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }
        decisionHandler(.cancel)
    }

    /// target="_blank": stessa finestra se è Bere, altrimenti Safari.
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for action: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = action.request.url {
            if isOurs(url) { webView.load(action.request) } else if url.scheme == "https" { UIApplication.shared.open(url) }
        }
        return nil
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let code = (error as NSError).code
        // 102: la navigazione è diventata un download o è andata in Safari.
        if code == NSURLErrorCancelled || code == 102 { return }
        let alert = UIAlertController(
            title: "Bere non si apre",
            message: "Controlla la connessione e riprova.",
            preferredStyle: .alert
        )
        alert.addAction(UIAlertAction(title: "Riprova", style: .default) { [weak self] _ in self?.load() })
        present(alert, animated: true)
    }

    /// iOS può chiudere la pagina per liberare memoria: si riapre da sola.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }

    // MARK: Download (backup e CSV)

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(
        _ download: WKDownload,
        decideDestinationUsing response: URLResponse,
        suggestedFilename: String,
        completionHandler: @escaping (URL?) -> Void
    ) {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let file = folder.appendingPathComponent(suggestedFilename)
        files[ObjectIdentifier(download)] = file
        completionHandler(file)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let file = files.removeValue(forKey: ObjectIdentifier(download)) else { return }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        // Su iPad il foglio ha bisogno di un punto da cui partire.
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        present(sheet, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        files.removeValue(forKey: ObjectIdentifier(download))
    }
}
