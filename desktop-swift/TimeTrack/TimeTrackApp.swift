import SwiftUI

@main
struct TimeTrackApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        // La fenêtre principale est créée par AppDelegate afin de conserver
        // le raccourci Timer dans la barre des menus.
        Settings {
            EmptyView()
        }
    }
}

/// Vue racine de la fenêtre principale : elle affiche le dashboard après
/// connexion et l'écran de connexion si aucune session n'est disponible.
struct AppRootView: View {
    @EnvironmentObject private var supabase: SupabaseService

    var body: some View {
        Group {
            if supabase.isLoggedIn {
                DashboardView()
            } else {
                LoginView()
            }
        }
        .frame(minWidth: 800, minHeight: 500)
        .task {
            await supabase.refreshIfNeeded()
        }
    }
}
