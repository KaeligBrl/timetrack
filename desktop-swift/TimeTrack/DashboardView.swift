import SwiftUI

// ── Enum de navigation ────────────────────────────────────────────────────────

enum SidebarItem: Hashable {
    case dashboard
    case project(Project)
    case timer
    case profile
    case settings
}

// ── Fenêtre principale ────────────────────────────────────────────────────────

struct DashboardView: View {
    @EnvironmentObject var supabase: SupabaseService
    @StateObject private var vm = DashboardViewModel()
    @State private var selection: SidebarItem? = .dashboard

    var body: some View {
        NavigationSplitView {
            SidebarView(vm: vm, selection: $selection)
                .navigationSplitViewColumnWidth(min: 200, ideal: 220)
        } detail: {
            switch selection {
            case .dashboard, nil:
                DashboardHomeView(vm: vm, onSelectProject: { p in selection = .project(p) })
            case .project(let p):
                ProjectDetailView(projectId: p.id, projectName: p.name, project: p, onCancel: {
                    selection = .dashboard
                    Task { await vm.load() }
                })
                .id(p.id)
            case .timer:
                TimerPageView()
            case .profile:
                ProfileView()
            case .settings:
                SettingsView()
            }
        }
        .task {
            vm.startObservingTimer()
            await vm.load()
        }
        .sheet(isPresented: Binding(
            get: { !vm.isLoading && vm.projects.isEmpty && !vm.dismissedOnboarding },
            set: { if !$0 { vm.dismissedOnboarding = true } }
        )) {
            FirstProjectSheet(vm: vm)
        }
    }
}

// ── Sidebar ───────────────────────────────────────────────────────────────────

struct SidebarView: View {
    @EnvironmentObject var supabase: SupabaseService
    @ObservedObject var vm: DashboardViewModel
    @Binding var selection: SidebarItem?
    @StateObject private var profileVm = ProfileViewModel()
    @State private var showNewProject = false

    var body: some View {
        List(selection: $selection) {
            Section {
                Label("Dashboard", systemImage: "square.grid.2x2")
                    .tag(SidebarItem.dashboard)
                if !vm.projects.isEmpty {
                    Label("Timer", systemImage: "clock")
                        .tag(SidebarItem.timer)
                }
            }

            Section {
                if vm.isLoading {
                    ProgressView().controlSize(.small)
                } else if vm.projects.isEmpty {
                    Text("Aucun projet").font(.system(size: 12)).foregroundStyle(.secondary)
                } else {
                    ForEach(vm.projects) { project in
                        Label(project.name, systemImage: "folder.fill")
                            .tag(SidebarItem.project(project))
                    }
                }
            } header: {
                HStack {
                    Text("Projets")
                    Spacer()
                    Button(action: { showNewProject = true }) {
                        Image(systemName: "plus").font(.system(size: 11, weight: .semibold))
                    }
                    .buttonStyle(.plain)
                    .help("Nouveau projet")
                }
            }

            Section {
                Label("Mon profil", systemImage: "person.circle")
                    .tag(SidebarItem.profile)
                Label("Paramètres", systemImage: "gearshape")
                    .tag(SidebarItem.settings)
            }
        }
        .listStyle(.sidebar)
        .safeAreaInset(edge: .bottom) {
            VStack(spacing: 0) {
                Divider()
                HStack(spacing: 8) {
                    AvatarView(name: profileVm.displayName, size: 28, colorIndex: 0)
                    Text(profileVm.displayName)
                        .font(.system(size: 12, weight: .medium))
                        .lineLimit(1)
                    Spacer()
                    Button(action: { supabase.signOut() }) {
                        Image(systemName: "rectangle.portrait.and.arrow.right")
                            .foregroundStyle(.secondary)
                    }
                    .buttonStyle(.plain)
                    .help("Se déconnecter")
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
            }
        }
        .task { await profileVm.load() }
        .sheet(isPresented: $showNewProject) {
            NewProjectSheet(vm: vm)
        }
    }
}

// ── Nouveau projet (popup) ────────────────────────────────────────────────────

struct NewProjectSheet: View {
    @ObservedObject var vm: DashboardViewModel
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var budget = ""
    @State private var color: String? = nil
    @State private var users: [ProjectMember] = []
    @State private var selected: Set<String> = []
    @State private var isCreating = false
    @State private var error: String?

    private var slug: String {
        name.lowercased()
            .replacing(/[^a-z0-9]+/, with: "-")
            .trimmingCharacters(in: CharacterSet(charactersIn: "-"))
    }
    private var me: String? { SupabaseService.shared.getUserId() }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Nouveau projet").font(.system(size: 16, weight: .bold))

