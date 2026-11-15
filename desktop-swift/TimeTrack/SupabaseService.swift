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

    // ── Projets ───────────────────────────────────────────────────────────────

    func getProjects() async throws -> [Project] {
        try await get("/rest/v1/projects?select=id,name,slug,status&status=eq.active&order=name")
    }

    func getBranches(projectId: String) async throws -> [Branch] {
        try await get("/rest/v1/branches?select=id,name,project_id,projects(name)&project_id=eq.\(projectId)&order=name")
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
