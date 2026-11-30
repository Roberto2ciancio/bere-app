import UniformTypeIdentifiers
import WebKit

/// Serve l'app di prova inclusa nell'IPA (cartella web) a bere-local://localhost/bere-app/dev/.
final class LocalSite: NSObject, WKURLSchemeHandler {
    static let scheme = "bere-local"
    private let root = Bundle.main.bundleURL.appendingPathComponent("web").standardizedFileURL

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let prefix = "/bere-app/dev/"
        guard let url = task.request.url, url.path.hasPrefix("/bere-app/dev") else {
            return task.didFailWithError(URLError(.fileDoesNotExist))
        }
        let path = url.path.hasPrefix(prefix) ? String(url.path.dropFirst(prefix.count)) : ""
        var file = root.appendingPathComponent(path).standardizedFileURL
        // Le pagine dell'app (senza estensione) sono tutte index.html.
        if file.pathExtension.isEmpty { file = root.appendingPathComponent("index.html") }
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            return task.didFailWithError(URLError(.fileDoesNotExist))
        }
        let type = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": type.hasPrefix("text/") ? type + "; charset=utf-8" : type,
            "Content-Length": String(data.count),
            "Cache-Control": "no-store",
        ])!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
