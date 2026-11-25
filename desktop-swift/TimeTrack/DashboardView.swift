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
                ProjectDetailView(projectId: p.id, projectName: p.name, onCancel: {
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

            Section("Projets") {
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
    }
}

// ── Dashboard home ────────────────────────────────────────────────────────────

struct DashboardHomeView: View {
    @ObservedObject var vm: DashboardViewModel
    let onSelectProject: (Project) -> Void
    @State private var showManualEntry = false
    @State private var editingEntry: TimeEntryRow? = nil
    @State private var showCreateProject = false
    @State private var newProjectName = ""
    @State private var newProjectSlug = ""
    @State private var newProjectColor: String? = nil
    @State private var isCreating = false
    @State private var createError: String?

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

                // ── Mes projets ───────────────────────────────────────────────
                VStack(alignment: .leading, spacing: 14) {
                    HStack {
                        TTSectionLabel("Mes projets")
                        Spacer()
                        Button(action: { withAnimation { showCreateProject.toggle() } }) {
                            HStack(spacing: 5) {
                                Image(systemName: showCreateProject ? "minus" : "plus").font(.system(size: 10, weight: .bold))
                                Text("Nouveau").font(.system(size: 11, weight: .semibold))
                            }
                            .foregroundStyle(Color.ttAccent)
                            .padding(.horizontal, 10).padding(.vertical, 5)
                            .background(Color.ttAccentBg)
                            .clipShape(RoundedRectangle(cornerRadius: 6))
                        }
                        .buttonStyle(.plain)
                    }

                    if showCreateProject {
                        TTCard {
                            VStack(alignment: .leading, spacing: 10) {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text("Nom du projet").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.ttMuted)
                                    TextField("Nom du projet", text: $newProjectName)
                                        .textFieldStyle(.roundedBorder)
                                        .onChange(of: newProjectName) {
                                            newProjectSlug = newProjectName.lowercased()
                                                .replacing(/[^a-z0-9]+/, with: "-")
                                                .trimmingCharacters(in: CharacterSet(charactersIn: "-"))
                                        }
                                }
                                ColorPaletteView(selectedColor: $newProjectColor, label: "Couleur (optionnel)")
                                if let err = createError {
                                    Text(err).font(.system(size: 11)).foregroundStyle(.red)
                                }
                                HStack(spacing: 8) {
                                    Button("Créer") {
                                        Task {
                                            isCreating = true; defer { isCreating = false }
                                            do {
                                                try await SupabaseService.shared.createProject(name: newProjectName, slug: newProjectSlug, color: newProjectColor)
                                                newProjectName = ""; newProjectSlug = ""; newProjectColor = nil
                                                withAnimation { showCreateProject = false }
                                                await vm.load()
                                            } catch { createError = error.localizedDescription }
                                        }
                                    }
                                    .buttonStyle(.borderedProminent).tint(Color.ttAccent)
                                    .disabled(newProjectName.isEmpty || newProjectSlug.isEmpty || isCreating)
                                    Button("Annuler") {
                                        withAnimation { showCreateProject = false }
                                        newProjectName = ""; newProjectSlug = ""; newProjectColor = nil
                                    }
                                    .buttonStyle(.bordered)
                                }
                            }
                        }
                        .transition(.opacity.combined(with: .move(edge: .top)))
                    }

                    if vm.projects.isEmpty && !vm.isLoading {
                        TTCard {
                            VStack(spacing: 12) {
                                Image(systemName: "folder.badge.plus")
                                    .font(.system(size: 32))
                                    .foregroundStyle(Color.ttAccent)
                                Text("Vous n'avez pas encore de projet")
                                    .font(.system(size: 14, weight: .semibold))
                                Text("Créez votre premier projet pour commencer à suivre votre temps.")
                                    .font(.system(size: 12))
                                    .foregroundStyle(Color.ttMuted)
                                    .multilineTextAlignment(.center)
                                Button(action: { withAnimation { showCreateProject = true } }) {
                                    Text("Créer un projet")
                                        .font(.system(size: 12, weight: .semibold))
                                        .foregroundStyle(.white)
                                        .padding(.horizontal, 16).padding(.vertical, 8)
                                        .background(Color.ttAccent)
                                        .clipShape(RoundedRectangle(cornerRadius: 8))
                                }
                                .buttonStyle(.plain)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 16)
                        }
                    } else {
                        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                            ForEach(Array(vm.projects.enumerated()), id: \.element.id) { idx, project in
                                Button { onSelectProject(project) } label: {
                                    ProjectCardView(project: project, colorIndex: idx)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }

                // ── Activité récente ──────────────────────────────────────────
                VStack(alignment: .leading, spacing: 12) {
                    TTSectionLabel("Activité récente")
                    if vm.recentEntries.isEmpty {
                        Text("Aucune activité enregistrée")
                            .foregroundStyle(Color.ttMuted)
                            .font(.system(size: 13))
                    } else {
                        TTCard {
                            VStack(spacing: 0) {
                                HStack {
                                    Text("Date").frame(width: 90, alignment: .leading)
                                    Text("Tâche").frame(maxWidth: .infinity, alignment: .leading)
                                    Text("Projet").frame(width: 120, alignment: .leading)
                                    Text("Début").frame(width: 55, alignment: .trailing)
                                    Text("Fin").frame(width: 55, alignment: .trailing)
                                }
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(Color.ttMuted)
                                .padding(.horizontal, 4).padding(.bottom, 8)
                                Divider().background(Color.ttBorder)
                                ForEach(vm.recentEntries) { entry in
                                    Button(action: { editingEntry = entry }) {
                                        HStack {
                                            Text(entry.startedAt, style: .date)
                                                .frame(width: 90, alignment: .leading)
                                                .foregroundStyle(Color.ttMuted)
                                            Text(entry.branchName)
                                                .frame(maxWidth: .infinity, alignment: .leading)
                                                .fontWeight(.medium)
                                            Text(entry.projectName)
                                                .frame(width: 120, alignment: .leading)
                                                .foregroundStyle(Color.ttMuted)
                                            Text(entry.startedAt, style: .time)
                                                .frame(width: 55, alignment: .trailing)
                                                .monospacedDigit()
                                            Text(entry.endedAt, style: .time)
                                                .frame(width: 55, alignment: .trailing)
                                                .monospacedDigit()
                                            Image(systemName: "pencil")
                                                .font(.system(size: 11))
                                                .foregroundStyle(Color.ttMuted.opacity(0.5))
                                        }
                                        .font(.system(size: 13))
                                        .foregroundStyle(Color.ttText)
                                        .padding(.horizontal, 4).padding(.vertical, 10)
                                        .contentShape(Rectangle())
                                    }
                                    .buttonStyle(.plain)
                                    .background(Color.clear)
                                    .onHover { h in }
                                    if entry.id != vm.recentEntries.last?.id {
                                        Divider().background(Color.ttBorder)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            .padding(32)
        }
        .background(Color.ttBg)
        .overlay { if vm.isLoading { ProgressView() } }
        .sheet(isPresented: $showManualEntry) {
            ManualTimeEntryView(onSaved: { Task { await vm.load() } })
        }
        .sheet(item: $editingEntry) { entry in
            EditTimeEntrySheet(entry: entry, onSaved: {
                editingEntry = nil
                Task { await vm.load() }
            }, onDeleted: {
                editingEntry = nil
                Task { await vm.load() }
            })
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
                StatusBadge(label: "Actif")
            }
            .frame(maxWidth: .infinity, minHeight: 60, alignment: .leading)
        }
        .opacity(isHovered ? 0.85 : 1)
        .onHover { isHovered = $0 }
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
