import AppKit
import SwiftUI
import Combine

class AppDelegate: NSObject, NSApplicationDelegate {
    var statusItem: NSStatusItem!
    var popover: NSPopover!
    var dashboardWindow: NSWindow?

    private var timerCancellable: AnyCancellable?
    private var blinkTimer: Timer?
    private var blinkVisible = true

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)

        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let button = statusItem.button {
            button.image = NSImage(systemSymbolName: "clock", accessibilityDescription: "SheTime")
            button.image?.isTemplate = true
            button.action = #selector(togglePopover)
            button.target = self
            button.toolTip = "SheTime — raccourci Timer"
        }

        popover = NSPopover()
        popover.contentSize = NSSize(width: 280, height: 440)
        popover.behavior = .transient
        popover.animates = true
        popover.contentViewController = NSHostingController(
            rootView: PopoverView(onOpenDashboard: { [weak self] in
                self?.openDashboard()
            }).environmentObject(SupabaseService.shared)
        )

        timerCancellable = TimerStateService.shared.$isRunning
            .receive(on: RunLoop.main)
            .sink { [weak self] running in
                self?.updateStatusBar(running: running)
            }

        Task { @MainActor [weak self] in
            self?.openDashboard()
        }

        TimerStateService.shared.startPolling()
    }

    private func updateStatusBar(running: Bool) {
        guard let button = statusItem.button else { return }
        blinkTimer?.invalidate()
        blinkTimer = nil
        blinkVisible = true

        if running {
            button.title = " SheTime"
            button.imagePosition = .imageLeft
            setRecIcon(visible: true, button: button)
            blinkTimer = Timer.scheduledTimer(withTimeInterval: 0.8, repeats: true) { [weak self] _ in
                guard let self, let btn = self.statusItem.button else { return }
                self.blinkVisible.toggle()
                self.setRecIcon(visible: self.blinkVisible, button: btn)
            }
        } else {
            button.title = ""
            button.imagePosition = .imageOnly
            button.image = NSImage(systemSymbolName: "clock", accessibilityDescription: "SheTime")
            button.image?.isTemplate = true
        }
    }

    private func setRecIcon(visible: Bool, button: NSStatusBarButton) {
        if visible {
            let config = NSImage.SymbolConfiguration(paletteColors: [.systemRed])
            button.image = NSImage(systemSymbolName: "record.circle.fill", accessibilityDescription: nil)?
                .withSymbolConfiguration(config)
        } else {
            let img = NSImage(systemSymbolName: "record.circle", accessibilityDescription: nil)
            img?.isTemplate = true
            button.image = img
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        openDashboard()
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return false
    }

    @objc func togglePopover() {
        guard let button = statusItem.button else { return }
        if popover.isShown {
            popover.performClose(nil)
        } else {
            popover.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
            popover.contentViewController?.view.window?.makeKey()
        }
    }

    @MainActor func openDashboard() {
        popover?.performClose(nil)

        if let window = dashboardWindow {
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
            return
        }

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1200, height: 780),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = "SheTime"
        window.titlebarAppearsTransparent = false
        window.center()
        window.setFrameAutosaveName("DashboardWindow")
        window.minSize = NSSize(width: 800, height: 500)
        window.contentViewController = NSHostingController(
            rootView: AppRootView().environmentObject(SupabaseService.shared)
        )
        window.isReleasedWhenClosed = false
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        dashboardWindow = window
    }
}
