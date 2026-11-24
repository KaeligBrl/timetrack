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
    @Published var isPaused = false
    @Published var allUsers: [ProjectMember] = []

    private var timer: AnyCancellable?
    private var pollTimer: AnyCancellable?
    private var startDate: Date?
    private var pausedAccumulated: Int = 0
    private var pausedBranchId: String? = nil

    private static let pauseKey = "tt_paused_timer"

    private struct PausedState: Codable {
        let branchId: String
        let accumulated: Int
    }

    private func savePauseState(branchId: String, accumulated: Int) {
        let state = PausedState(branchId: branchId, accumulated: accumulated)
        if let data = try? JSONEncoder().encode(state) {
            UserDefaults.standard.set(data, forKey: Self.pauseKey)
        }
    }

    private func restorePauseState() -> PausedState? {
        guard let data = UserDefaults.standard.data(forKey: Self.pauseKey),
              let state = try? JSONDecoder().decode(PausedState.self, from: data) else { return nil }
        return state
    }

    private func clearPauseState() {
        UserDefaults.standard.removeObject(forKey: Self.pauseKey)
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
            async let a = SupabaseService.shared.getActiveTimer()
            async let u = SupabaseService.shared.getAllUsers()
            projects = try await p
            allUsers = (try? await u) ?? []
            activeEntry = try await a
            if let entry = activeEntry {
                startDate = Self.parseDate(entry.started_at)
                startTick()
                TimerStateService.shared.isRunning = true
            } else if let saved = restorePauseState() {
                // Restore paused state from previous session
                pausedBranchId = saved.branchId
                pausedAccumulated = saved.accumulated
                elapsed = saved.accumulated
                isPaused = true
            }
        } catch {
            errorMessage = error.localizedDescription
        }
        startPolling()
    }

    // Poll Supabase every 5 s to pick up changes made from the web app
    private func startPolling() {
        pollTimer?.cancel()
        pollTimer = Timer.publish(every: 5, on: .main, in: .common)
            .autoconnect()
            .sink { [weak self] _ in
                guard let self else { return }
                Task { await self.refreshTimer() }
            }
    }

    func stopPolling() {
        pollTimer?.cancel()
        pollTimer = nil
    }

    private func refreshTimer() async {
        guard !isPaused else { return }
        do {
            let remote = try await SupabaseService.shared.getActiveTimer()
            let localId = activeEntry?.id
            let remoteId = remote?.id

            if remoteId != localId {
                // Remote state changed — update local state
                timer?.cancel()
                activeEntry = remote
                if let entry = remote {
                    pausedAccumulated = 0
                    startDate = Self.parseDate(entry.started_at)
                    startTick()
                    TimerStateService.shared.isRunning = true
                } else {
                    elapsed = 0
                    startDate = nil
                    TimerStateService.shared.isRunning = false
                }
            }
        } catch {
            // Ignore poll errors silently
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

    func createBranch(projectId: String, name: String, allocatedHours: Double, userId: String) async throws {
        let branchId = try await SupabaseService.shared.createBranch(projectId: projectId, name: name, allocatedHours: allocatedHours)
        if !userId.isEmpty {
            try? await SupabaseService.shared.assignUserToBranch(branchId: branchId, userId: userId)
        }
        branches[projectId] = try await SupabaseService.shared.getBranches(projectId: projectId)
    }

    func start(branch: Branch) async {
        do {
            try await SupabaseService.shared.startTimer(branchId: branch.id)
            activeEntry = try await SupabaseService.shared.getActiveTimer()
            startDate = Self.parseDate(activeEntry?.started_at ?? "")
            startTick()
            selectedProject = nil
            TimerStateService.shared.isRunning = true
        } catch {
            errorMessage = "Impossible de démarrer le timer"
        }
    }

    func stop() async {
        do {
            if !isPaused { try await SupabaseService.shared.stopTimer() }
            activeEntry = nil
            timer?.cancel()
            elapsed = 0
            isPaused = false
            pausedAccumulated = 0
            pausedBranchId = nil
            clearPauseState()
            TimerStateService.shared.isRunning = false
        } catch {
            errorMessage = "Impossible d'arrêter le timer"
        }
    }

    func pause() async {
        guard !isPaused, let entry = activeEntry else { return }
        do {
            try await SupabaseService.shared.stopTimer()
            pausedAccumulated = elapsed
            pausedBranchId = entry.branch_id
            savePauseState(branchId: entry.branch_id, accumulated: elapsed)
            timer?.cancel()
            activeEntry = nil
            isPaused = true
            TimerStateService.shared.isRunning = false
        } catch {
            errorMessage = "Impossible de mettre en pause"
        }
    }

    func resume() async {
        guard isPaused, let branchId = pausedBranchId else { return }
        do {
            try await SupabaseService.shared.startTimer(branchId: branchId)
            activeEntry = try await SupabaseService.shared.getActiveTimer()
            startDate = Date()
            isPaused = false
            clearPauseState()
            startTick()
            TimerStateService.shared.isRunning = true
        } catch {
            errorMessage = "Impossible de reprendre le timer"
        }
    }

    private func startTick() {
        timer?.cancel()
        let accumulated = pausedAccumulated
        timer = Timer.publish(every: 1, on: .main, in: .common)
            .autoconnect()
            .sink { [weak self] _ in
                guard let self, let start = self.startDate else { return }
                self.elapsed = accumulated + Int(Date().timeIntervalSince(start))
            }
    }
}
