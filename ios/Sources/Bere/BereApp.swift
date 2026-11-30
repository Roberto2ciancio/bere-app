import SwiftUI

final class AppDelegate: NSObject, UIApplicationDelegate {
    // Prima di ogni altra cosa: iOS può aprire l'app in background solo per il pulsante di una notifica.
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        Reminders.shared.start()
        return true
    }
}

@main
struct BereApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate

    var body: some Scene {
        WindowGroup {
            WebAppView().ignoresSafeArea().onOpenURL { Reminders.shared.open($0) }
        }
    }
}

struct WebAppView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WebAppController { WebAppController() }
    func updateUIViewController(_ controller: WebAppController, context: Context) {}
}
