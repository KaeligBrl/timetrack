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

            // ── Header ───────────────────────────────────────────────────────
            HStack(spacing: 8) {
                ZStack {
                    Circle()
                        .fill(Color.ttAccentBg)
                        .frame(width: 26, height: 26)
                    Image(systemName: "clock.fill")
                        .foregroundStyle(Color.ttAccent)
                        .font(.system(size: 12, weight: .semibold))
                }
                Text("TimeTrack")
                    .font(.system(size: 13, weight: .bold))
                    .foregroundStyle(Color.ttText)
                Spacer()
                Button(action: { supabase.signOut() }) {
                    Image(systemName: "rectangle.portrait.and.arrow.right")
                        .foregroundStyle(Color.ttMuted)
                        .font(.system(size: 11))
                }
                .buttonStyle(.plain)
                .help("Se déconnecter")
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 10)
            .background(Color.ttSurface)

            Divider().background(Color.ttBorder)

            // ── Timer actif ──────────────────────────────────────────────────
            if let entry = vm.activeEntry {
                ActiveTimerView(
                    entry: entry,
                    elapsed: vm.elapsed,
                    isPaused: vm.isPaused,
                    onPause:  { Task { await vm.pause()  } },
                    onResume: { Task { await vm.resume() } },
                    onStop:   { Task { await vm.stop()   } }
                )
                Divider().background(Color.ttBorder)
            } else if vm.isPaused {
                PausedTimerBanner(
                    elapsed: vm.elapsed,
                    onResume: { Task { await vm.resume() } },
                    onStop:   { Task { await vm.stop()   } }
                )
                Divider().background(Color.ttBorder)
            }

            // ── Projets ──────────────────────────────────────────────────────
            ScrollView {
                LazyVStack(spacing: 2) {
                    if vm.projects.isEmpty {
                        VStack(spacing: 6) {
                            Image(systemName: "folder")
                                .font(.system(size: 22))
                                .foregroundStyle(Color.ttBorder)
                            Text(vm.isLoading ? "Chargement…" : "Aucun projet actif")
                                .font(.system(size: 12))
                                .foregroundStyle(Color.ttMuted)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 24)
                    } else {
                        ForEach(Array(vm.projects.enumerated()), id: \.element.id) { idx, project in
                            ProjectRow(
                                project: project,
                                selectedProject: $vm.selectedProject,
                                branches: vm.branches[project.id] ?? [],
                                isLoadingBranches: vm.loadingBranches == project.id,
                                colorIndex: idx
                            ) {
                                Task { await vm.loadBranches(project: project) }
                            } onStart: { branch in
                                Task { await vm.start(branch: branch) }
                            }
                        }
                    }
                }
                .padding(.vertical, 6)
                .padding(.horizontal, 8)
            }
            .frame(maxHeight: 220)
            .background(Color.ttBg)

            Divider().background(Color.ttBorder)

            // ── Footer ───────────────────────────────────────────────────────
            HStack {
                Button(action: { onOpenDashboard?() }) {
                    HStack(spacing: 5) {
                        Image(systemName: "arrow.up.forward.app")
                            .font(.system(size: 10, weight: .semibold))
                        Text("Ouvrir TimeTrack")
                            .font(.system(size: 11, weight: .semibold))
                    }
                    .foregroundStyle(Color.ttAccent)
                }
                .buttonStyle(.plain)
                Spacer()
                if let err = vm.errorMessage {
                    Text(err)
                        .font(.system(size: 10))
                        .foregroundStyle(.red)
                        .lineLimit(1)
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .background(Color.ttSurface)
        }
        .background(Color.ttBg)
        .task { await vm.load() }
        .onDisappear { vm.stopPolling() }
    }
}

// ── Timer actif ───────────────────────────────────────────────────────────────

