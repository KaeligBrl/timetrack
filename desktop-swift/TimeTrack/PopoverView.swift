import SwiftUI

struct PopoverView: View {
    @EnvironmentObject var supabase: SupabaseService
    var onOpenDashboard: (() -> Void)? = nil

    var body: some View {
        Group {
            if supabase.isLoggedIn {
                MainPopoverView(onOpenDashboard: onOpenDashboard)
            } else {
                LoginView()
            }
        }
        .frame(width: 280)
    }
}

struct MainPopoverView: View {
    @EnvironmentObject var supabase: SupabaseService
    @StateObject private var vm = TimerViewModel()
    var onOpenDashboard: (() -> Void)? = nil

    var body: some View {
        VStack(spacing: 0) {

            // ── Header ──
            HStack {
                Image(systemName: "clock.fill")
                    .foregroundStyle(.teal)
                    .font(.system(size: 13, weight: .semibold))
                Text("TimeTrack")
                    .font(.system(size: 13, weight: .semibold))
                Spacer()
                Button(action: { supabase.signOut() }) {
                    Image(systemName: "rectangle.portrait.and.arrow.right")
                        .foregroundStyle(.secondary)
                        .font(.system(size: 12))
                }
                .buttonStyle(.plain)
                .help("Se déconnecter")
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 9)

            Divider()

            // ── Timer actif ──
            if let entry = vm.activeEntry {
                ActiveTimerView(entry: entry, elapsed: vm.elapsed) {
                    Task { await vm.stop() }
                }
                Divider()
            }

            // ── Projets ──
            ScrollView {
                LazyVStack(spacing: 0) {
                    if vm.projects.isEmpty {
                        Text(vm.isLoading ? "Chargement…" : "Aucun projet actif")
                            .font(.system(size: 12))
                            .foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 20)
                    } else {
                        ForEach(vm.projects) { project in
                            ProjectRow(project: project, selectedProject: $vm.selectedProject,
                                       branches: vm.branches[project.id] ?? [],
                                       isLoadingBranches: vm.loadingBranches == project.id) {
                                Task { await vm.loadBranches(project: project) }
                            } onStart: { branch in
                                Task { await vm.start(branch: branch) }
                            }
                        }
                    }
                }
                .padding(.vertical, 4)
            }
            .frame(maxHeight: 220)

            Divider()

            // ── Footer ──
            HStack {
                Button(action: {
                    onOpenDashboard?()
                }) {
                    Label("Ouvrir TimeTrack", systemImage: "arrow.up.forward.app")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(.teal)
                }
                .buttonStyle(.plain)
                Spacer()
                if let err = vm.errorMessage {
                    Text(err)
                        .font(.system(size: 11))
                        .foregroundStyle(.red)
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
        }
        .task { await vm.load() }
    }
}

// ── Timer actif ──────────────────────────────────────────────────────────────

struct ActiveTimerView: View {
    let entry: TimeEntry
    let elapsed: Int
    let onStop: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Label("TIMER ACTIF", systemImage: "circle.fill")
                .font(.system(size: 10, weight: .semibold))
                .foregroundStyle(.teal)
                .labelStyle(.titleAndIcon)

            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(entry.branches?.name ?? "—")
                        .font(.system(size: 13, weight: .semibold))
                    Text(entry.branches?.projects?.name ?? "")
                        .font(.system(size: 11))
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Text(formatElapsed(elapsed))
                    .font(.system(size: 22, weight: .bold, design: .monospaced))
                    .monospacedDigit()
            }

            Button(action: onStop) {
                Label("Arrêter", systemImage: "stop.fill")
                    .font(.system(size: 12, weight: .medium))
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.bordered)
            .tint(.red)
            .controlSize(.small)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
    }

    func formatElapsed(_ s: Int) -> String {
        String(format: "%02d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60)
    }
}

// ── Ligne projet ─────────────────────────────────────────────────────────────

struct ProjectRow: View {
    let project: Project
    @Binding var selectedProject: String?
    let branches: [Branch]
    let isLoadingBranches: Bool
    let onExpand: () -> Void
    let onStart: (Branch) -> Void

    var isExpanded: Bool { selectedProject == project.id }

    var body: some View {
        VStack(spacing: 0) {
            Button(action: {
                if isExpanded {
                    selectedProject = nil
                } else {
                    selectedProject = project.id
                    onExpand()
                }
            }) {
                HStack {
                    Circle()
                        .fill(.teal)
                        .frame(width: 6, height: 6)
                    Text(project.name)
                        .font(.system(size: 12))
                        .foregroundStyle(.primary)
                    Spacer()
                    Image(systemName: isExpanded ? "chevron.up" : "chevron.down")
                        .font(.system(size: 10))
                        .foregroundStyle(.secondary)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            if isExpanded {
                if isLoadingBranches {
                    ProgressView()
                        .controlSize(.mini)
                        .padding(.vertical, 6)
                } else {
                    ForEach(branches) { branch in
                        Button(action: { onStart(branch) }) {
                            HStack {
                                Image(systemName: "play.fill")
                                    .font(.system(size: 9))
                                    .foregroundStyle(.teal)
                                Text(branch.name)
                                    .font(.system(size: 11))
                                    .foregroundStyle(.primary)
                                Spacer()
                            }
                            .padding(.horizontal, 20)
                            .padding(.vertical, 5)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .background(Color.primary.opacity(0.03))
                    }
                }
            }
        }
    }
}
