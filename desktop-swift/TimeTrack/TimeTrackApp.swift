import SwiftUI

@main
struct TimeTrackApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        // Pas de fenêtre principale — c'est une menu bar app
        Settings { EmptyView() }
    }
}
