import SwiftUI

// ── ViewModel ─────────────────────────────────────────────────────────────────

@MainActor
class BranchDetailViewModel: ObservableObject {
    @Published var editName: String
    @Published var editHours: String
    @Published var editColor: String?
    @Published var isSaving = false
    @Published var isDeleting = false
    @Published var errorMessage: String?
    @Published var saveSuccess = false
    @Published var entries: [BranchTimeEntry] = []
    @Published var isLoadingEntries = false
    @Published var deletingEntryId: String?

    let branch: BranchWithStats
    let projectId: String
    let projectName: String
    var onDelete: (() -> Void)?

    init(branch: BranchWithStats, projectId: String, projectName: String) {
        self.branch = branch
        self.projectId = projectId
        self.projectName = projectName
        self.editName = branch.name
        self.editHours = branch.allocated_hours.map { h in
            h.truncatingRemainder(dividingBy: 1) == 0 ? String(Int(h)) : String(h)
        } ?? ""
        self.editColor = branch.color
    }

    func save() async {
        guard !editName.isEmpty,
              let hours = Double(editHours.replacingOccurrences(of: ",", with: ".")),
              hours >= 0 else {
            errorMessage = "Nom et heures valides requis."
            return
        }
        isSaving = true
        errorMessage = nil
        defer { isSaving = false }
        do {
            try await SupabaseService.shared.updateBranch(branchId: branch.id, name: editName, allocatedHours: hours, color: editColor)
            saveSuccess = true
        } catch {
            errorMessage = "Impossible de modifier : \(error.localizedDescription)"
        }
    }

    func saveColor(_ color: String?) async {
        do {
            try await SupabaseService.shared.updateBranchColor(branchId: branch.id, color: color)
        } catch {
            errorMessage = "Couleur non enregistrée : \(error.localizedDescription)"
        }
    }

    func delete() async {
        isDeleting = true
        errorMessage = nil
        defer { isDeleting = false }
        do {
            try await SupabaseService.shared.deleteBranch(branchId: branch.id)
            onDelete?()
        } catch {
            errorMessage = "Impossible de supprimer : \(error.localizedDescription)"
        }
    }

    func loadEntries() async {
        isLoadingEntries = true
        defer { isLoadingEntries = false }
        entries = (try? await SupabaseService.shared.getEntriesForBranch(branchId: branch.id)) ?? []
    }

    func deleteEntry(id: String) async {
        deletingEntryId = id
        defer { deletingEntryId = nil }
        do {
            try await SupabaseService.shared.deleteTimeEntry(entryId: id)
            entries.removeAll { $0.id == id }
        } catch {
            errorMessage = "Impossible de supprimer l'entrée."
        }
    }

    func formatDuration(_ seconds: Int) -> String {
        let h = seconds / 3600; let m = (seconds % 3600) / 60
        if h > 0 { return "\(h)h \(String(format: "%02d", m))m" }
        return "\(m)m"
    }
}

// ── Vue ───────────────────────────────────────────────────────────────────────

struct BranchDetailView: View {
    @StateObject private var vm: BranchDetailViewModel
    @Environment(\.dismiss) private var dismiss
    @State private var showDeleteConfirm = false

    init(branch: BranchWithStats, projectId: String, projectName: String, onDelete: (() -> Void)? = nil) {
        let viewModel = BranchDetailViewModel(branch: branch, projectId: projectId, projectName: projectName)
        viewModel.onDelete = onDelete
        _vm = StateObject(wrappedValue: viewModel)
    }

