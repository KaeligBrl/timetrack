import Foundation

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
    @Published var isSaving = false
    @Published var saveSuccess = false

    let projectId: String
    let projectName: String

    init(projectId: String, projectName: String) {
        self.projectId = projectId
        self.projectName = projectName
    }

    func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            async let branchesTask = SupabaseService.shared.getBranchesWithAssignments(projectId: projectId)
            async let membersTask = SupabaseService.shared.getProjectMembers(projectId: projectId)
            async let historyTask = SupabaseService.shared.getProjectHistory(projectId: projectId)

            var rawBranches = try await branchesTask
            members = try await membersTask
            history = try await historyTask

            // Calculer logged_seconds pour chaque branche
            let ids = rawBranches.map { $0.id }
            let secsMap = try await SupabaseService.shared.getCompletedSecondsPerBranch(branchIds: ids)
            for i in rawBranches.indices {
                rawBranches[i].logged_seconds = secsMap[rawBranches[i].id] ?? 0
            }
            branches = rawBranches
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func createBranch() async {
        guard !newBranchName.isEmpty, let hours = Double(newBranchHours.replacingOccurrences(of: ",", with: ".")) else {
            errorMessage = "Nom et heures requis"
            return
        }
        isSaving = true
        defer { isSaving = false }
        do {
            try await SupabaseService.shared.createBranch(projectId: projectId, name: newBranchName, allocatedHours: hours)
            newBranchName = ""
            newBranchHours = ""
            saveSuccess = true
            await load()
        } catch {
            errorMessage = "Impossible de créer la tâche"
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
