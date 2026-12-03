import Foundation

extension String {
    var paddedBase64: String {
        var s = replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        let r = s.count % 4
        if r > 0 { s += String(repeating: "=", count: 4 - r) }
        return s
    }
}

struct AuthResponse: Codable {
    let access_token: String
    let refresh_token: String?
    let token_type: String
    let user: AuthUser
}

struct AuthUser: Codable {
    let id: String
    let email: String?
}

struct UserProfile: Codable {
    let id: String
    let first_name: String?
    let last_name: String?
    let full_name: String?
    let email: String?
    var displayName: String {
        let parts = [first_name, last_name].compactMap { $0 }.filter { !$0.isEmpty }
        if !parts.isEmpty { return parts.joined(separator: " ") }
        return full_name ?? email ?? "Mon profil"
    }
}

struct Project: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let slug: String
    let status: String       // "active" | "archived" | "completed"
    let color: String?
    let completed_at: String?
    let budget_ht: Double?
}

struct Branch: Codable, Identifiable {
    let id: String
    let name: String
    let project_id: String
    let color: String?
    let projects: BranchProject?

    struct BranchProject: Codable {
        let name: String
    }
}

struct TimeEntry: Codable, Identifiable {
    let id: String
    let branch_id: String
    let started_at: String
    let ended_at: String?
    let duration_seconds: Int?
    let branches: EntryBranch?

    struct EntryBranch: Codable {
        let name: String
        let projects: EntryProject?
        struct EntryProject: Codable {
            let name: String
        }
    }
}

// ── Project detail ────────────────────────────────────────────────────────────

struct BranchWithStats: Codable, Identifiable {
    let id: String
    let name: String
    let project_id: String
    let allocated_hours: Double?
    let color: String?
    let budget_ht: Double?
    let status: String?
    let completed_at: String?
    let branch_assignments: [BranchAssignment]
    var logged_seconds: Int = 0

    struct BranchAssignment: Codable {
        let user_id: String
        let profiles: AssigneeProfile?
        struct AssigneeProfile: Codable {
            let first_name: String?
            let last_name: String?
            let full_name: String?
        }
        var displayName: String {
            let parts = [profiles?.first_name, profiles?.last_name].compactMap { $0 }.filter { !$0.isEmpty }
            if !parts.isEmpty { return parts.joined(separator: " ") }
            return profiles?.full_name ?? user_id
        }
    }

    var allocatedSeconds: Int { Int((allocated_hours ?? 0) * 3600) }
    var consumedPct: Int {
        guard allocatedSeconds > 0 else { return 0 }
        return Int(Double(logged_seconds) / Double(allocatedSeconds) * 100)
    }
    var remainingSeconds: Int { max(0, allocatedSeconds - logged_seconds) }
}

struct ProjectMember: Codable, Identifiable {
    let id: String
    let first_name: String?
    let last_name: String?
    let full_name: String?
    let email: String?
    var displayName: String {
        let parts = [first_name, last_name].compactMap { $0 }.filter { !$0.isEmpty }
        if !parts.isEmpty { return parts.joined(separator: " ") }
        return full_name ?? email ?? id
    }
}

struct HistoryEntry: Identifiable {
    let id: String
    let branchName: String
    let userName: String
    let startedAt: Date
    let endedAt: Date
    let totalSeconds: Int
}

struct UserPreferences {
    var weekStart:    String  = "monday"
    var weekEnd:      String  = "friday"
    var dayStart:     String  = "08:30"
    var dayEnd:       String  = "17:00"
    var theme:        String  = "system"
    var dateFormat:   String  = "fr"
    var tauxHoraire:  Double? = nil
}

struct BranchTimeEntry: Identifiable {
    let id: String
    let startedAt: Date
    let endedAt: Date?
    let durationSeconds: Int
    let userId: String
    let userName: String
}

struct CalendarEntry: Identifiable {
    let id: String
    let branchId: String
    let userId: String
    let startedAt: Date
    let endedAt: Date
    let durationSeconds: Int
    let branchName: String
    let branchColor: String?
    let projectId: String
    let projectName: String
    let projectSlug: String
    let userName: String
}
