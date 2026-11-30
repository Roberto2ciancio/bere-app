import UIKit
import UserNotifications

/// Una bevuta segnata fuori dall'app web: resta qui finché la pagina non conferma di averla presa.
struct PendingDrink: Codable {
    let id: String
    let userId: String
    let at: Double
    let ml: Int?
}

struct Plan: Codable {
    struct Amount: Codable {
        let ml: Int?
        let title: String
    }
    struct Reminder: Codable {
        let id: String
        let at: Double
        let title: String
        let body: String
        let kind: String
        let skipAtGoal: Bool
    }
    let userId: String
    let drinkMl: Int
    var remainingMl: Double
    let date: String
    let amounts: [Amount]
    let reminders: [Reminder]
}

/// Programma le notifiche calcolate dall'app web e gestisce i loro pulsanti (anche da Apple Watch). Si usa dal main thread.
final class Reminders: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Reminders()
    static let maxSnoozes = 3

    private let center = UNUserNotificationCenter.current()
    private let defaults = UserDefaults.standard
    private let headphones = Headphones()
    /// La pagina va avvisata: ci sono bevute nuove o è cambiato un permesso.
    var onChange: (() -> Void)?

    private var plan: Plan? {
        get { defaults.data(forKey: "plan").flatMap { try? JSONDecoder().decode(Plan.self, from: $0) } }
        set { defaults.set(newValue.flatMap { try? JSONEncoder().encode($0) }, forKey: "plan") }
    }

    var drinks: [PendingDrink] {
        get { defaults.data(forKey: "drinks").flatMap { try? JSONDecoder().decode([PendingDrink].self, from: $0) } ?? [] }
        set { defaults.set(try? JSONEncoder().encode(newValue), forKey: "drinks") }
    }

    func start() {
        center.delegate = self
        registerCategories(plan?.amounts ?? [])
    }

    // MARK: Stato e permesso

    func state(_ done: @escaping ([String: Any]) -> Void) {
        center.getNotificationSettings { settings in
            let permission: String
            switch settings.authorizationStatus {
            case .notDetermined: permission = "prompt"
            case .denied: permission = "denied"
            default: permission = "granted"
            }
            DispatchQueue.main.async {
                done(["permission": permission, "headphones": self.headphonesOn])
            }
        }
    }

    func request(_ done: @escaping ([String: Any]) -> Void) {
        center.requestAuthorization(options: [.alert, .sound]) { _, _ in
            self.state(done)
        }
    }

    private var headphonesOn: Bool { defaults.bool(forKey: "headphones") && headphones.allowed }

    func setHeadphones(_ on: Bool) {
        defaults.set(on, forKey: "headphones")
        if on { headphones.askPermission() }
    }

    // MARK: Piano

    func apply(_ new: Plan, done: @escaping (Bool) -> Void) {
        plan = new
        registerCategories(new.amounts)
        center.getPendingNotificationRequests { requests in
            DispatchQueue.main.async {
                // Intanto si può essere usciti dal profilo: un piano cancellato non deve tornare.
                guard self.plan?.userId == new.userId else { return done(false) }
                // I «Tra 15 min» già chiesti restano.
                let old = requests.map(\.identifier).filter { $0.hasPrefix("plan-") }
                self.center.removePendingNotificationRequests(withIdentifiers: old)
                let group = DispatchGroup()
                var failed = false
                for item in new.reminders {
                    let content = UNMutableNotificationContent()
                    content.title = item.title
                    content.body = item.body
                    content.sound = .default
                    if item.kind == "drink" { content.categoryIdentifier = "drink" }
                    content.userInfo = ["userId": new.userId, "skip": item.skipAtGoal, "snoozes": 0, "kind": item.kind]
                    let seconds = item.at / 1000 - Date().timeIntervalSince1970
                    guard seconds > 0 else { continue }
                    group.enter()
                    self.add(id: "plan-" + item.id, content, after: seconds) { ok in
                        if !ok { failed = true }
                        group.leave()
                    }
                }
                group.notify(queue: .main) { done(!failed) }
            }
        }
    }

    func clear() {
        plan = nil
        center.removeAllPendingNotificationRequests()
        center.removeAllDeliveredNotifications()
    }

    func test(_ done: @escaping (Bool) -> Void) {
        let content = UNMutableNotificationContent()
        content.title = "Notifica di prova"
        content.body = "I promemoria di Bere funzionano."
        content.sound = .default
        content.userInfo = ["kind": "test"]
        // Qualche secondo per bloccare l'iPhone e vederla sul Watch.
        add(id: "test", content, after: 8, done)
    }

    private func add(id: String, _ content: UNNotificationContent, after seconds: Double, _ done: @escaping (Bool) -> Void) {
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, seconds), repeats: false)
        center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger)) { error in
            DispatchQueue.main.async { done(error == nil) }
        }
    }

    private func registerCategories(_ amounts: [Plan.Amount]) {
        let known = amounts.isEmpty ? [Plan.Amount(ml: nil, title: "Bevuto ✓")] : amounts
        let drink = known.map { UNNotificationAction(identifier: "drink:\($0.ml ?? 0)", title: $0.title) }
        let snooze = UNNotificationAction(identifier: "snooze", title: "Tra 15 min")
        center.setNotificationCategories([
            UNNotificationCategory(identifier: "drink", actions: drink + [snooze], intentIdentifiers: []),
            UNNotificationCategory(identifier: "drink-last", actions: drink, intentIdentifiers: []),
        ])
    }

    // MARK: Bevute

    func addDrink(userId: String, ml: Int?) {
        drinks.append(PendingDrink(id: UUID().uuidString.lowercased(), userId: userId, at: (Date().timeIntervalSince1970 * 1000).rounded(), ml: ml))
        if var current = plan, current.userId == userId, current.date == Self.today() {
            current.remainingMl -= Double(ml ?? current.drinkMl)
            plan = current
            if current.remainingMl <= 0 { cancelForGoal() }
        }
        onChange?()
    }

    /// bere://bevi oppure bere://bevi?ml=300, per Siri e Comandi rapidi.
    func open(_ url: URL) {
        guard url.scheme == "bere", url.host == "bevi", let userId = plan?.userId else { return }
        let value = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "ml" }?.value
        if let value {
            guard let ml = Int(value), (1...2000).contains(ml) else { return }
            addDrink(userId: userId, ml: ml)
        } else {
            addDrink(userId: userId, ml: nil)
        }
    }

    private func cancelForGoal() {
        center.getPendingNotificationRequests { requests in
            let ids = requests.filter { $0.content.userInfo["skip"] as? Bool == true }.map(\.identifier)
            self.center.removePendingNotificationRequests(withIdentifiers: ids)
        }
    }

    private static func today() -> String {
        let parts = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: Date())
        return String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
    }

    // MARK: Risposte alle notifiche

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler done: @escaping () -> Void
    ) {
        DispatchQueue.main.async { self.handle(response, done) }
    }

    private func handle(_ response: UNNotificationResponse, _ done: @escaping () -> Void) {
        let content = response.notification.request.content
        let action = response.actionIdentifier
        guard let userId = content.userInfo["userId"] as? String else { return done() }
        if action.hasPrefix("drink:"), let ml = Int(action.dropFirst(6)) {
            addDrink(userId: userId, ml: ml > 0 ? ml : nil)
        } else if action == "snooze", plan?.userId == userId {
            let count = (content.userInfo["snoozes"] as? Int ?? 0) + 1
            guard count <= Self.maxSnoozes, let copy = content.mutableCopy() as? UNMutableNotificationContent else { return done() }
            copy.userInfo["snoozes"] = count
            copy.categoryIdentifier = count < Self.maxSnoozes ? "drink" : "drink-last"
            return add(id: "snooze-" + UUID().uuidString, copy, after: 15 * 60) { _ in done() }
        }
        done()
    }

    /// Con Bere aperta: la notifica si vede lo stesso e, se scelto, si sente negli AirPods.
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        done([.banner, .list, .sound])
        DispatchQueue.main.async {
            let content = notification.request.content
            guard self.headphonesOn, let kind = content.userInfo["kind"] as? String, kind != "reopen" else { return }
            let userId = content.userInfo["userId"] as? String
            self.headphones.announce(content.title + ". " + content.body, listen: userId != nil) {
                guard let userId else { return }
                self.center.removeDeliveredNotifications(withIdentifiers: [notification.request.identifier])
                self.addDrink(userId: userId, ml: nil)
            }
        }
    }
}
