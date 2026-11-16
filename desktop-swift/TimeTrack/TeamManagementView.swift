import SwiftUI

@MainActor
class TeamManagementViewModel: ObservableObject {
    @Published var users: [ProjectMember] = []
    @Published var isLoading = false
    @Published var errorMessage: String?
    @Published var deletingId: String?

    func load() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            users = try await SupabaseService.shared.getAllUsers()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func delete(userId: String) async {
        deletingId = userId
        defer { deletingId = nil }
        do {
            try await SupabaseService.shared.deleteUser(userId: userId)
            users.removeAll { $0.id == userId }
        } catch {
            errorMessage = "Impossible de supprimer : \(error.localizedDescription)"
        }
    }
}

struct TeamManagementView: View {
    @StateObject private var vm = TeamManagementViewModel()
    @State private var confirmDelete: ProjectMember?

    var currentUserId: String? { SupabaseService.shared.getUserId() }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Header
            HStack {
                Text("Equipe")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(Color.ttText)
                Spacer()
                if vm.isLoading {
                    ProgressView().controlSize(.small)
                } else {
                    Button(action: { Task { await vm.load() } }) {
                        Image(systemName: "arrow.clockwise")
                            .font(.system(size: 11))
                            .foregroundStyle(Color.ttMuted)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)

            Divider()

            if let error = vm.errorMessage {
                Text(error)
                    .font(.system(size: 11))
                    .foregroundStyle(.red)
                    .padding(16)
            } else if vm.users.isEmpty && !vm.isLoading {
                Text("Aucun membre")
                    .font(.system(size: 12))
                    .foregroundStyle(Color.ttMuted)
                    .padding(16)
            } else {
                ScrollView {
                    VStack(spacing: 0) {
                        ForEach(vm.users) { user in
                            userRow(user)
                            Divider().padding(.leading, 16)
                        }
                    }
                }
            }
        }
        .background(Color.ttSurface)
        .task { await vm.load() }
        .confirmationDialog(
            "Supprimer ce compte ?",
            isPresented: Binding(
                get: { confirmDelete != nil },
                set: { if !$0 { confirmDelete = nil } }
            ),
            titleVisibility: .visible
        ) {
            if let user = confirmDelete {
                Button("Supprimer \(user.displayName)", role: .destructive) {
                    Task { await vm.delete(userId: user.id) }
                    confirmDelete = nil
                }
                Button("Annuler", role: .cancel) { confirmDelete = nil }
            }
        } message: {
            if let user = confirmDelete {
                Text("Le compte de \(user.displayName) sera definitivement supprime.")
            }
        }
    }

    @ViewBuilder
    private func userRow(_ user: ProjectMember) -> some View {
        HStack(spacing: 10) {
            // Avatar
            ZStack {
                Circle()
                    .fill(Color.ttAccentBg)
                    .frame(width: 28, height: 28)
                Text(user.initials)
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(Color.ttAccent)
            }

            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 4) {
                    Text(user.displayName)
                        .font(.system(size: 12, weight: .medium))
                        .foregroundStyle(Color.ttText)
                    if user.id == currentUserId {
                        Text("(vous)")
                            .font(.system(size: 11))
                            .foregroundStyle(Color.ttMuted)
                    }
                }
                if let email = user.email {
                    Text(email)
                        .font(.system(size: 11))
                        .foregroundStyle(Color.ttMuted)
                }
            }

            Spacer()

            if user.id != currentUserId {
                if vm.deletingId == user.id {
                    ProgressView().controlSize(.small)
                } else {
                    Button(action: { confirmDelete = user }) {
                        Image(systemName: "trash")
                            .font(.system(size: 11))
                            .foregroundStyle(Color.ttMuted)
                    }
                    .buttonStyle(.plain)
                    .help("Supprimer ce compte")
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
    }
}

extension ProjectMember {
    var initials: String {
        let name = displayName
        let words = name.split(separator: " ")
        if words.count >= 2 {
            return String(words[0].prefix(1) + words[1].prefix(1)).uppercased()
        }
        return String(name.prefix(2)).uppercased()
    }
}
