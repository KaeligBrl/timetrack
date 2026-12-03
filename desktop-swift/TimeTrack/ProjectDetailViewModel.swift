import Foundation
import Combine

@MainActor
class ProjectDetailViewModel: ObservableObject {
    @Published var project: Project?
    @Published var branches: [BranchWithStats] = []
    @Published var members: [ProjectMember] = []
    @Published var history: [HistoryEntry] = []
    @Published var isLoading = false
    @Published var errorMessage: String?
    @Published var newBranchName = ""
    @Published var newBranchHours = ""
    @Published var newBranchBudget = ""
    @Published var newBranchAssignedUserId: String = ""
    @Published var newBranchColor: String? = nil
    @Published var allUsers: [ProjectMember] = []
    @Published var isSaving = false
    @Published var saveSuccess = false
    @Published var showDeleteConfirm = false
    @Published var showCompleteConfirm = false
    @Published var showReactivateConfirm = false
    @Published var isCompleting = false
    @Published var completionSummary: SupabaseService.ProjectTimeSummary? = nil
    @Published var tauxHorairePerso: Double? = nil

    let projectId: String
    let projectName: String

    init(projectId: String, projectName: String, project: Project? = nil) {
        self.projectId = projectId
        self.projectName = projectName
        self.project = project
    }

    func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            async let branchesTask = SupabaseService.shared.getBranchesWithAssignments(projectId: projectId)
            async let membersTask = SupabaseService.shared.getProjectMembers(projectId: projectId)
            async let historyTask = SupabaseService.shared.getProjectHistory(projectId: projectId)
            async let usersTask = SupabaseService.shared.getAllUsers()
            async let prefsTask = SupabaseService.shared.getPreferences()

            var rawBranches = try await branchesTask
            members = try await membersTask
            history = try await historyTask
            allUsers = (try? await usersTask) ?? []
            tauxHorairePerso = (try? await prefsTask)?.tauxHoraire

            let ids = rawBranches.map { $0.id }
            let secsMap = try await SupabaseService.shared.getCompletedSecondsPerBranch(branchIds: ids)
            for i in rawBranches.indices {
                rawBranches[i].logged_seconds = secsMap[rawBranches[i].id] ?? 0
            }
            branches = rawBranches

            // Charger le delta si projet terminé
            if project?.status == "completed" {
                completionSummary = try? await SupabaseService.shared.getProjectTimeSummary(projectId: projectId)
            }

