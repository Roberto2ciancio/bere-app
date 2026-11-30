import AVFoundation
import CoreMotion

/// AirPods: legge il promemoria e ascolta i cenni della testa per qualche secondo. I movimenti non si salvano.
final class Headphones: NSObject, AVSpeechSynthesizerDelegate {
    private let motion = CMHeadphoneMotionManager()
    private let voice = AVSpeechSynthesizer()
    private var onNod: (() -> Void)?
    private var listenNext = false
    private var round = 0

    override init() {
        super.init()
        voice.delegate = self
    }

    var allowed: Bool {
        let status = CMHeadphoneMotionManager.authorizationStatus()
        return motion.isDeviceMotionAvailable && status != .denied && status != .restricted
    }

    /// iOS chiede il permesso Movimento alla prima lettura.
    func askPermission() {
        guard motion.isDeviceMotionAvailable, CMHeadphoneMotionManager.authorizationStatus() == .notDetermined else { return }
        motion.startDeviceMotionUpdates(to: .main) { _, _ in }
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in
            guard let self, self.onNod == nil else { return }
            self.motion.stopDeviceMotionUpdates()
        }
    }

    private var connected: Bool {
        AVAudioSession.sharedInstance().currentRoute.outputs.contains {
            [.bluetoothA2DP, .bluetoothLE, .bluetoothHFP].contains($0.portType)
        }
    }

    func announce(_ text: String, listen: Bool, onNod: @escaping () -> Void) {
        guard connected else { return }
        stop()
        self.onNod = onNod
        listenNext = listen
        say(listen ? text + ". Annuisci due volte se hai bevuto." : text)
    }

    private func say(_ text: String) {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers])
        try? session.setActive(true)
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = AVSpeechSynthesisVoice(language: "it-IT")
        voice.speak(utterance)
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async {
            guard !synthesizer.isSpeaking else { return }
            if self.listenNext { self.listen() } else { self.stop() }
        }
    }

    private func listen() {
        listenNext = false
        round += 1
        let current = round
        var detector = NodDetector()
        motion.startDeviceMotionUpdates(to: .main) { [weak self] data, _ in
            guard let self, current == self.round, let data else { return }
            guard detector.add(pitch: data.attitude.pitch, time: data.timestamp), let nod = self.onNod else { return }
            self.round += 1
            self.motion.stopDeviceMotionUpdates()
            self.onNod = nil
            nod()
            self.say("Segnato.")
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self] in
            if let self, current == self.round { self.stop() }
        }
    }

    private func stop() {
        round += 1
        listenNext = false
        onNod = nil
        motion.stopDeviceMotionUpdates()
        if voice.isSpeaking { voice.stopSpeaking(at: .immediate) }
        // Ridà il volume alla musica.
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}
