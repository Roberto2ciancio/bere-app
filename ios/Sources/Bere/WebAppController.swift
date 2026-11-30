import UIKit
import WebKit

/// Mostra Bere a schermo intero. I link verso altri siti si aprono in Safari; i file scaricati passano da «Condividi».
final class WebAppController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private let start = URL(string: Bundle.main.object(forInfoDictionaryKey: "BereURL") as! String)!
    private var webView: WKWebView!
    private var files: [ObjectIdentifier: URL] = [:]

    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.limitsNavigationsToAppBoundDomains = true
        config.allowsInlineMediaPlayback = true
        // L'app web si crede già installata: altrimenti spiegherebbe come aggiungerla alla Home da Safari.
        config.userContentController.addUserScript(WKUserScript(
            source: "Object.defineProperty(navigator, 'standalone', { get: () => true })",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.isOpaque = false
        webView.backgroundColor = .systemBackground
        view.backgroundColor = .systemBackground
        view.addSubview(webView)
        load()
    }

    private func load() { webView.load(URLRequest(url: start)) }

    private func isOurs(_ url: URL) -> Bool {
        if url.scheme == "blob" || url.scheme == "about" { return true }
        return url.scheme == "https" && url.host == start.host && url.path.hasPrefix("/bere-app")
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
