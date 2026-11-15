import SwiftUI

// ── Enum de navigation ────────────────────────────────────────────────────────

enum SidebarItem: Hashable {
    case dashboard
    case project(Project)
    case timer
    case profile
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
                        Label(project.name, systemImage: "folder")
                            .tag(SidebarItem.project(project))
                    }
                }
            }

            Section {
                Label("Mon profil", systemImage: "person.circle")
                    .tag(SidebarItem.profile)
            }
        }
        .listStyle(.sidebar)
        .safeAreaInset(edge: .bottom) {
            // Footer profil + déconnexion
            VStack(spacing: 0) {
                Divider()
                HStack(spacing: 8) {
                    Circle()
                        .fill(Color.teal)
                        .frame(width: 26, height: 26)
                        .overlay(
                            Text(String(profileVm.displayName.prefix(1)).uppercased())
                                .font(.system(size: 11, weight: .bold))
                                .foregroundStyle(.white)
                        )
                    Text(profileVm.displayName)
                        .font(.system(size: 12))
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
                .padding(.vertical, 8)
            }
        }
        .task { await profileVm.load() }
    }
}

// ── Dashboard home ────────────────────────────────────────────────────────────

struct DashboardHomeView: View {
    @ObservedObject var vm: DashboardViewModel
    let onSelectProject: (Project) -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {

                VStack(alignment: .leading, spacing: 4) {
                    Text("Dashboard")
                        .font(.largeTitle.bold())
                    Text("Vue d'ensemble de votre activité")
                        .foregroundStyle(.secondary)
                }

                HStack(spacing: 16) {
                    KpiCard(label: "Aujourd'hui",    value: vm.formatDuration(vm.todaySeconds), icon: "clock.fill",   color: .teal)
                    KpiCard(label: "Cette semaine",  value: vm.formatDuration(vm.weekSeconds),  icon: "calendar",     color: .teal)
                    KpiCard(label: "Projets actifs", value: "\(vm.projects.count)",             icon: "folder.fill",  color: .teal)
                }

                VStack(alignment: .leading, spacing: 12) {
                    Text("Mes projets").font(.headline)
                    if vm.projects.isEmpty && !vm.isLoading {
                        Text("Aucun projet actif").foregroundStyle(.secondary).font(.subheadline)
                    } else {
                        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                            ForEach(vm.projects) { project in
                                Button { onSelectProject(project) } label: { ProjectCardView(project: project) }
                                    .buttonStyle(.plain)
                            }
                        }
                    }
                }

                VStack(alignment: .leading, spacing: 12) {
                    Text("Activité récente").font(.headline)
                    if vm.recentEntries.isEmpty {
                        Text("Aucune activité enregistrée").foregroundStyle(.secondary).font(.subheadline)
                    } else {
                        Table(vm.recentEntries) {
                            TableColumn("Tâche")   { e in Text(e.branchName).font(.system(size: 13)) }
                            TableColumn("Projet")  { e in Text(e.projectName).font(.system(size: 13)).foregroundStyle(.secondary) }
                            TableColumn("Date")    { e in Text(e.startedAt, style: .date).font(.system(size: 13)).foregroundStyle(.secondary) }
                            TableColumn("Durée")   { e in Text(vm.formatDuration(e.durationSeconds)).font(.system(size: 13, design: .monospaced).bold()).monospacedDigit() }
                        }
                        .frame(minHeight: 300)
                    }
                }
            }
            .padding(32)
        }
        .overlay { if vm.isLoading { ProgressView() } }
    }
}

// ── KPI Card ──────────────────────────────────────────────────────────────────

struct KpiCard: View {
    let label: String; let value: String; let icon: String; let color: Color
    var body: some View {
        GroupBox {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text(label.uppercased()).font(.system(size: 10, weight: .semibold)).foregroundStyle(.secondary).tracking(0.8)
                    Spacer()
                    Image(systemName: icon).foregroundStyle(color).font(.system(size: 13))
                }
                Text(value).font(.system(size: 24, weight: .bold)).monospacedDigit()
            }
            .padding(4)
        }
    }
}

// ── Project Card ──────────────────────────────────────────────────────────────

struct ProjectCardView: View {
    let project: Project
    var body: some View {
        GroupBox {
            VStack(alignment: .leading, spacing: 6) {
                Text(project.name).font(.system(size: 13, weight: .semibold)).lineLimit(2)
                Spacer()
                HStack {
                    Text("Actif").font(.system(size: 11, weight: .medium)).foregroundStyle(.teal)
                        .padding(.horizontal, 7).padding(.vertical, 2)
                        .background(Color.teal.opacity(0.1)).clipShape(Capsule())
                    Spacer()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading).padding(4)
        }
        .frame(height: 80)
    }
}
