import Foundation
import Combine

struct ProjectTimeTotal: Identifiable {
    let id: String
    let name: String
    let totalSeconds: Int
}

struct TimeEntryRow: Identifiable {
    let id: String
    let branchName: String
    let projectName: String
    let startedAt: Date
    let endedAt: Date
    let durationSeconds: Int
}

@MainActor
class DashboardViewModel: ObservableObject {
    @Published var projects: [Project] = []
    @Published var recentEntries: [TimeEntryRow] = []
    @Published var projectTimeTotals: [ProjectTimeTotal] = []
    @Published var completedProjectSummaries: [String: SupabaseService.ProjectTimeSummary] = [:]
    @Published var todaySeconds: Int = 0
    @Published var weekSeconds: Int = 0
    @Published var isLoading = false
    @Published var dismissedOnboarding = false

    private var timerObserver: AnyCancellable?

    func startObservingTimer() {
        timerObserver = TimerStateService.shared.$isRunning
            .dropFirst()
            .removeDuplicates()
            .sink { [weak self] _ in
                guard let self else { return }
                Task { await self.load() }
            }
    }

    private static func parseDate(_ str: String) -> Date? {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: str) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: str)
    }

    func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            async let p = SupabaseService.shared.getProjects()
            async let e = SupabaseService.shared.getRecentEntries()
            let loadedProjects = try await p
            projects = loadedProjects
            // Charger le delta pour les projets terminés
            var summaries: [String: SupabaseService.ProjectTimeSummary] = [:]
            for proj in loadedProjects where proj.status == "completed" {
                if let s = try? await SupabaseService.shared.getProjectTimeSummary(projectId: proj.id) {
                    summaries[proj.id] = s
                }
            }
            completedProjectSummaries = summaries
            let raw = try await e

            // Parser les entrées
            let rows: [TimeEntryRow] = raw.compactMap { entry in
                guard let ended = entry.ended_at,
                      let start = Self.parseDate(entry.started_at),
                      let endDate = Self.parseDate(ended) else { return nil }
                let duration: Int
                if let d = entry.duration_seconds, d > 0 {
                    duration = d
                } else {
                    duration = max(0, Int(endDate.timeIntervalSince(start)))
                }
                return TimeEntryRow(
                    id: entry.id,
                    branchName: entry.branches?.name ?? "—",
                    projectName: entry.branches?.projects?.name ?? "—",
                    startedAt: start,
                    endedAt: endDate,
                    durationSeconds: duration
                )
            }.sorted { $0.startedAt > $1.startedAt }

            recentEntries = rows

            // Temps par projet
            var totalsMap: [String: (name: String, seconds: Int)] = [:]
            for row in rows {
                let key = row.projectName
                totalsMap[key, default: (name: row.projectName, seconds: 0)].seconds += row.durationSeconds
            }
            projectTimeTotals = totalsMap.map { ProjectTimeTotal(id: $0.key, name: $0.value.name, totalSeconds: $0.value.seconds) }
                .sorted { $0.totalSeconds > $1.totalSeconds }

            // KPI today
            let cal = Calendar.current
            todaySeconds = rows
                .filter { cal.isDateInToday($0.startedAt) }
                .reduce(0) { $0 + $1.durationSeconds }

            // KPI week
            let weekStart = cal.date(from: cal.dateComponents([.yearForWeekOfYear, .weekOfYear], from: Date()))!
            weekSeconds = rows
                .filter { $0.startedAt >= weekStart }
                .reduce(0) { $0 + $1.durationSeconds }

        } catch {
            print("Dashboard load error:", error)
        }
    }

    func formatDuration(_ seconds: Int) -> String {
        let h = seconds / 3600
        let m = (seconds % 3600) / 60
        let s = seconds % 60
        if h > 0 { return String(format: "%dh %02dm", h, m) }
        return String(format: "%dm %02ds", m, s)
    }
}
