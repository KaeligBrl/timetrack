import SwiftUI

struct LoginView: View {
    @EnvironmentObject var supabase: SupabaseService
    @State private var mode: Mode = .login
    @State private var email = ""
    @State private var password = ""
    @State private var firstName = ""
    @State private var lastName = ""
    @State private var isLoading = false
    @State private var error: String?
    @State private var signUpSuccess = false

    enum Mode { case login, signup }

    var body: some View {
        VStack(spacing: 0) {

            // ── Logo ──────────────────────────────────────────────────────────
            VStack(spacing: 6) {
                ZStack {
                    Circle().fill(Color.ttAccentBg).frame(width: 44, height: 44)
                    Image(systemName: "clock.fill")
                        .font(.system(size: 20, weight: .semibold))
                        .foregroundStyle(Color.ttAccent)
                }
                Text("TimeTrack")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(Color.ttText)
            }
            .padding(.top, 20)
            .padding(.bottom, 16)

            // ── Tabs ──────────────────────────────────────────────────────────
            HStack(spacing: 0) {
                tabBtn("Connexion", selected: mode == .login) { mode = .login; error = nil; signUpSuccess = false }
                tabBtn("Créer un compte", selected: mode == .signup) { mode = .signup; error = nil; signUpSuccess = false }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 14)

            // ── Formulaire ────────────────────────────────────────────────────
            VStack(spacing: 10) {
                if mode == .signup {
                    HStack(spacing: 8) {
                        TextField("Prénom", text: $firstName)
                            .textFieldStyle(.roundedBorder)
                            .autocorrectionDisabled()
                        TextField("Nom", text: $lastName)
                            .textFieldStyle(.roundedBorder)
                            .autocorrectionDisabled()
                    }
                }

                TextField("Email", text: $email)
                    .textFieldStyle(.roundedBorder)
                    .autocorrectionDisabled()

                SecureField("Mot de passe", text: $password)
                    .textFieldStyle(.roundedBorder)
                    .onSubmit { Task { await submit() } }

                if let error {
                    Text(error)
                        .font(.system(size: 11))
                        .foregroundStyle(.red)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }

                if signUpSuccess {
                    Text("✓ Compte créé ! Vérifiez votre email pour confirmer.")
                        .font(.system(size: 11))
                        .foregroundStyle(Color.ttAccent)
                        .multilineTextAlignment(.center)
                }

                Button(action: { Task { await submit() } }) {
                    Group {
                        if isLoading {
                            ProgressView().controlSize(.small)
                        } else {
                            Text(mode == .login ? "Se connecter" : "Créer le compte")
                                .frame(maxWidth: .infinity)
                        }
                    }
                }
                .buttonStyle(.borderedProminent)
                .tint(Color.ttAccent)
                .disabled(isDisabled)
            }
            .padding(.horizontal, 16)

            Spacer()
        }
        .frame(width: 280, height: mode == .signup ? 340 : 280)
        .background(Color.ttSurface)
        .animation(.easeInOut(duration: 0.2), value: mode)
    }

    private var isDisabled: Bool {
        isLoading || email.isEmpty || password.isEmpty
            || (mode == .signup && (firstName.isEmpty || lastName.isEmpty))
    }

    private func submit() async {
        isLoading = true
        error = nil
        signUpSuccess = false
        defer { isLoading = false }
        if mode == .login {
            do {
                try await supabase.signIn(email: email, password: password)
            } catch {
                self.error = "Email ou mot de passe incorrect"
            }
        } else {
            do {
                try await supabase.signUp(email: email, password: password, firstName: firstName, lastName: lastName)
                // Auto-connecté si email confirmation désactivée, sinon affiche le message
                if !supabase.isLoggedIn {
                    signUpSuccess = true
                }
            } catch {
                self.error = error.localizedDescription
            }
        }
    }

    @ViewBuilder
    private func tabBtn(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 12, weight: selected ? .semibold : .regular))
                .foregroundStyle(selected ? Color.ttAccent : Color.ttMuted)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 7)
                .background(
                    selected
                        ? Color.ttAccentBg
                        : Color.clear
                )
                .clipShape(RoundedRectangle(cornerRadius: 7))
        }
        .buttonStyle(.plain)
    }
}
