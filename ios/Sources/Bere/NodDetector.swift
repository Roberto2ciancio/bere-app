/// Riconosce due cenni di «sì» ravvicinati. Uno solo non basta: abbassare la testa per bere o leggere non deve contare.
struct NodDetector {
    private static let out = 0.2 // radianti, circa 11 gradi
    private static let back = 0.09
    private static let maxNod = 1.0 // secondi per un cenno
    private static let window = 2.5 // secondi tra il primo e il secondo

    private var rest: Double?
    private var leftAt: Double?
    private var lastNod: Double?

    /// `true` quando il secondo cenno è completo.
    mutating func add(pitch: Double, time: Double) -> Bool {
        guard let rest else {
            self.rest = pitch
            return false
        }
        let offset = abs(pitch - rest)
        if let start = leftAt {
            if time - start > Self.maxNod {
                // Testa rimasta giù: è una posizione nuova, non un cenno.
                self.rest = pitch
                leftAt = nil
                lastNod = nil
            } else if offset < Self.back {
                leftAt = nil
                if let last = lastNod, time - last <= Self.window { return true }
                lastNod = time
            }
        } else if offset > Self.out {
            leftAt = time
        } else {
            // La posizione di riposo segue piano i movimenti naturali.
            self.rest = rest + (pitch - rest) * 0.02
        }
        return false
    }
}