            // Detect active timer or restore pause state
            if let active = try? await SupabaseService.shared.getActiveTimer(),
               rawBranches.contains(where: { $0.id == active.branch_id }) {
                activeTimerBranchId = active.branch_id
                activeStartedAt = parseDate(active.started_at)
                startTick()
            } else if let saved = restorePauseState(),
                      rawBranches.contains(where: { $0.id == saved.branchId }) {
                isPaused = true
                pausedBranchId = saved.branchId
                pausedAccumulated = saved.accumulated
                elapsed = saved.accumulated
                activeTimerBranchId = nil
            } else {
                activeTimerBranchId = nil
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func createBranch() async {
        guard !newBranchName.isEmpty, let hours = Double(newBranchHours.replacingOccurrences(of: ",", with: ".")) else {
            errorMessage = "Nom et heures requis"
            return
        }
        let budget = newBranchBudget.isEmpty ? nil : Double(newBranchBudget.replacingOccurrences(of: ",", with: "."))
        isSaving = true
        defer { isSaving = false }
        do {
            let branchId = try await SupabaseService.shared.createBranch(projectId: projectId, name: newBranchName, allocatedHours: hours, color: newBranchColor, budgetHt: budget)
            if !newBranchAssignedUserId.isEmpty {
                try? await SupabaseService.shared.assignUserToBranch(branchId: branchId, userId: newBranchAssignedUserId)
            }
            newBranchName = ""
            newBranchHours = ""
            newBranchBudget = ""
            newBranchAssignedUserId = ""
            newBranchColor = nil
            saveSuccess = true
            await load()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func completeProject(onCompleted: @escaping () -> Void) async {
        isCompleting = true
        defer { isCompleting = false }
        do {
            try await SupabaseService.shared.completeProject(projectId: projectId)
            onCompleted()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func reactivateProject(onReactivated: @escaping () -> Void) async {
        isCompleting = true
        defer { isCompleting = false }
        do {
            try await SupabaseService.shared.reactivateProject(projectId: projectId)
            onReactivated()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func deleteProject(onDeleted: @escaping () -> Void) async {
        do {
            try await SupabaseService.shared.deleteProject(projectId: projectId)
            onDeleted()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    // ── Timer ─────────────────────────────────────────────────────────────────

    @Published var startingBranchId: String? = nil
    @Published var timerError: String? = nil
    @Published var activeTimerBranchId: String? = nil
    @Published var isPaused = false
    @Published var elapsed: Int = 0

    private var tickTimer: AnyCancellable?
    private var activeStartedAt: Date?
    private var pausedAccumulated: Int = 0
    @Published var pausedBranchId: String? = nil

    private static let pauseKey = "tt_paused_timer"

    private struct PausedState: Codable {
        let branchId: String
        let accumulated: Int
    }

    private func savePauseState(branchId: String, accumulated: Int) {
        if let data = try? JSONEncoder().encode(PausedState(branchId: branchId, accumulated: accumulated)) {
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

    private func parseDate(_ str: String) -> Date? {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: str) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: str)
    }

    private func startTick() {
        tickTimer?.cancel()
        let acc = pausedAccumulated
        tickTimer = Timer.publish(every: 1, on: .main, in: .common)
            .autoconnect()
            .sink { [weak self] _ in
                guard let self, let start = self.activeStartedAt else { return }
                self.elapsed = acc + Int(Date().timeIntervalSince(start))
            }
    }

    func startTimer(branchId: String) async {
        startingBranchId = branchId
        timerError = nil
        defer { startingBranchId = nil }
        do {
            try await SupabaseService.shared.startTimer(branchId: branchId)
            if let active = try? await SupabaseService.shared.getActiveTimer() {
                activeStartedAt = parseDate(active.started_at)
            } else {
                activeStartedAt = Date()
            }
            pausedAccumulated = 0
            activeTimerBranchId = branchId
            isPaused = false
            startTick()
        } catch {
            timerError = "Impossible de démarrer le timer"
        }
    }

    func pauseTimer() async {
        guard let branchId = activeTimerBranchId else { return }
        timerError = nil
        do {
            try await SupabaseService.shared.stopTimer()
            pausedAccumulated = elapsed
            pausedBranchId = branchId
            savePauseState(branchId: branchId, accumulated: elapsed)
            tickTimer?.cancel()
            activeTimerBranchId = nil
            isPaused = true
        } catch {
            timerError = "Impossible de mettre en pause"
        }
    }

    func resumeTimer() async {
        guard isPaused, let branchId = pausedBranchId else { return }
        timerError = nil
        do {
            try await SupabaseService.shared.startTimer(branchId: branchId)
            if let active = try? await SupabaseService.shared.getActiveTimer() {
                activeStartedAt = parseDate(active.started_at)
            } else {
                activeStartedAt = Date()
            }
            activeTimerBranchId = branchId
            isPaused = false
            clearPauseState()
            startTick()
        } catch {
            timerError = "Impossible de reprendre le timer"
        }
    }

    func stopTimer() async {
        timerError = nil
        do {
            if !isPaused { try await SupabaseService.shared.stopTimer() }
            tickTimer?.cancel()
            activeTimerBranchId = nil
            isPaused = false
            elapsed = 0
            pausedAccumulated = 0
            pausedBranchId = nil
            clearPauseState()
        } catch {
            timerError = "Impossible d'arrêter le timer"
        }
    }

    // ── Stats globales projet ─────────────────────────────────────────────────

    var totalAllocatedSeconds: Int { branches.reduce(0) { $0 + $1.allocatedSeconds } }
    var totalLoggedSeconds: Int    { branches.reduce(0) { $0 + $1.logged_seconds } }
    var consumedPct: Int {
        guard totalAllocatedSeconds > 0 else { return 0 }
        return min(100, Int(Double(totalLoggedSeconds) / Double(totalAllocatedSeconds) * 100))
    }

    func formatDuration(_ seconds: Int) -> String {
        let h = seconds / 3600
        let m = (seconds % 3600) / 60
        if h > 0 { return "\(h)h \(String(format: "%02d", m))m" }
        return "\(m)m"
    }
}
