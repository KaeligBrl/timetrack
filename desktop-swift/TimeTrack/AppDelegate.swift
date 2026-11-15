import AppKit
import SwiftUI

class AppDelegate: NSObject, NSApplicationDelegate {
    var statusItem: NSStatusItem!
    var popover: NSPopover!
    var dashboardWindow: NSWindow?

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Application Mac classique : présence dans le Dock + icône de menu bar.
        NSApp.setActivationPolicy(.regular)
        NSApp.applicationIconImage = NSImage(systemSymbolName: "clock", accessibilityDescription: "TimeTrack")

        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let button = statusItem.button {
            button.image = NSImage(systemSymbolName: "clock", accessibilityDescription: "TimeTrack")
            button.image?.isTemplate = true
            button.action = #selector(togglePopover)
            button.target = self
            button.toolTip = "TimeTrack — raccourci Timer"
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

        // Ouvre le dashboard automatiquement au lancement.
        Task { @MainActor [weak self] in
            self?.openDashboard()
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        openDashboard()
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        // L'application reste disponible dans la barre des menus même
        // lorsque l'utilisateur ferme la fenêtre du dashboard.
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
        window.title = "TimeTrack"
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
