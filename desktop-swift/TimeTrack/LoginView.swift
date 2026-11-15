import SwiftUI

struct LoginView: View {
    @EnvironmentObject var supabase: SupabaseService
    @State private var email = ""
    @State private var password = ""
    @State private var isLoading = false
    @State private var error: String?

    var body: some View {
        VStack(spacing: 16) {
            // Logo
            VStack(spacing: 6) {
                Image(systemName: "clock.fill")
                    .font(.system(size: 32))
                    .foregroundStyle(.teal)
                Text("TimeTrack")
                    .font(.system(size: 17, weight: .semibold))
            }
            .padding(.top, 8)

            // Champs
            VStack(spacing: 8) {
                TextField("Email", text: $email)
                    .textFieldStyle(.roundedBorder)
                    .textContentType(.emailAddress)
                    .autocorrectionDisabled()

                SecureField("Mot de passe", text: $password)
                    .textFieldStyle(.roundedBorder)
                    .onSubmit { Task { await login() } }
            }

            if let error {
                Text(error)
                    .font(.system(size: 11))
                    .foregroundStyle(.red)
                    .multilineTextAlignment(.center)
            }

            Button(action: { Task { await login() } }) {
                Group {
                    if isLoading {
                        ProgressView().controlSize(.small)
                    } else {
                        Text("Se connecter")
                            .frame(maxWidth: .infinity)
                    }
                }
            }
            .buttonStyle(.borderedProminent)
            .tint(.teal)
            .disabled(email.isEmpty || password.isEmpty || isLoading)

            Spacer()
        }
        .padding(20)
        .frame(width: 280, height: 280)
    }

    private func login() async {
        isLoading = true
        error = nil
        do {
            try await supabase.signIn(email: email, password: password)
        } catch {
            self.error = "Email ou mot de passe incorrect"
        }
        isLoading = false
    }
}
