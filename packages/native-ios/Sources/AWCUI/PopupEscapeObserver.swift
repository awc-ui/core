import SwiftUI
#if canImport(AppKit)
import AppKit

/// The Web document/window Escape listener, scoped to this native window. A modal
/// asks its popup claims first, so an open child consumes the key before its owner.
final class AWCPopupEscapeHost: NSView {
    var action: () -> Bool = { false }
    weak var session: AWCModalSession?
    private var monitor: Any?
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
    func bind(_ action: @escaping () -> Bool, session: AWCModalSession?) {
        self.session?.escapeClaims[ObjectIdentifier(self)] = nil
        self.action = action; self.session = session
        session?.escapeClaims[ObjectIdentifier(self)] = { [weak self] in
            guard let self, self.window != nil else { return false }
            return self.action()
        }
    }
    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        if let monitor { NSEvent.removeMonitor(monitor); self.monitor = nil }
        guard window != nil else { return }
        monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
            guard let self, event.window === self.window, event.keyCode == 53 else { return event }
            return self.action() ? nil : event
        }
    }
    func dispose() {
        if let monitor { NSEvent.removeMonitor(monitor); self.monitor = nil }
        session?.escapeClaims[ObjectIdentifier(self)] = nil
    }
}
struct AWCPopupEscapeObserver: NSViewRepresentable {
    let action: () -> Bool
    @Environment(\.awcModalSession) private var session
    func makeNSView(context: Context) -> AWCPopupEscapeHost { let view = AWCPopupEscapeHost(); view.bind(action, session: session); return view }
    func updateNSView(_ view: AWCPopupEscapeHost, context: Context) { view.bind(action, session: session) }
    static func dismantleNSView(_ view: AWCPopupEscapeHost, coordinator: ()) { view.dispose() }
}
#else
struct AWCPopupEscapeObserver: View {
    let action: () -> Bool
    var body: some View { EmptyView() }
}
#endif
