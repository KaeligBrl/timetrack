import Foundation
import Combine

@MainActor
class TimerViewModel: ObservableObject {
    @Published var projects: [Project] = []
    @Published var branches: [String: [Branch]] = [:]
    @Published var activeEntry: TimeEntry? = nil
    @Published var elapsed: Int = 0
    @Published var selectedProject: String? = nil
    @Published var loadingBranches: String? = nil
    @Published var isLoading = false
    @Published var errorMessage: String? = nil

    private var timer: AnyCancellable?
    private var startDate: Date?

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
            async let a = SupabaseService.shared.getActiveTimer()
            projects = try await p
            activeEntry = try await a
            if let entry = activeEntry {
                startDate = Self.parseDate(entry.started_at)
                startTick()
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func loadBranches(project: Project) async {
        guard branches[project.id] == nil else { return }
        loadingBranches = project.id
        do {
            branches[project.id] = try await SupabaseService.shared.getBranches(projectId: project.id)
        } catch {}
        loadingBranches = nil
    }

    func start(branch: Branch) async {
        do {
            try await SupabaseService.shared.startTimer(branchId: branch.id)
            activeEntry = try await SupabaseService.shared.getActiveTimer()
            startDate = Self.parseDate(activeEntry?.started_at ?? "")
            startTick()
            selectedProject = nil
        } catch {
            errorMessage = "Impossible de démarrer le timer"
        }
    }

    func stop() async {
        do {
            try await SupabaseService.shared.stopTimer()
            activeEntry = nil
            timer?.cancel()
            elapsed = 0
        } catch {
            errorMessage = "Impossible d'arrêter le timer"
        }
    }

    private func startTick() {
        timer?.cancel()
        timer = Timer.publish(every: 1, on: .main, in: .common)
            .autoconnect()
            .sink { [weak self] _ in
                guard let self, let start = self.startDate else { return }
                self.elapsed = Int(Date().timeIntervalSince(start))
            }
    }
}