            VStack(alignment: .leading, spacing: 4) {
                Text("Nom du projet").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.ttMuted)
                TextField("Ex. Planet Motorsport", text: $name).textFieldStyle(.roundedBorder)
            }
            VStack(alignment: .leading, spacing: 4) {
                Text("Budget HT (€) — optionnel").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.ttMuted)
                TextField("Ex. 5000", text: $budget).textFieldStyle(.roundedBorder)
            }
            ColorPaletteView(selectedColor: $color, label: "Couleur (optionnel)")

            VStack(alignment: .leading, spacing: 4) {
                Text("Membres").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.ttMuted)
                ScrollView {
                    VStack(spacing: 0) {
                        ForEach(Array(users.enumerated()), id: \.element.id) { idx, user in
                            let isMe = user.id == me
                            Toggle(isOn: Binding(
                                get: { isMe || selected.contains(user.id) },
                                set: { on in if on { selected.insert(user.id) } else { selected.remove(user.id) } }
                            )) {
                                HStack(spacing: 8) {
                                    AvatarView(name: user.displayName, size: 22, colorIndex: idx)
                                    Text(user.displayName).font(.system(size: 13))
                                    if isMe { Text("(vous)").font(.system(size: 12)).foregroundStyle(Color.ttMuted) }
                                    Spacer()
                                }
                            }
                            .toggleStyle(.checkbox)
                            .disabled(isMe)
                            .padding(.horizontal, 10).padding(.vertical, 6)
                        }
                    }
                }
                .frame(maxHeight: 180)
                .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(Color.ttBorder, lineWidth: 1))
            }

            if let err = error {
                Text(err).font(.system(size: 11)).foregroundStyle(.red)
            }

            HStack {
                Spacer()
                Button("Annuler") { dismiss() }.buttonStyle(.bordered)
                Button(isCreating ? "…" : "Créer") {
                    Task {
                        isCreating = true; defer { isCreating = false }
                        do {
                            let b = Double(budget.replacingOccurrences(of: ",", with: "."))
                            try await SupabaseService.shared.createProject(name: name, slug: slug, color: color, budgetHt: b, memberIds: Array(selected))
                            await vm.load()
                            dismiss()
                        } catch { self.error = error.localizedDescription }
                    }
                }
                .buttonStyle(.borderedProminent).tint(Color.ttAccent)
                .keyboardShortcut(.defaultAction)
                .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty || slug.isEmpty || isCreating)
            }
        }
        .padding(24)
        .frame(width: 420)
        .task { users = (try? await SupabaseService.shared.getAllUsers()) ?? [] }
    }
}

// ── Dashboard home ────────────────────────────────────────────────────────────

struct DashboardHomeView: View {
    @ObservedObject var vm: DashboardViewModel
    let onSelectProject: (Project) -> Void
    @State private var showManualEntry = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {

                // ── Header ────────────────────────────────────────────────────
                HStack(alignment: .firstTextBaseline) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Dashboard")
                            .font(.system(size: 24, weight: .bold))
                            .foregroundStyle(Color.ttText)
                        Text("Vue d'ensemble de votre activité")
                            .font(.system(size: 13))
                            .foregroundStyle(Color.ttMuted)
                    }
                    Spacer()
                    Button(action: { showManualEntry = true }) {
                        HStack(spacing: 6) {
                            Image(systemName: "plus.circle.fill").font(.system(size: 12))
                            Text("Saisie manuelle").font(.system(size: 12, weight: .semibold))
                        }
                        .foregroundStyle(Color.ttAccent)
                        .padding(.horizontal, 12).padding(.vertical, 7)
                        .background(Color.ttAccentBg)
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                        .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(Color.ttAccent.opacity(0.3), lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                }

                // ── KPIs ──────────────────────────────────────────────────────
                HStack(spacing: 14) {
                    KpiCard(label: "Aujourd'hui",    value: vm.formatDuration(vm.todaySeconds), icon: "clock.fill",   color: .ttAccent)
                    KpiCard(label: "Cette semaine",  value: vm.formatDuration(vm.weekSeconds),  icon: "calendar",     color: .ttAccent)
                    KpiCard(label: "Projets actifs", value: "\(vm.projects.count)",             icon: "folder.fill",  color: .ttAccent)
                }

                // ── Calendrier ────────────────────────────────────────────────
                VStack(alignment: .leading, spacing: 10) {
                    TTSectionLabel("Mon activité")
                    ActivityCalendarView()
                        .frame(minHeight: 350)
                }

            }
            .padding(32)
        }
        .background(Color.ttBg)
        .overlay { if vm.isLoading { ProgressView() } }
        .sheet(isPresented: $showManualEntry) {
            ManualTimeEntryView(onSaved: { Task { await vm.load() } })
        }
    }
}

