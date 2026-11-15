import SwiftUI

@MainActor
class ProfileViewModel: ObservableObject {
    @Published var firstName = ""
    @Published var lastName = ""
    @Published var email = ""
    @Published var displayName = "Mon profil"
    @Published var isSaving = false
    @Published var saveSuccess = false
    @Published var errorMessage: String?

    func load() async {
        do {
            if let profile = try await SupabaseService.shared.getProfile() {
                firstName = profile.first_name ?? ""
                lastName  = profile.last_name  ?? ""
                email     = profile.email      ?? ""
                displayName = profile.displayName
            }
        } catch {}
    }

    func save() async {
        isSaving = true; defer { isSaving = false }
        saveSuccess = false; errorMessage = nil
        do {
            try await SupabaseService.shared.updateProfile(firstName: firstName, lastName: lastName)
            displayName = [firstName, lastName].filter { !$0.isEmpty }.joined(separator: " ")
            saveSuccess = true
        } catch {
            errorMessage = "Impossible de sauvegarder"
        }
    }
}

struct ProfileView: View {
    @StateObject private var vm = ProfileViewModel()
    @EnvironmentObject var supabase: SupabaseService

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {

                VStack(alignment: .leading, spacing: 4) {
                    Text("Mon profil").font(.largeTitle.bold())
                    Text("Gérez les informations associées à votre compte TimeTrack.")
                        .foregroundStyle(.secondary)
                }

                // ── Informations personnelles ─────────────────────────────────
                GroupBox {
                    VStack(alignment: .leading, spacing: 16) {
                        Text("Informations personnelles")
                            .font(.headline)
                        Text("Votre prénom et nom seront affichés dans les branches et l'historique.")
                            .font(.system(size: 12))
                            .foregroundStyle(.secondary)

                        VStack(alignment: .leading, spacing: 12) {
                            field(label: "Prénom", binding: $vm.firstName, placeholder: "Prénom")
                            field(label: "Nom",    binding: $vm.lastName,  placeholder: "Nom")
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Adresse e-mail").font(.system(size: 12, weight: .medium))
                                TextField("", text: .constant(vm.email))
                                    .textFieldStyle(.roundedBorder)
                                    .disabled(true)
                                Text("L'adresse e-mail est gérée par votre compte de connexion.")
                                    .font(.system(size: 11)).foregroundStyle(.secondary)
                            }
                        }
                        .frame(maxWidth: 400)

                        if let err = vm.errorMessage {
                            Text(err).font(.system(size: 12)).foregroundStyle(.red)
                        }
                        if vm.saveSuccess {
                            Text("Modifications enregistrées !").font(.system(size: 12)).foregroundStyle(.teal)
                        }

                        Button(action: { Task { await vm.save() } }) {
                            if vm.isSaving { ProgressView().controlSize(.small) }
                            else           { Text("Enregistrer les modifications") }
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(.teal)
                        .disabled(vm.isSaving)
                    }
                    .padding(8)
                }

                // ── Déconnexion ───────────────────────────────────────────────
                GroupBox {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Compte").font(.headline)
                        Button(action: { supabase.signOut() }) {
                            Label("Se déconnecter", systemImage: "rectangle.portrait.and.arrow.right")
                                .foregroundStyle(.red)
                        }
                        .buttonStyle(.bordered)
                        .tint(.red)
                    }
                    .padding(8)
                }
            }
            .padding(32)
        }
        .task { await vm.load() }
    }

    @ViewBuilder
    func field(label: String, binding: Binding<String>, placeholder: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.system(size: 12, weight: .medium))
            TextField(placeholder, text: binding)
                .textFieldStyle(.roundedBorder)
        }
    }
}