struct ActiveTimerView: View {
    let entry: TimeEntry
    let elapsed: Int
    var isPaused: Bool = false
    let onPause: () -> Void
    let onResume: () -> Void
    let onStop: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 5) {
                Circle()
                    .fill(Color.ttAccent)
                    .frame(width: 6, height: 6)
                    .modifier(PulseModifier())
                Text("TIMER ACTIF")
                    .font(.system(size: 9, weight: .bold))
                    .foregroundStyle(Color.ttAccent)
                    .tracking(0.8)
            }

            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(entry.branches?.name ?? "—")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Color.ttText)
                        .lineLimit(1)
                    Text(entry.branches?.projects?.name ?? "")
                        .font(.system(size: 11))
                        .foregroundStyle(Color.ttMuted)
                        .lineLimit(1)
                }
                Spacer()
                Text(formatElapsed(elapsed))
                    .font(.system(size: 20, weight: .bold, design: .monospaced))
                    .foregroundStyle(Color.ttText)
                    .monospacedDigit()
            }

            HStack(spacing: 6) {
                // Bouton Pause
                Button(action: onPause) {
                    HStack(spacing: 4) {
                        Image(systemName: "pause.fill").font(.system(size: 9))
                        Text("Pause").font(.system(size: 11, weight: .semibold))
                    }
                    .frame(maxWidth: .infinity)
                    .foregroundStyle(Color.ttAccent)
                    .padding(.vertical, 5)
                    .background(Color.ttAccentBg)
                    .clipShape(RoundedRectangle(cornerRadius: 7))
                    .overlay(RoundedRectangle(cornerRadius: 7).strokeBorder(Color.ttAccent.opacity(0.3), lineWidth: 1))
                }
                .buttonStyle(.plain)

                // Bouton Stop
                Button(action: onStop) {
                    HStack(spacing: 4) {
                        Image(systemName: "stop.fill").font(.system(size: 9))
                        Text("Arrêter").font(.system(size: 11, weight: .semibold))
                    }
                    .frame(maxWidth: .infinity)
                    .foregroundStyle(.red)
                    .padding(.vertical, 5)
                    .background(Color.red.opacity(0.08))
                    .clipShape(RoundedRectangle(cornerRadius: 7))
                    .overlay(RoundedRectangle(cornerRadius: 7).strokeBorder(Color.red.opacity(0.2), lineWidth: 1))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(Color.ttAccentBg)
    }

    func formatElapsed(_ s: Int) -> String {
        String(format: "%02d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60)
    }
}

// ── Timer en pause ────────────────────────────────────────────────────────────

struct PausedTimerBanner: View {
    let elapsed: Int
    let onResume: () -> Void
    let onStop: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 5) {
                Image(systemName: "pause.fill")
                    .font(.system(size: 8))
                    .foregroundStyle(Color.ttMuted)
                Text("EN PAUSE")
                    .font(.system(size: 9, weight: .bold))
                    .foregroundStyle(Color.ttMuted)
                    .tracking(0.8)
                Spacer()
                Text(formatElapsed(elapsed))
                    .font(.system(size: 16, weight: .bold, design: .monospaced))
                    .foregroundStyle(Color.ttMuted)
                    .monospacedDigit()
            }

            HStack(spacing: 6) {
                Button(action: onResume) {
                    HStack(spacing: 4) {
                        Image(systemName: "play.fill").font(.system(size: 9))
                        Text("Reprendre").font(.system(size: 11, weight: .semibold))
                    }
                    .frame(maxWidth: .infinity)
                    .foregroundStyle(Color.ttAccent)
                    .padding(.vertical, 5)
                    .background(Color.ttAccentBg)
                    .clipShape(RoundedRectangle(cornerRadius: 7))
                    .overlay(RoundedRectangle(cornerRadius: 7).strokeBorder(Color.ttAccent.opacity(0.3), lineWidth: 1))
                }
                .buttonStyle(.plain)

                Button(action: onStop) {
                    HStack(spacing: 4) {
                        Image(systemName: "stop.fill").font(.system(size: 9))
                        Text("Arrêter").font(.system(size: 11, weight: .semibold))
                    }
                    .frame(maxWidth: .infinity)
                    .foregroundStyle(.red)
                    .padding(.vertical, 5)
                    .background(Color.red.opacity(0.08))
                    .clipShape(RoundedRectangle(cornerRadius: 7))
                    .overlay(RoundedRectangle(cornerRadius: 7).strokeBorder(Color.red.opacity(0.2), lineWidth: 1))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(Color(red: 0.96, green: 0.96, blue: 0.97))
    }

    func formatElapsed(_ s: Int) -> String {
        String(format: "%02d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60)
    }
}

// ── Pulsing dot ───────────────────────────────────────────────────────────────

struct PulseModifier: ViewModifier {
    @State private var on = false
    func body(content: Content) -> some View {
        content
            .opacity(on ? 0.3 : 1)
            .onAppear {
                withAnimation(.easeInOut(duration: 1).repeatForever(autoreverses: true)) { on = true }
            }
    }
}

// ── Ligne projet ──────────────────────────────────────────────────────────────

struct ProjectRow: View {
    let project: Project
    @Binding var selectedProject: String?
    let branches: [Branch]
    let isLoadingBranches: Bool
    var colorIndex: Int = 0
    let onExpand: () -> Void
    let onStart: (Branch) -> Void

    var isExpanded: Bool { selectedProject == project.id }
    @State private var isHovered = false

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
                HStack(spacing: 8) {
                    AvatarView(name: project.name, size: 22, colorIndex: colorIndex)
                    Text(project.name)
                        .font(.system(size: 12, weight: .medium))
                        .foregroundStyle(Color.ttText)
                        .lineLimit(1)
                    Spacer()
                    Image(systemName: isExpanded ? "chevron.up" : "chevron.down")
                        .font(.system(size: 9, weight: .semibold))
                        .foregroundStyle(Color.ttMuted)
                }
                .padding(.horizontal, 8)
                .padding(.vertical, 7)
                .background(isHovered || isExpanded ? Color.ttAccentBg : Color.clear)
                .clipShape(RoundedRectangle(cornerRadius: 8))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .onHover { isHovered = $0 }

            if isExpanded {
                if isLoadingBranches {
                    ProgressView()
                        .controlSize(.mini)
                        .padding(.vertical, 8)
                } else if branches.isEmpty {
                    Text("Aucune tâche")
                        .font(.system(size: 11))
                        .foregroundStyle(Color.ttMuted)
                        .padding(.leading, 36)
                        .padding(.vertical, 5)
                } else {
                    VStack(spacing: 1) {
                        ForEach(branches) { branch in
                            BranchRow(branch: branch, onStart: { onStart(branch) })
                        }
                    }
                    .padding(.leading, 8)
                    .padding(.top, 2)
                }
            }
        }
    }
}

// ── Ligne branche ─────────────────────────────────────────────────────────────

struct BranchRow: View {
    let branch: Branch
    let onStart: () -> Void
    @State private var isHovered = false

    var body: some View {
        Button(action: onStart) {
            HStack(spacing: 6) {
                Image(systemName: "play.fill")
                    .font(.system(size: 8))
                    .foregroundStyle(isHovered ? Color.ttAccent : Color.ttMuted)
                Text(branch.name)
                    .font(.system(size: 11))
                    .foregroundStyle(Color.ttText)
                    .lineLimit(1)
                Spacer()
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(isHovered ? Color.ttAccentBg : Color.clear)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .onHover { isHovered = $0 }
    }
}
