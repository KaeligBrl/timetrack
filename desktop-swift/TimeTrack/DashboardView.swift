import SwiftUI

struct DashboardView: View {
    @StateObject private var vm = DashboardViewModel()
    @State private var selectedProject: Project? = nil

    var body: some View {
        NavigationSplitView {
            // ── Sidebar ──
            List(selection: $selectedProject) {
                Section("Vue d'ensemble") {
                    Label("Dashboard", systemImage: "square.grid.2x2")
                        .tag(Project?.none as Project?)
                }
                Section("Projets") {
                    ForEach(vm.projects) { project in
                        Label(project.name, systemImage: "folder")
                            .tag(project as Project?)
                    }
                }
            }
            .listStyle(.sidebar)
            .navigationSplitViewColumnWidth(min: 180, ideal: 220)
        } detail: {
            if let project = selectedProject {
                ProjectDetailView(projectId: project.id, projectName: project.name)
                    .id(project.id)
            } else {
                DashboardHomeView(vm: vm, onSelectProject: { p in selectedProject = p })
            }
        }
        .task { await vm.load() }
    }
}

// ── Home (vue par défaut) ─────────────────────────────────────────────────────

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
                    KpiCard(label: "Aujourd'hui",
                            value: vm.formatDuration(vm.todaySeconds),
                            icon: "clock.fill", color: .teal)
                    KpiCard(label: "Cette semaine",
                            value: vm.formatDuration(vm.weekSeconds),
                            icon: "calendar", color: .teal)
                    KpiCard(label: "Projets actifs",
                            value: "\(vm.projects.count)",
                            icon: "folder.fill", color: .teal)
                }

                VStack(alignment: .leading, spacing: 12) {
                    Text("Mes projets")
                        .font(.headline)
                    if vm.projects.isEmpty && !vm.isLoading {
                        Text("Aucun projet actif")
                            .foregroundStyle(.secondary)
                            .font(.subheadline)
                    } else {
                        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                            ForEach(vm.projects) { project in
                                Button { onSelectProject(project) } label: {
                                    ProjectCardView(project: project)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }

                VStack(alignment: .leading, spacing: 12) {
                    Text("Activité récente")
                        .font(.headline)
                    if vm.recentEntries.isEmpty {
                        Text("Aucune activité enregistrée")
                            .foregroundStyle(.secondary)
                            .font(.subheadline)
                    } else {
                        Table(vm.recentEntries) {
                            TableColumn("Tâche")   { e in Text(e.branchName).font(.system(size: 13)) }
                            TableColumn("Projet")  { e in Text(e.projectName).font(.system(size: 13)).foregroundStyle(.secondary) }
                            TableColumn("Date")    { e in Text(e.startedAt, style: .date).font(.system(size: 13)).foregroundStyle(.secondary) }
                            TableColumn("Durée")   { e in
                                Text(vm.formatDuration(e.durationSeconds))
                                    .font(.system(size: 13, design: .monospaced).bold())
                                    .monospacedDigit()
                            }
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
    let label: String
    let value: String
    let icon: String
    let color: Color

    var body: some View {
        GroupBox {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text(label.uppercased())
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(.secondary)
                        .tracking(0.8)
                    Spacer()
                    Image(systemName: icon)
                        .foregroundStyle(color)
                        .font(.system(size: 13))
                }
                Text(value)
                    .font(.system(size: 24, weight: .bold))
                    .monospacedDigit()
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
                Text(project.name)
                    .font(.system(size: 13, weight: .semibold))
                    .lineLimit(2)
                Spacer()
                HStack {
                    Text("Actif")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(.teal)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 2)
                        .background(Color.teal.opacity(0.1))
                        .clipShape(Capsule())
                    Spacer()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(4)
        }
        .frame(height: 80)
    }
}
