import Foundation

/// The start of the focus / blur motion of ONE focus change. The platform announces a focus move with one or more marks
/// (UIKit: should-begin / should-end-editing) before the product writes the new focus state; the motion starts at the first
/// mark of the change. A mark that arrives after the write of the same change (the iPad runs one) belongs to that change and
/// does not move the start. The change, not a time window, decides: the write seals the marks taken so far, and the apply
/// that consumes the change opens the clock for the next one.
struct AWCFocusMotionClock {
    private(set) var markAt: Double?
    private var sealed = false
    /// A platform focus mark (ms). The latest mark BEFORE the write counts, as before; none counts after it.
    mutating func mark(_ now: Double) { if !sealed { markAt = now } }
    /// The product wrote the focus state of the change. Only a change that was announced has marks to protect.
    mutating func write() { if markAt != nil { sealed = true } }
    /// The start of the motion for an apply at `current` (ms): the change's mark when it is not older than 150 ms.
    func start(_ current: Double) -> Double { markAt.map { current - $0 >= 0 && current - $0 < 150 ? $0 : current } ?? current }
    /// The apply took the change: the next change gets its own clock.
    mutating func consume() { markAt = nil; sealed = false }
    /// An apply that does not animate (first paint, reduced motion) leaves the mark and opens the clock.
    mutating func release() { sealed = false }
}
