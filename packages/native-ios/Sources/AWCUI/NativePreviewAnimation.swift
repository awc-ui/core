import SwiftUI

private struct AWCNativePreviewAnimationMinimumIntervalKey: EnvironmentKey {
    static let defaultValue: TimeInterval? = nil
}

extension EnvironmentValues {
    var awcNativePreviewAnimationMinimumInterval: TimeInterval? {
        get { self[AWCNativePreviewAnimationMinimumIntervalKey.self] }
        set { self[AWCNativePreviewAnimationMinimumIntervalKey.self] = newValue }
    }
}

extension View {
    /// Opts Laboratory animation schedules into a minimum interval. The default
    /// remains nil, preserving SwiftUI's native cadence for ordinary app views.
    /// Invalid intervals restore that default; this does not change animation
    /// durations, reduced-motion behavior, or a component's pause conditions.
    @_spi(AWCPreview)
    public func awcNativePreviewAnimationMinimumInterval(_ interval: TimeInterval?) -> some View {
        let validInterval = interval.flatMap { $0.isFinite && $0 > 0 ? $0 : nil }
        return environment(\.awcNativePreviewAnimationMinimumInterval, validInterval)
    }
}