    var loggedSeconds: Int {
        vm.branch.logged_seconds
    }
    var allocatedSeconds: Int {
        Int((vm.branch.allocated_hours ?? 0) * 3600)
    }
    var consumedPct: Int {
        guard allocatedSeconds > 0 else { return 0 }
        return min(100, Int(Double(loggedSeconds) / Double(allocatedSeconds) * 100))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {

                // ── En-tête ───────────────────────────────────────────────────
                VStack(alignment: .leading, spacing: 4) {
                    Text(vm.branch.name)
                        .font(.title2.bold())
                    Text(vm.projectName)
                        .foregroundStyle(.secondary)
                }

                // ── Budget ────────────────────────────────────────────────────
                GroupBox("Budget") {
                    VStack(spacing: 10) {
                        HStack {
                            statRow(label: "Alloué", value: "\(vm.branch.allocated_hours.map { h in h.truncatingRemainder(dividingBy: 1) == 0 ? "\(Int(h))h" : "\(h)h" } ?? "—")")
                            Spacer()
                            statRow(label: "Consommé", value: vm.formatDuration(loggedSeconds))
                            Spacer()
                            statRow(label: "Restant", value: vm.formatDuration(max(0, allocatedSeconds - loggedSeconds)))
                        }
                        GeometryReader { geo in
                            ZStack(alignment: .leading) {
                                RoundedRectangle(cornerRadius: 4).fill(Color.secondary.opacity(0.15)).frame(height: 7)
                                RoundedRectangle(cornerRadius: 4)
                                    .fill(consumedPct > 90 ? Color.red : Color.teal)
                                    .frame(width: geo.size.width * CGFloat(consumedPct) / 100, height: 7)
                            }
                        }
                        .frame(height: 7)
                        Text("\(consumedPct)% consommé")
                            .font(.system(size: 11)).foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(4)
                }

                // ── Membres assignés ──────────────────────────────────────────
                if !vm.branch.branch_assignments.isEmpty {
                    GroupBox("Membres assignés") {
                        VStack(alignment: .leading, spacing: 6) {
                            ForEach(vm.branch.branch_assignments, id: \.user_id) { a in
                                Text(a.displayName)
                                    .font(.system(size: 13))
                            }
                        }
                        .padding(4)
                    }
                }

                // ── Modifier ──────────────────────────────────────────────────
                GroupBox("Modifier la tâche") {
                    VStack(alignment: .leading, spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Nom").font(.system(size: 11)).foregroundStyle(.secondary)
                            TextField("Nom de la tâche", text: $vm.editName)
                                .textFieldStyle(.roundedBorder)
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Heures allouées").font(.system(size: 11)).foregroundStyle(.secondary)
                            TextField("ex. 10", text: $vm.editHours)
                                .textFieldStyle(.roundedBorder)
                        }
                        ColorPaletteView(selectedColor: $vm.editColor, label: "Couleur (optionnel)")
                            .onChange(of: vm.editColor) { _, newColor in
                                Task { await vm.saveColor(newColor) }
                            }
                        if let err = vm.errorMessage {
                            Text(err).font(.system(size: 11)).foregroundStyle(.red)
                        }
                        if vm.saveSuccess {
                            Text("✓ Modifications enregistrées").font(.system(size: 11)).foregroundStyle(.teal)
                        }
                        HStack {
                            Button(vm.isSaving ? "Enregistrement…" : "Enregistrer") {
                                Task { await vm.save() }
                            }
                            .buttonStyle(.borderedProminent)
                            .disabled(vm.isSaving)
                        }
                    }
                    .padding(4)
                }

                // ── Activités ─────────────────────────────────────────────────
                GroupBox("Activités (\(vm.entries.count))") {
                    if vm.isLoadingEntries {
                        HStack { Spacer(); ProgressView(); Spacer() }.padding(8)
                    } else if vm.entries.isEmpty {
                        Text("Aucune entrée de temps.")
                            .font(.system(size: 12)).foregroundStyle(.secondary).padding(4)
                    } else {
                        VStack(spacing: 0) {
                            ForEach(vm.entries) { entry in
                                HStack(spacing: 8) {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(entry.startedAt, style: .date)
                                            .font(.system(size: 11)).foregroundStyle(.secondary)
                                        Text("\(timeString(entry.startedAt)) → \(entry.endedAt.map { timeString($0) } ?? "—")")
                                            .font(.system(size: 12, design: .monospaced))
                                    }
                                    Spacer()
                                    Text(entry.userName)
                                        .font(.system(size: 11)).foregroundStyle(.secondary)
                                        .lineLimit(1)
                                    Text(vm.formatDuration(entry.durationSeconds))
                                        .font(.system(size: 12, design: .monospaced))
                                    Button(role: .destructive) {
                                        Task { await vm.deleteEntry(id: entry.id) }
                                    } label: {
                                        if vm.deletingEntryId == entry.id {
                                            ProgressView().controlSize(.mini)
                                        } else {
                                            Image(systemName: "trash")
                                                .font(.system(size: 11))
                                                .foregroundStyle(.red.opacity(0.7))
                                        }
                                    }
                                    .buttonStyle(.plain)
                                    .disabled(vm.deletingEntryId != nil)
                                }
                                .padding(.vertical, 6)
                                .padding(.horizontal, 4)
                                if entry.id != vm.entries.last?.id {
                                    Divider()
                                }
                            }
                        }
                    }
                }

                // ── Supprimer ─────────────────────────────────────────────────
                GroupBox {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Zone dangereuse").font(.system(size: 12, weight: .semibold)).foregroundStyle(.red)
                        Text("La suppression est définitive et supprime aussi tout l'historique de temps lié à cette tâche.")
                            .font(.system(size: 12)).foregroundStyle(.secondary)
                        Button("Supprimer la tâche", role: .destructive) {
                            showDeleteConfirm = true
                        }
                        .disabled(vm.isDeleting)
                    }
                    .padding(4)
                }
            }
            .padding(24)
        }
        .task { await vm.loadEntries() }
        .confirmationDialog(
            "Supprimer « \(vm.branch.name) » ?",
            isPresented: $showDeleteConfirm,
            titleVisibility: .visible
        ) {
            Button("Supprimer", role: .destructive) {
                Task { await vm.delete() }
            }
            Button("Annuler", role: .cancel) {}
        } message: {
            Text("Cette action est irréversible.")
        }
    }

    private func timeString(_ date: Date) -> String {
        let f = DateFormatter()
        f.dateFormat = "HH:mm"
        return f.string(from: date)
    }

    @ViewBuilder
    func statRow(label: String, value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.system(size: 10)).foregroundStyle(.secondary)
            Text(value).font(.system(size: 12, weight: .semibold, design: .monospaced))
        }
    }
}
