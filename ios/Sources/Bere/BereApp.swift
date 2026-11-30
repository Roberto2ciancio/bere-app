import SwiftUI

@main
struct BereApp: App {
    var body: some Scene {
        WindowGroup {
            WebAppView().ignoresSafeArea()
        }
    }
}

struct WebAppView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WebAppController { WebAppController() }
    func updateUIViewController(_ controller: WebAppController, context: Context) {}
}
