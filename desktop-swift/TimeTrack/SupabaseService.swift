import Foundation

@MainActor
class SupabaseService: ObservableObject {
    static let shared = SupabaseService()

    let baseURL = "https://frfafhaxyfmlokvanudm.supabase.co"
    let anonKey = "sb_publishable_xsRv-yqRkRGJVnW0QK-5-Q_VLf3mYuS"
    let webAppURL = "http://localhost:3000"

    @Published var accessToken: String? = nil
    @Published var isLoggedIn: Bool = false

    var currentUserId: String? {
        guard let token = accessToken else { return nil }
        let parts = token.split(separator: ".")
        guard parts.count == 3 else { return nil }
        var b64 = String(parts[1])
        let rem = b64.count % 4
        if rem != 0 { b64 += String(repeating: "=", count: 4 - rem) }
        guard let data = Data(base64Encoded: b64),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let sub = json["sub"] as? String else { return nil }
        return sub
    }

    private init() {
        accessToken = UserDefaults.standard.string(forKey: "tt_access_token")
        isLoggedIn = accessToken != nil
    }

    func refreshIfNeeded() async {
        guard let refresh = UserDefaults.standard.string(forKey: "tt_refresh_token") else { return }
        let url = URL(string: "\(baseURL)/auth/v1/token?grant_type=refresh_token")!
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(anonKey, forHTTPHeaderField: "apikey")
        req.httpBody = try? JSONEncoder().encode(["refresh_token": refresh])
        guard let (data, _) = try? await URLSession.shared.data(for: req),
              let auth = try? JSONDecoder().decode(AuthResponse.self, from: data) else {
            signOut(); return
        }
        accessToken = auth.access_token
        UserDefaults.standard.set(auth.access_token, forKey: "tt_access_token")
        if let newRefresh = auth.refresh_token {
            UserDefaults.standard.set(newRefresh, forKey: "tt_refresh_token")
        }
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
        if let refresh = auth.refresh_token {
            UserDefaults.standard.set(refresh, forKey: "tt_refresh_token")
        }
    }

