import Foundation

@MainActor
class SupabaseService: ObservableObject {
    static let shared = SupabaseService()

    let baseURL = "https://frfafhaxyfmlokvanudm.supabase.co"
    let anonKey = "sb_publishable_xsRv-yqRkRGJVnW0QK-5-Q_VLf3mYuS"

    @Published var accessToken: String? = nil
    @Published var isLoggedIn: Bool = false

    private init() {
        accessToken = UserDefaults.standard.string(forKey: "tt_access_token")
        isLoggedIn = accessToken != nil
    }

    // ── Auth ──────────────────────────────────────────────────────────────────

    func signIn(email: String, password: String) async throws {
        let url = URL(string: "\(baseURL)/auth/v1/token?grant_type=password")!
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(anonKey, forHTTPHeaderField: "apikey")
        req.httpBody = try JSONEncoder().encode(["email": email, "password": password])

        let (data, _) = try await URLSession.shared.data(for: req)
        let auth = try JSONDecoder().decode(AuthResponse.self, from: data)
        accessToken = auth.access_token
        isLoggedIn = true
        UserDefaults.standard.set(auth.access_token, forKey: "tt_access_token")
    }

    func signOut() {
        accessToken = nil
        isLoggedIn = false
        UserDefaults.standard.removeObject(forKey: "tt_access_token")
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private func authHeaders() -> [String: String] {
        guard let token = accessToken else { return [:] }
        return [
            "apikey": anonKey,
            "Authorization": "Bearer \(token)",
            "Content-Type": "application/json"
        ]
    }

    private func get<T: Decodable>(_ path: String) async throws -> T {
        var req = URLRequest(url: URL(string: "\(baseURL)\(path)")!)
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        let (data, _) = try await URLSession.shared.data(for: req)
        return try JSONDecoder().decode(T.self, from: data)
    }

    private func post(_ path: String, body: [String: String] = [:]) async throws -> Data {
        var req = URLRequest(url: URL(string: "\(baseURL)\(path)")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.httpBody = try JSONEncoder().encode(body)
        let (data, _) = try await URLSession.shared.data(for: req)
        return data
    }

    // ── Profil ────────────────────────────────────────────────────────────────

    func getProfile() async throws -> UserProfile? {
        let profiles: [UserProfile] = try await get("/rest/v1/profiles?select=id,first_name,last_name,full_name,email&limit=1")
        return profiles.first
    }

    func updateProfile(firstName: String, lastName: String) async throws {
        guard let token = accessToken else { return }
        // On a besoin de l'user id — on le récupère depuis le token JWT
        let parts = token.split(separator: ".")
        guard parts.count >= 2,
              let data = Data(base64Encoded: String(parts[1]).paddedBase64),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let userId = json["sub"] as? String else { return }
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/profiles?id=eq.\(userId)")!)
        req.httpMethod = "PATCH"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        let body: [String: String] = ["first_name": firstName, "last_name": lastName]
        req.httpBody = try JSONEncoder().encode(body)
        _ = try await URLSession.shared.data(for: req)
    }

    // ── Projets ───────────────────────────────────────────────────────────────

    func getProjects() async throws -> [Project] {
        try await get("/rest/v1/projects?select=id,name,slug,status&status=eq.active&order=name")
    }

    func getBranches(projectId: String) async throws -> [Branch] {
        try await get("/rest/v1/branches?select=id,name,project_id,projects(name)&project_id=eq.\(projectId)&order=name")
    }

    // ── Project detail ────────────────────────────────────────────────────────

    func getProjectBySlug(slug: String) async throws -> Project? {
        let projects: [Project] = try await get("/rest/v1/projects?select=id,name,slug,status&slug=eq.\(slug)&limit=1")
        return projects.first
    }

    func getBranchesWithAssignments(projectId: String) async throws -> [BranchWithStats] {
        let encoded = projectId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? projectId
        let raw: [[String: Any]] = try await getRaw("/rest/v1/branches?select=id,name,project_id,allocated_hours,branch_assignments(user_id,profiles(first_name,last_name,full_name))&project_id=eq.\(encoded)&order=name")

        return raw.compactMap { dict -> BranchWithStats? in
            guard let id = dict["id"] as? String,
                  let name = dict["name"] as? String,
                  let project_id = dict["project_id"] as? String else { return nil }
            let allocated_hours = dict["allocated_hours"] as? Double
            let assignmentsRaw = dict["branch_assignments"] as? [[String: Any]] ?? []
            let assignments: [BranchWithStats.BranchAssignment] = assignmentsRaw.compactMap { a in
                guard let uid = a["user_id"] as? String else { return nil }
                let profile = a["profiles"] as? [String: Any]
                let p = BranchWithStats.BranchAssignment.AssigneeProfile(
                    first_name: profile?["first_name"] as? String,
                    last_name: profile?["last_name"] as? String,
                    full_name: profile?["full_name"] as? String
                )
                return BranchWithStats.BranchAssignment(user_id: uid, profiles: p)
            }
            return BranchWithStats(id: id, name: name, project_id: project_id,
                                   allocated_hours: allocated_hours,
                                   branch_assignments: assignments)
        }
    }

    func getCompletedSecondsPerBranch(branchIds: [String]) async throws -> [String: Int] {
        guard !branchIds.isEmpty else { return [:] }
        let inClause = branchIds.map { "\"\($0)\"" }.joined(separator: ",")
        let entries: [[String: Any]] = try await getRaw(
            "/rest/v1/time_entries?select=branch_id,duration_seconds&branch_id=in.(\(inClause))&ended_at=not.is.null"
        )
        var result: [String: Int] = [:]
        for e in entries {
            guard let bid = e["branch_id"] as? String, let secs = e["duration_seconds"] as? Int else { continue }
            result[bid, default: 0] += secs
        }
        return result
    }

    func getProjectMembers(projectId: String) async throws -> [ProjectMember] {
        let memberships: [[String: Any]] = try await getRaw("/rest/v1/project_members?select=user_id&project_id=eq.\(projectId)")
        let userIds = memberships.compactMap { $0["user_id"] as? String }
        guard !userIds.isEmpty else { return [] }
        let inClause = userIds.map { "\"\($0)\"" }.joined(separator: ",")
        return try await get("/rest/v1/profiles?select=id,first_name,last_name,full_name,email&id=in.(\(inClause))&order=last_name")
    }

    func getProjectHistory(projectId: String) async throws -> [HistoryEntry] {
        let encoded = projectId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? projectId
        let rows: [[String: Any]] = try await getRaw(
            "/rest/v1/time_entries?select=id,started_at,ended_at,duration_seconds,user_id,branches!inner(id,name,project_id),profiles(id,full_name,email)&branches.project_id=eq.\(encoded)&ended_at=not.is.null&order=started_at.desc&limit=100"
        )
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let formatter2 = ISO8601DateFormatter()
        formatter2.formatOptions = [.withInternetDateTime]

        func parseDate(_ s: String) -> Date? {
            formatter.date(from: s) ?? formatter2.date(from: s)
        }

        return rows.compactMap { row -> HistoryEntry? in
            guard let id = row["id"] as? String,
                  let startStr = row["started_at"] as? String,
                  let endStr = row["ended_at"] as? String,
                  let start = parseDate(startStr),
                  let end = parseDate(endStr) else { return nil }
            let branch = row["branches"] as? [String: Any]
            let profile = row["profiles"] as? [String: Any]
            let branchName = branch?["name"] as? String ?? "—"
            let userName = profile?["full_name"] as? String ?? profile?["email"] as? String ?? "—"
            let secs = row["duration_seconds"] as? Int ?? 0
            return HistoryEntry(id: id, branchName: branchName, userName: userName,
                                startedAt: start, endedAt: end, totalSeconds: secs)
        }
    }

    func createBranch(projectId: String, name: String, allocatedHours: Double) async throws {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/branches")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        let body: [String: Any] = ["project_id": projectId, "name": name, "allocated_hours": allocatedHours]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        _ = try await URLSession.shared.data(for: req)
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    func getUserId() -> String? {
        guard let token = accessToken else { return nil }
        let parts = token.split(separator: ".")
        guard parts.count >= 2,
              let data = Data(base64Encoded: String(parts[1]).paddedBase64),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        return json["sub"] as? String
    }

    // ── Generic raw helper ────────────────────────────────────────────────────

    func getRaw(_ path: String) async throws -> [[String: Any]] {
        var req = URLRequest(url: URL(string: "\(baseURL)\(path)")!)
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        let (data, _) = try await URLSession.shared.data(for: req)
        return (try JSONSerialization.jsonObject(with: data) as? [[String: Any]]) ?? []
    }

    // ── Timer ─────────────────────────────────────────────────────────────────

    func getActiveTimer() async throws -> TimeEntry? {
        let entries: [TimeEntry] = try await get(
            "/rest/v1/time_entries?select=id,started_at,ended_at,duration_seconds,branches(name,projects(name))&ended_at=is.null&limit=1"
        )
        return entries.first
    }

    func getRecentEntries() async throws -> [TimeEntry] {
        try await get(
            "/rest/v1/time_entries?select=id,started_at,ended_at,duration_seconds,branches(name,projects(name))&ended_at=not.is.null&order=started_at.desc&limit=50"
        )
    }

    func startTimer(branchId: String) async throws {
        _ = try await post("/rest/v1/rpc/start_timer", body: ["p_branch_id": branchId])
    }

    func stopTimer() async throws {
        _ = try await post("/rest/v1/rpc/stop_timer")
    }
}
