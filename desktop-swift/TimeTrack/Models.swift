import Foundation

struct AuthResponse: Codable {
    let access_token: String
    let token_type: String
    let user: AuthUser
}

struct AuthUser: Codable {
    let id: String
    let email: String?
}

struct Project: Codable, Identifiable {
    let id: String
    let name: String
    let slug: String
    let status: String
}

struct Branch: Codable, Identifiable {
    let id: String
    let name: String
    let project_id: String
    let projects: BranchProject?

    struct BranchProject: Codable {
        let name: String
    }
}

struct TimeEntry: Codable, Identifiable {
    let id: String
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
