import SwiftUI

struct ManualTimeEntryView: View {
    @Environment(\.dismiss) private var dismiss
    let onSaved: (() -> Void)?

    @State private var projects: [Project] = []
    @State private var branches: [Branch] = []
    @State private var selectedProjectId: String = ""
    @State private var selectedBranchId: String = ""
    @State private var entryDate = Date()
    @State private var startTime = Date()
    @State private var endTime = Date()
    @State private var isSaving = false
    @State private var isLoadingBranches = false
    @State private var errorMessage: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // ── Header ────────────────────────────────────────────────────────
            HStack {
                Text("Saisie manuelle").font(.headline)
                Spacer()
                Button(action: { dismiss() }) {
                    Image(systemName: "xmark.circle.fill")
                        .foregroundStyle(.secondary)
                        .font(.system(size: 16))
                }
                .buttonStyle(.plain)
            }
            .padding()
            Divider()

            // ── Formulaire ────────────────────────────────────────────────────
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {

                    field(label: "Projet") {
                        Picker("", selection: $selectedProjectId) {
                            Text("Choisir un projet").tag("")
                            ForEach(projects) { p in
                                Text(p.name).tag(p.id)
                            }
                        }
                        .labelsHidden()
                        .onChange(of: selectedProjectId) {
                            selectedBranchId = ""
                            branches = []
                            if !selectedProjectId.isEmpty {
                                Task { await loadBranches(projectId: selectedProjectId) }
                            }
                        }
                    }

                    field(label: "Tâche") {
                        if isLoadingBranches {
                            ProgressView().controlSize(.small)
                        } else {
                            Picker("", selection: $selectedBranchId) {
                                Text("Choisir une tâche").tag("")
                                ForEach(branches) { b in
                                    Text(b.name).tag(b.id)
                                }
                            }
                            .labelsHidden()
                            .disabled(selectedProjectId.isEmpty || branches.isEmpty)
                        }
                    }

                    field(label: "Date") {
                        DatePicker("", selection: $entryDate, displayedComponents: .date)
                            .labelsHidden()
                    }

                    HStack(spacing: 16) {
                        field(label: "Début") {
                            DatePicker("", selection: $startTime, displayedComponents: .hourAndMinute)
                                .labelsHidden()
                        }
                        field(label: "Fin") {
                            DatePicker("", selection: $endTime, displayedComponents: .hourAndMinute)
                                .labelsHidden()
                        }
                    }

                    // Durée calculée
                    let duration = max(0, Int(endTime.timeIntervalSince(startTime)))
                    if duration > 0 {
                        HStack {
                            Image(systemName: "clock").foregroundStyle(.teal)
                            Text("Durée : \(formatDuration(duration))")
                                .font(.system(size: 13))
                                .foregroundStyle(.secondary)
                        }
                    }

                    if let err = errorMessage {
                        Text(err).font(.system(size: 12)).foregroundStyle(.red)
                    }
                }
                .padding()
            }

            Divider()
            // ── Actions ───────────────────────────────────────────────────────
            HStack {
                Button("Annuler") { dismiss() }
                    .buttonStyle(.bordered)
                Spacer()
                Button(action: save) {
                    if isSaving {
                        ProgressView().controlSize(.small)
                    } else {
                        Text("Enregistrer")
                    }
                }
                .buttonStyle(.borderedProminent)
                .tint(.teal)
                .disabled(isSaving || selectedBranchId.isEmpty || endTime <= startTime)
            }
            .padding()
        }
        .frame(width: 420, height: 400)
        .task { await loadProjects() }
    }

    private func loadProjects() async {
        projects = (try? await SupabaseService.shared.getProjects()) ?? []
    }

    private func loadBranches(projectId: String) async {
        isLoadingBranches = true
        defer { isLoadingBranches = false }
        branches = (try? await SupabaseService.shared.getBranches(projectId: projectId)) ?? []
    }

    private func save() {
        let cal = Calendar.current
        // Combiner la date et l'heure
        var startComps = cal.dateComponents([.hour, .minute], from: startTime)
        var endComps   = cal.dateComponents([.hour, .minute], from: endTime)
        let dateComps  = cal.dateComponents([.year, .month, .day], from: entryDate)
        startComps.year = dateComps.year; startComps.month = dateComps.month; startComps.day = dateComps.day
        endComps.year   = dateComps.year; endComps.month   = dateComps.month; endComps.day   = dateComps.day

        guard let start = cal.date(from: startComps),
              let end   = cal.date(from: endComps),
              end > start else {
            errorMessage = "L'heure de fin doit être après l'heure de début"
            return
        }

        isSaving = true
        Task {
            defer { isSaving = false }
            do {
                try await SupabaseService.shared.createManualEntry(branchId: selectedBranchId, startedAt: start, endedAt: end)
                onSaved?()
                dismiss()
            } catch {
                let msg = error.localizedDescription
                if msg.contains("time_overlap") {
                    errorMessage = "Ce créneau chevauche une entrée existante. Modifie les horaires."
                } else if msg.contains("not_assigned") {
                    errorMessage = "Tu n'es pas assigné à cette tâche."
                } else if msg.contains("invalid_time_range") {
                    errorMessage = "Plage horaire invalide."
                } else {
                    errorMessage = msg
                }
            }
        }
    }

    private func formatDuration(_ s: Int) -> String {
        let h = s / 3600; let m = (s % 3600) / 60
        if h > 0 { return "\(h)h \(String(format: "%02d", m))m" }
        return "\(m)m"
    }

    @ViewBuilder
    private func field<Content: View>(label: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.system(size: 12, weight: .medium))
            content()
        }
    }
}