    func signUp(email: String, password: String, firstName: String, lastName: String) async throws {
        let url = URL(string: "\(baseURL)/auth/v1/signup")!
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(anonKey, forHTTPHeaderField: "apikey")
        let fullName = "\(firstName) \(lastName)".trimmingCharacters(in: .whitespaces)
        let body: [String: Any] = [
            "email": email,
            "password": password,
            "data": [
                "first_name": firstName,
                "last_name": lastName,
                "full_name": fullName
            ]
        ]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: "Réponse invalide"])
        }
        if status >= 400 {
            let msg = json["msg"] as? String ?? json["message"] as? String ?? "Erreur \(status)"
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: msg])
        }
        // Supabase renvoie access_token uniquement si email confirmation est désactivée
        if let token = json["access_token"] as? String {
            accessToken = token
            isLoggedIn = true
            UserDefaults.standard.set(token, forKey: "tt_access_token")
            if let refresh = json["refresh_token"] as? String {
                UserDefaults.standard.set(refresh, forKey: "tt_refresh_token")
            }
        }
        // Si pas de token → email de confirmation envoyé, l'UI affiche le message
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
        var (data, response) = try await URLSession.shared.data(for: req)
        var status = (response as? HTTPURLResponse)?.statusCode ?? 0
        // Token expiré → refresh automatique et retry
        if status == 401 {
            await refreshIfNeeded()
            var req2 = URLRequest(url: URL(string: "\(baseURL)\(path)")!)
            authHeaders().forEach { req2.setValue($1, forHTTPHeaderField: $0) }
            (data, response) = try await URLSession.shared.data(for: req2)
            status = (response as? HTTPURLResponse)?.statusCode ?? 0
        }
        if status >= 400 {
            let body = String(data: data, encoding: .utf8) ?? "nil"
            print("[SupabaseService] get error \(status) on \(path): \(body)")
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: "HTTP \(status): \(body)"])
        }
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            print("[SupabaseService] decode error on \(path):", error)
            print("[SupabaseService] raw data:", String(data: data, encoding: .utf8) ?? "nil")
            throw error
        }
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
        guard let userId = getUserId() else { return nil }
        let profiles: [UserProfile] = try await get("/rest/v1/profiles?select=id,first_name,last_name,full_name,email&id=eq.\(userId)&limit=1")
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
        try await get("/rest/v1/projects?select=id,name,slug,status,color,completed_at,budget_ht&status=in.(active,completed)&order=name")
    }

    struct ProjectTimeSummary: Codable {
        let allocated_seconds: Int
        let actual_seconds: Int
        let delta_seconds: Int
    }

    func getProjectTimeSummary(projectId: String) async throws -> ProjectTimeSummary? {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/rpc/get_project_time_summary")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["p_project_id": projectId])
        let (data, _) = try await URLSession.shared.data(for: req)
        let rows = try JSONDecoder().decode([ProjectTimeSummary].self, from: data)
        return rows.first
    }

    func getBranches(projectId: String) async throws -> [Branch] {
        try await get("/rest/v1/branches?select=id,name,project_id,color,projects(name)&project_id=eq.\(projectId)&order=name")
    }

    // ── Project detail ────────────────────────────────────────────────────────

    func getProjectBySlug(slug: String) async throws -> Project? {
        let projects: [Project] = try await get("/rest/v1/projects?select=id,name,slug,status&slug=eq.\(slug)&limit=1")
        return projects.first
    }

    func getBranchesWithAssignments(projectId: String) async throws -> [BranchWithStats] {
        let encoded = projectId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? projectId
        let raw: [[String: Any]] = try await getRaw("/rest/v1/branches?select=id,name,project_id,allocated_hours,color,budget_ht,status,completed_at,branch_assignments(user_id,profiles(first_name,last_name,full_name))&project_id=eq.\(encoded)&order=name")

        return raw.compactMap { dict -> BranchWithStats? in
            guard let id = dict["id"] as? String,
                  let name = dict["name"] as? String,
                  let project_id = dict["project_id"] as? String else { return nil }
            let allocated_hours = dict["allocated_hours"] as? Double
            let budget_ht = dict["budget_ht"] as? Double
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
            let color = dict["color"] as? String
            return BranchWithStats(id: id, name: name, project_id: project_id,
                                   allocated_hours: allocated_hours, color: color,
                                   budget_ht: budget_ht,
                                   status: dict["status"] as? String,
                                   completed_at: dict["completed_at"] as? String,
                                   branch_assignments: assignments)
        }
    }

    func updateBranchBudget(branchId: String, budgetHt: Double?) async throws {
        guard let token = accessToken else { return }
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/rpc/update_branch_budget")!)
        req.httpMethod = "POST"
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.setValue(anonKey, forHTTPHeaderField: "apikey")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        var body: [String: Any] = ["p_branch_id": branchId]
        body["p_budget_ht"] = budgetHt ?? NSNull()
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, resp) = try await URLSession.shared.data(for: req)
        if let http = resp as? HTTPURLResponse, http.statusCode >= 400 {
            let msg = String(data: data, encoding: .utf8) ?? "HTTP \(http.statusCode)"
            throw NSError(domain: "updateBranchBudget", code: http.statusCode,
                          userInfo: [NSLocalizedDescriptionKey: msg])
        }
    }

    func updateBranch(branchId: String, name: String, allocatedHours: Double, color: String? = nil) async throws {
        guard let token = accessToken else { return }
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/branches?id=eq.\(branchId)")!)
        req.httpMethod = "PATCH"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        var body: [String: Any] = ["name": name, "allocated_hours": allocatedHours]
        if let color { body["color"] = color } else { body["color"] = NSNull() }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            throw NSError(domain: "Supabase", code: status,
                          userInfo: [NSLocalizedDescriptionKey: String(data: data, encoding: .utf8) ?? "error"])
        }
        _ = token
    }

    func deleteBranch(branchId: String) async throws {
        guard let token = accessToken else { return }
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/branches?id=eq.\(branchId)")!)
        req.httpMethod = "DELETE"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            throw NSError(domain: "Supabase", code: status,
                          userInfo: [NSLocalizedDescriptionKey: String(data: data, encoding: .utf8) ?? "error"])
        }
        _ = token
    }

    func completeBranch(branchId: String) async throws {
        let encoded = branchId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? branchId
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/branches?id=eq.\(encoded)")!)
        req.httpMethod = "PATCH"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        let iso = ISO8601DateFormatter()
        req.httpBody = try JSONSerialization.data(withJSONObject: ["status": "completed", "completed_at": iso.string(from: Date())])
        let (data, response) = try await URLSession.shared.data(for: req)
        let code = (response as? HTTPURLResponse)?.statusCode ?? 0
        if code >= 400 { throw NSError(domain: "Supabase", code: code, userInfo: [NSLocalizedDescriptionKey: String(data: data, encoding: .utf8) ?? "error"]) }
    }

    func reactivateBranch(branchId: String) async throws {
        let encoded = branchId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? branchId
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/branches?id=eq.\(encoded)")!)
        req.httpMethod = "PATCH"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["status": "active", "completed_at": NSNull()])
        let (data, response) = try await URLSession.shared.data(for: req)
        let code = (response as? HTTPURLResponse)?.statusCode ?? 0
        if code >= 400 { throw NSError(domain: "Supabase", code: code, userInfo: [NSLocalizedDescriptionKey: String(data: data, encoding: .utf8) ?? "error"]) }
    }

    func getEntriesForBranch(branchId: String) async throws -> [BranchTimeEntry] {
        let encoded = branchId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? branchId
        let raw: [[String: Any]] = try await getRaw(
            "/rest/v1/time_entries?select=id,started_at,ended_at,duration_seconds,user_id,profiles(full_name,email)&branch_id=eq.\(encoded)&ended_at=not.is.null&order=started_at.desc"
        )
        let iso = ISO8601DateFormatter()
        return raw.compactMap { r -> BranchTimeEntry? in
            guard let id = r["id"] as? String,
                  let startStr = r["started_at"] as? String,
                  let startedAt = iso.date(from: startStr) else { return nil }
            let endedAt = (r["ended_at"] as? String).flatMap { iso.date(from: $0) }
            let durationSeconds = r["duration_seconds"] as? Int ?? 0
            let userId = r["user_id"] as? String ?? ""
            let profile = r["profiles"] as? [String: Any]
            let userName = (profile?["full_name"] as? String) ?? (profile?["email"] as? String) ?? userId
            return BranchTimeEntry(id: id, startedAt: startedAt, endedAt: endedAt,
                                   durationSeconds: durationSeconds, userId: userId, userName: userName)
        }
    }

    func deleteTimeEntry(entryId: String) async throws {
        guard let token = accessToken else { return }
        // Récupère l'userId depuis le JWT pour respecter la RLS user_id = auth.uid()
        let parts = token.split(separator: ".")
        guard parts.count >= 2,
              let data = Data(base64Encoded: String(parts[1]).paddedBase64),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let userId = json["sub"] as? String else { return }
        let encoded = entryId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? entryId
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/time_entries?id=eq.\(encoded)&user_id=eq.\(userId)")!)
        req.httpMethod = "DELETE"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        let (respData, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            throw NSError(domain: "Supabase", code: status,
                          userInfo: [NSLocalizedDescriptionKey: String(data: respData, encoding: .utf8) ?? "error"])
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

    // ── Calendrier ────────────────────────────────────────────────────────────

    func getCalendarEntries(from: Date, to: Date, ownOnly: Bool = true, projectId: String? = nil) async throws -> [CalendarEntry] {
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let fromStr = iso.string(from: from).addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
        let toStr   = iso.string(from: to).addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""

        var path = "/rest/v1/time_entries?select=id,branch_id,user_id,started_at,ended_at,duration_seconds,branches!inner(id,name,project_id,color,projects(id,name,slug)),profiles(id,full_name,email)"
        path += "&started_at=gte.\(fromStr)&started_at=lte.\(toStr)"
        path += "&ended_at=not.is.null&order=started_at.asc"
        if ownOnly, let uid = getUserId() {
            path += "&user_id=eq.\(uid)"
        }

        let rows = try await getRaw(path)
        let f1 = ISO8601DateFormatter(); f1.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let f2 = ISO8601DateFormatter(); f2.formatOptions = [.withInternetDateTime]
        func pd(_ s: String) -> Date? { f1.date(from: s) ?? f2.date(from: s) }

        return rows.compactMap { row -> CalendarEntry? in
            guard let id = row["id"] as? String,
                  let startStr = row["started_at"] as? String,
                  let endStr   = row["ended_at"] as? String,
                  let start    = pd(startStr),
                  let end      = pd(endStr) else { return nil }
            let branch   = row["branches"] as? [String: Any]
            let project  = branch?["projects"] as? [String: Any]
            let profile  = row["profiles"] as? [String: Any]
            let branchId = row["branch_id"] as? String ?? ""
            let userId   = row["user_id"]   as? String ?? ""
            let pid      = branch?["project_id"] as? String ?? ""
            if let filter = projectId, pid != filter { return nil }
            return CalendarEntry(
                id: id, branchId: branchId, userId: userId,
                startedAt: start, endedAt: end,
                durationSeconds: row["duration_seconds"] as? Int ?? 0,
                branchName:  branch?["name"]  as? String ?? "—",
                branchColor: branch?["color"]  as? String,
                projectId:   pid,
                projectName: project?["name"] as? String ?? "—",
                projectSlug: project?["slug"] as? String ?? "",
                userName:    profile?["full_name"] as? String ?? "—"
            )
        }
    }

    // ── Créer un projet ───────────────────────────────────────────────────────

    func updateProjectBudget(projectId: String, budgetHt: Double?) async throws {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/rpc/update_project_budget")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        var body: [String: Any] = ["p_project_id": projectId]
        body["p_budget_ht"] = budgetHt ?? NSNull()
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String ?? "HTTP \(status)"
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: msg])
        }
    }

    func createProject(name: String, slug: String, color: String? = nil, budgetHt: Double? = nil, memberIds: [String] = []) async throws {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/projects")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("return=representation", forHTTPHeaderField: "Prefer")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        var body: [String: Any] = ["name": name, "slug": slug, "status": "active"]
        guard let userId = getUserId() else { return }
        body["created_by"] = userId
        if let color { body["color"] = color }
        if let budgetHt { body["budget_ht"] = budgetHt }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String ?? "HTTP \(status)"
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: msg])
        }
        // Add creator as project member — fetch project id by slug
        let encodedSlug = slug.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? slug
        let created: [Project] = (try? await get("/rest/v1/projects?select=id,name,slug,status,color&slug=eq.\(encodedSlug)&limit=1")) ?? []
        if let projectId = created.first?.id {
            var memberReq = URLRequest(url: URL(string: "\(baseURL)/rest/v1/project_members")!)
            memberReq.httpMethod = "POST"
            authHeaders().forEach { memberReq.setValue($1, forHTTPHeaderField: $0) }
            memberReq.setValue("application/json", forHTTPHeaderField: "Content-Type")
            memberReq.setValue("return=minimal", forHTTPHeaderField: "Prefer")
            memberReq.httpBody = try? JSONSerialization.data(withJSONObject: ["project_id": projectId, "user_id": userId])
            _ = try? await URLSession.shared.data(for: memberReq)
            for memberId in Set(memberIds) where memberId != userId {
                try await addProjectMember(projectId: projectId, userId: memberId)
            }
        }
    }

    func updateProject(projectId: String, name: String, color: String?) async throws {
        let encoded = projectId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? projectId
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/projects?id=eq.\(encoded)")!)
        req.httpMethod = "PATCH"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        var body: [String: Any] = ["name": name]
        if let c = color { body["color"] = c } else { body["color"] = NSNull() }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        _ = try await URLSession.shared.data(for: req)
    }

    func updateProjectColor(projectId: String, color: String?) async throws {
        let encoded = projectId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? projectId
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/projects?id=eq.\(encoded)")!)
        req.httpMethod = "PATCH"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        let body: [String: Any?] = ["color": color]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        _ = try await URLSession.shared.data(for: req)
    }

    func updateBranchColor(branchId: String, color: String?) async throws {
        let encoded = branchId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? branchId
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/branches?id=eq.\(encoded)")!)
        req.httpMethod = "PATCH"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        let body: [String: Any?] = ["color": color]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        _ = try await URLSession.shared.data(for: req)
    }

    // ── Saisie manuelle ───────────────────────────────────────────────────────

    func updateTimeEntryEnd(entryId: String, endedAt: Date) async throws {
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/rpc/extend_time_entry")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: [
            "entry_id":    entryId,
            "new_ended_at": iso.string(from: endedAt)
        ])
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            throw NSError(domain: "Supabase", code: status,
                          userInfo: [NSLocalizedDescriptionKey: String(data: data, encoding: .utf8) ?? "error"])
        }
    }

    func updateTimeEntry(entryId: String, startedAt: Date, endedAt: Date) async throws {
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/rpc/update_time_entry_range")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: [
            "p_entry_id": entryId,
            "p_started_at": iso.string(from: startedAt),
            "p_ended_at": iso.string(from: endedAt)
        ])
        let (respData, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        print("[updateTimeEntry] status=\(status) body=\(String(data: respData, encoding: .utf8) ?? "?")")
        if status >= 400 {
            throw NSError(domain: "Supabase", code: status,
                          userInfo: [NSLocalizedDescriptionKey: String(data: respData, encoding: .utf8) ?? "error"])
        }
    }

    func createManualEntry(branchId: String, startedAt: Date, endedAt: Date) async throws {
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        guard endedAt > startedAt else { return }
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/rpc/create_manual_time_entry")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: [
            "p_branch_id": branchId,
            "p_started_at": iso.string(from: startedAt),
            "p_ended_at": iso.string(from: endedAt)
        ])
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String ?? "HTTP \(status)"
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: msg])
        }
    }

    // ── Assigner un membre à une tâche ────────────────────────────────────────

    func assignUserToBranch(branchId: String, userId: String) async throws {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/branch_assignments")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = ["branch_id": branchId, "user_id": userId]
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String ?? "HTTP \(status)"
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: msg])
        }
    }

    func removeProjectMember(projectId: String, userId: String) async throws {
        let encodedProject = projectId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? projectId
        let encodedUser = userId.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? userId
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/project_members?project_id=eq.\(encodedProject)&user_id=eq.\(encodedUser)")!)
        req.httpMethod = "DELETE"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String ?? "HTTP \(status)"
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: msg])
        }
    }

    func addProjectMember(projectId: String, userId: String) async throws {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/project_members")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["project_id": projectId, "user_id": userId])
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String ?? "HTTP \(status)"
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: msg])
        }
    }

    func unassignUserFromBranch(branchId: String, userId: String) async throws {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/branch_assignments?branch_id=eq.\(branchId)&user_id=eq.\(userId)")!)
        req.httpMethod = "DELETE"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        _ = try await URLSession.shared.data(for: req)
    }

    // ── Préférences utilisateur ───────────────────────────────────────────────

    func getPreferences() async throws -> UserPreferences {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/rpc/get_preferences")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = "{}".data(using: .utf8)
        let (data, _) = try await URLSession.shared.data(for: req)
        print("[getPreferences] raw:", String(data: data, encoding: .utf8) ?? "nil")
        guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              json["week_start"] != nil else {
            return UserPreferences()
        }
        return UserPreferences(
            weekStart:   json["week_start"]   as? String ?? "monday",
            weekEnd:     json["week_end"]     as? String ?? "friday",
            dayStart:    json["day_start"]    as? String ?? "08:30",
            dayEnd:      json["day_end"]      as? String ?? "17:00",
            theme:       json["theme"]        as? String ?? "system",
            dateFormat:  json["date_format"]  as? String ?? "fr",
            tauxHoraire: json["taux_horaire"] as? Double
        )
    }

    func savePreferences(_ prefs: UserPreferences) async throws {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/rpc/save_preferences")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        var body: [String: Any] = [
            "p_theme": prefs.theme,
            "p_date_format": prefs.dateFormat,
            "p_week_start": prefs.weekStart,
            "p_week_end": prefs.weekEnd,
            "p_day_start": prefs.dayStart,
            "p_day_end": prefs.dayEnd,
        ]
        if let t = prefs.tauxHoraire { body["p_taux_horaire"] = t } else { body["p_taux_horaire"] = NSNull() }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, resp) = try await URLSession.shared.data(for: req)
        if let http = resp as? HTTPURLResponse, http.statusCode >= 400 {
            let msg = String(data: data, encoding: .utf8) ?? "HTTP \(http.statusCode)"
            throw NSError(domain: "savePreferences", code: http.statusCode,
                          userInfo: [NSLocalizedDescriptionKey: msg])
        }
    }

    // ── Gestion equipe ────────────────────────────────────────────────────────

    func getAllUsers() async throws -> [ProjectMember] {
        try await get("/rest/v1/profiles?select=id,first_name,last_name,full_name,email&order=full_name")
    }

    func deleteUser(userId: String) async throws {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/rpc/admin_delete_user")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.httpBody = try JSONSerialization.data(withJSONObject: ["p_user_id": userId])
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String ?? "HTTP \(status)"
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: msg])
        }
    }

    // ── Settings projets ──────────────────────────────────────────────────────

    func getAllProjects() async throws -> [Project] {
        try await get("/rest/v1/projects?select=id,name,slug,status&order=name")
    }

    func setProjectStatus(_ projectId: String, status: String) async throws {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/projects?id=eq.\(projectId)")!)
        req.httpMethod = "PATCH"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("return=minimal", forHTTPHeaderField: "Prefer")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["status": status])
        _ = try await URLSession.shared.data(for: req)
    }

    func deleteProject(projectId: String) async throws {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/projects?id=eq.\(projectId)")!)
        req.httpMethod = "DELETE"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String ?? "HTTP \(status)"
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: msg])
        }
    }

    func reactivateProject(projectId: String) async throws {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/rpc/reactivate_project")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["p_project_id": projectId])
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String ?? "HTTP \(status)"
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: msg])
        }
    }

    func completeProject(projectId: String) async throws {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/rpc/complete_project")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: ["p_project_id": projectId])
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["message"] as? String ?? "HTTP \(status)"
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: msg])
        }
    }

    func createBranch(projectId: String, name: String, allocatedHours: Double, color: String? = nil, budgetHt: Double? = nil) async throws -> String {
        var req = URLRequest(url: URL(string: "\(baseURL)/rest/v1/branches")!)
        req.httpMethod = "POST"
        authHeaders().forEach { req.setValue($1, forHTTPHeaderField: $0) }
        req.setValue("return=representation", forHTTPHeaderField: "Prefer")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        var body: [String: Any] = ["project_id": projectId, "name": name, "allocated_hours": allocatedHours]
        if let color { body["color"] = color }
        if let budgetHt { body["budget_ht"] = budgetHt }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status >= 400 {
            let msg = String(data: data, encoding: .utf8) ?? "HTTP \(status)"
            throw NSError(domain: "Supabase", code: status, userInfo: [NSLocalizedDescriptionKey: msg])
        }
        let rows = try JSONSerialization.jsonObject(with: data) as? [[String: Any]]
        guard let id = rows?.first?["id"] as? String else {
            throw NSError(domain: "Supabase", code: 0, userInfo: [NSLocalizedDescriptionKey: "ID de tâche introuvable"])
        }
        return id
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
            "/rest/v1/time_entries?select=id,branch_id,started_at,ended_at,duration_seconds,branches(name,projects(name))&ended_at=is.null&limit=1"
        )
        return entries.first
    }

    func getRecentEntries() async throws -> [TimeEntry] {
        try await get(
            "/rest/v1/time_entries?select=id,branch_id,started_at,ended_at,duration_seconds,branches(name,projects(name))&ended_at=not.is.null&order=started_at.desc&limit=50"
        )
    }

    func startTimer(branchId: String) async throws {
        _ = try await post("/rest/v1/rpc/start_timer", body: ["p_branch_id": branchId])
    }

    func stopTimer() async throws {
        _ = try await post("/rest/v1/rpc/stop_timer")
    }
}
