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
                ProjectDetailView(projectId: p.id, projectName: p.name)
                    .id(p.id)
            case .timer:
                TimerPageView()
            case .profile:
                ProfileView()
            case .settings:
                SettingsView()
            }
        }
        .task { await vm.load() }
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
                Label("Timer", systemImage: "clock")
                    .tag(SidebarItem.timer)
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
    @State private var showCreateProject = false
    @State private var newProjectName = ""
    @State private var newProjectSlug = ""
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
                                HStack(spacing: 10) {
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
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text("Slug").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.ttMuted)
                                        TextField("slug", text: $newProjectSlug)
                                            .textFieldStyle(.roundedBorder)
                                            .frame(maxWidth: 160)
                                    }
                                }
                                if let err = createError {
                                    Text(err).font(.system(size: 11)).foregroundStyle(.red)
                                }
                                HStack(spacing: 8) {
                                    Button("Créer") {
                                        Task {
                                            isCreating = true; defer { isCreating = false }
                                            do {
                                                try await SupabaseService.shared.createProject(name: newProjectName, slug: newProjectSlug)
                                                newProjectName = ""; newProjectSlug = ""
                                                withAnimation { showCreateProject = false }
                                                await vm.load()
                                            } catch { createError = "Impossible de créer le projet" }
                                        }
                                    }
                                    .buttonStyle(.borderedProminent).tint(Color.ttAccent)
                                    .disabled(newProjectName.isEmpty || newProjectSlug.isEmpty || isCreating)
                                    Button("Annuler") {
                                        withAnimation { showCreateProject = false }
                                        newProjectName = ""; newProjectSlug = ""
                                    }
                                    .buttonStyle(.bordered)
                                }
                            }
                        }
                        .transition(.opacity.combined(with: .move(edge: .top)))
                    }

                    if vm.projects.isEmpty && !vm.isLoading {
                        Text("Aucun projet actif")
                            .foregroundStyle(Color.ttMuted)
                            .font(.system(size: 13))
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
                                    Text("Date").frame(width: 100, alignment: .leading)
                                    Text("Tâche").frame(maxWidth: .infinity, alignment: .leading)
                                    Text("Projet").frame(width: 140, alignment: .leading)
                                    Text("Durée").frame(width: 70, alignment: .trailing)
                                }
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(Color.ttMuted)
                                .padding(.horizontal, 4).padding(.bottom, 8)
                                Divider().background(Color.ttBorder)
                                ForEach(vm.recentEntries) { entry in
                                    HStack {
                                        Text(entry.startedAt, style: .date)
                                            .frame(width: 100, alignment: .leading)
                                            .foregroundStyle(Color.ttMuted)
                                        Text(entry.branchName)
                                            .frame(maxWidth: .infinity, alignment: .leading)
                                            .fontWeight(.medium)
                                        Text(entry.projectName)
                                            .frame(width: 140, alignment: .leading)
                                            .foregroundStyle(Color.ttMuted)
                                        Text(vm.formatDuration(entry.durationSeconds))
                                            .frame(width: 70, alignment: .trailing)
                                            .fontWeight(.semibold).monospacedDigit()
                                    }
                                    .font(.system(size: 13))
                                    .foregroundStyle(Color.ttText)
                                    .padding(.horizontal, 4).padding(.vertical, 10)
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
                    AvatarView(name: project.name, size: 32, colorIndex: colorIndex)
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