// ── KPI Card ──────────────────────────────────────────────────────────────────

struct KpiCard: View {
    let label: String; let value: String; let icon: String; let color: Color
    var body: some View {
        TTCard {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(label.uppercased())
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(Color.ttMuted)
                        .tracking(0.8)
                    Spacer()
                    Image(systemName: icon)
                        .foregroundStyle(color)
                        .font(.system(size: 13))
                }
                Text(value)
                    .font(.system(size: 26, weight: .bold))
                    .foregroundStyle(Color.ttText)
                    .monospacedDigit()
            }
        }
    }
}

// ── Project Card ──────────────────────────────────────────────────────────────

struct ProjectCardView: View {
    let project: Project
    var colorIndex: Int = 0
    var summary: SupabaseService.ProjectTimeSummary? = nil
    @State private var isHovered = false

    var body: some View {
        TTCard {
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 10) {
                    AvatarView(name: project.name, size: 32, colorIndex: colorIndex, hexColor: project.color)
                    Text(project.name)
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(Color.ttText)
                        .lineLimit(2)
                }
                Spacer(minLength: 0)
                HStack {
                    if project.status == "completed" {
                        StatusBadge(label: "Terminé", color: .blue)
                    } else {
                        StatusBadge(label: "Actif")
                    }
                    if let s = summary, project.status == "completed" {
                        Spacer()
                        let delta = s.delta_seconds
                        Text(delta >= 0 ? "+\(formatSecs(delta))" : "-\(formatSecs(abs(delta)))")
                            .font(.system(size: 11, weight: .semibold, design: .monospaced))
                            .foregroundStyle(delta >= 0 ? Color.green : Color.red)
                    }
                }
            }
            .frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
        }
        .opacity(isHovered ? 0.85 : 1)
        .onHover { isHovered = $0 }
    }

    private func formatSecs(_ s: Int) -> String {
        let h = s / 3600; let m = (s % 3600) / 60
        return h > 0 ? "\(h)h\(String(format: "%02d", m))" : "\(m)m"
    }
}

// ── Premier projet ────────────────────────────────────────────────────────────

struct FirstProjectSheet: View {
    @ObservedObject var vm: DashboardViewModel
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var slug = ""
    @State private var color: String? = nil
    @State private var isCreating = false
    @State private var error: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            VStack(alignment: .center, spacing: 8) {
                Text("🚀").font(.system(size: 40))
                Text("Bienvenue sur SheTime !")
                    .font(.system(size: 18, weight: .bold))
                Text("Créez votre premier projet pour commencer à suivre votre temps.")
                    .font(.system(size: 13))
                    .foregroundStyle(Color.ttMuted)
                    .multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)

            VStack(alignment: .leading, spacing: 4) {
                Text("Nom du projet").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.ttMuted)
                TextField("Ex. Planet Motorsport", text: $name)
                    .textFieldStyle(.roundedBorder)
                    .onChange(of: name) {
                        slug = name.lowercased()
                            .replacing(/[^a-z0-9]+/, with: "-")
                            .trimmingCharacters(in: CharacterSet(charactersIn: "-"))
                    }
            }

            ColorPaletteView(selectedColor: $color, label: "Couleur (optionnel)")

            if let err = error {
                Text(err).font(.system(size: 11)).foregroundStyle(.red)
            }

            Button(action: {
                Task {
                    isCreating = true; defer { isCreating = false }
                    do {
                        try await SupabaseService.shared.createProject(name: name, slug: slug, color: color)
                        name = ""; slug = ""; color = nil
                        await vm.load()
                    } catch { self.error = error.localizedDescription }
                }
            }) {
                if isCreating {
                    ProgressView().controlSize(.small).frame(maxWidth: .infinity)
                } else {
                    Text("Créer mon premier projet")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(Color.ttAccent)
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                }
            }
            .buttonStyle(.plain)
            .disabled(isCreating || name.isEmpty)

            Button("Plus tard") { dismiss() }
                .buttonStyle(.plain)
                .font(.system(size: 12))
                .foregroundStyle(Color.ttMuted)
                .frame(maxWidth: .infinity)
        }
        .padding(28)
        .frame(minWidth: 400)
    }
}
