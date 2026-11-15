import SwiftUI

func openProjectWindow(project: Project) {
    let window = NSWindow(
        contentRect: NSRect(x: 0, y: 0, width: 1100, height: 700),
        styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
        backing: .buffered,
        defer: false
    )
    window.title = project.name
    window.center()
    window.minSize = NSSize(width: 800, height: 500)
    window.contentViewController = NSHostingController(
        rootView: ProjectDetailView(projectId: project.id, projectName: project.name)
    )
    window.makeKeyAndOrderFront(nil)
    window.orderFrontRegardless()
    NSApp.activate(ignoringOtherApps: true)
}

struct DashboardView: View {
    @StateObject private var vm = DashboardViewModel()

    var body: some View {
        NavigationSplitView {
            // ── Sidebar ──
            List {
                Label("Dashboard", systemImage: "square.grid.2x2")
                Label("Projets", systemImage: "list.bullet")
                Label("Timers", systemImage: "clock")
            }
            .listStyle(.sidebar)
            .navigationSplitViewColumnWidth(min: 180, ideal: 200)
        } detail: {
            // ── Contenu principal ──
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {

                    // Header
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Dashboard")
                            .font(.largeTitle.bold())
                        Text("Vue d'ensemble de votre activité")
                            .foregroundStyle(.secondary)
                    }

                    // KPI cards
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

                    // Projets
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Mes projets")
                            .font(.headline)
                        if vm.projects.isEmpty {
                            Text("Aucun projet actif")
                                .foregroundStyle(.secondary)
                                .font(.subheadline)
                        } else {
                            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                                ForEach(vm.projects) { project in
                                    Button(action: {
                                        openProjectWindow(project: project)
                                    }) {
                                        ProjectCardView(project: project)
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                    }

                    // Activité récente
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Activité récente")
                            .font(.headline)

                        if vm.recentEntries.isEmpty {
                            Text("Aucune activité enregistrée")
                                .foregroundStyle(.secondary)
                                .font(.subheadline)
                        } else {
                            Table(vm.recentEntries) {
                                TableColumn("Tâche") { entry in
                                    Text(entry.branchName)
                                        .font(.system(size: 13))
                                }
                                TableColumn("Projet") { entry in
                                    Text(entry.projectName)
                                        .font(.system(size: 13))
                                        .foregroundStyle(.secondary)
                                }
                                TableColumn("Date") { entry in
                                    Text(entry.startedAt, style: .date)
                                        .font(.system(size: 13))
                                        .foregroundStyle(.secondary)
                                }
                                TableColumn("Durée") { entry in
                                    Text(vm.formatDuration(entry.durationSeconds))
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
            .background(Color(NSColor.windowBackgroundColor))
        }
        .task { await vm.load() }
        .overlay {
            if vm.isLoading {
                ProgressView()
            }
        }
    }
}

// ── KPI Card ─────────────────────────────────────────────────────────────────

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
                    .font(.system(size: 24, weight: .bold, design: .default))
                    .monospacedDigit()
            }
            .padding(4)
        }
    }
}

// ── Project Card ─────────────────────────────────────────────────────────────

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
