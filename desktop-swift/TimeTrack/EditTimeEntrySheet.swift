import SwiftUI

struct EditTimeEntrySheet: View {
    @Environment(\.dismiss) private var dismiss
    let entry: TimeEntryRow
    let onSaved: () -> Void
    let onDeleted: () -> Void

    @State private var entryDate: Date
    @State private var startTime: Date
    @State private var endTime: Date
    @State private var isSaving = false
    @State private var isDeleting = false
    @State private var errorMessage: String?
    @State private var showDeleteConfirm = false

    init(entry: TimeEntryRow, onSaved: @escaping () -> Void, onDeleted: @escaping () -> Void) {
        self.entry = entry
        self.onSaved = onSaved
        self.onDeleted = onDeleted
        _entryDate = State(initialValue: entry.startedAt)
        _startTime = State(initialValue: entry.startedAt)
        _endTime   = State(initialValue: entry.endedAt)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // ── Header ────────────────────────────────────────────────────────
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Modifier l'entrée").font(.headline)
                    Text(entry.branchName + " · " + entry.projectName)
                        .font(.system(size: 12))
                        .foregroundStyle(.secondary)
                }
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
            VStack(alignment: .leading, spacing: 16) {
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

                let duration = max(0, Int(combinedEnd.timeIntervalSince(combinedStart)))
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

            Divider()
            // ── Actions ───────────────────────────────────────────────────────
            HStack(spacing: 8) {
                Button(role: .destructive, action: { showDeleteConfirm = true }) {
                    if isDeleting {
                        ProgressView().controlSize(.small)
                    } else {
                        Label("Supprimer", systemImage: "trash")
                    }
                }
                .buttonStyle(.bordered)
                .disabled(isSaving || isDeleting)

                Spacer()

                Button("Annuler") { dismiss() }
                    .buttonStyle(.bordered)
                    .disabled(isSaving || isDeleting)

                Button(action: save) {
                    if isSaving {
                        ProgressView().controlSize(.small)
                    } else {
                        Text("Enregistrer")
                    }
                }
                .buttonStyle(.borderedProminent)
                .tint(.teal)
                .disabled(isSaving || isDeleting || combinedEnd <= combinedStart)
            }
            .padding()
        }
        .frame(width: 380)
        .confirmationDialog("Supprimer cette entrée ?", isPresented: $showDeleteConfirm, titleVisibility: .visible) {
            Button("Supprimer", role: .destructive) { deleteEntry() }
            Button("Annuler", role: .cancel) {}
        } message: {
            Text("Cette action est irréversible.")
        }
    }

    private var combinedStart: Date {
        combine(date: entryDate, time: startTime)
    }
    private var combinedEnd: Date {
        combine(date: entryDate, time: endTime)
    }

    private func combine(date: Date, time: Date) -> Date {
        let cal = Calendar.current
        var t = cal.dateComponents([.hour, .minute], from: time)
        let d = cal.dateComponents([.year, .month, .day], from: date)
        t.year = d.year; t.month = d.month; t.day = d.day
        return cal.date(from: t) ?? time
    }

    private func save() {
        guard combinedEnd > combinedStart else {
            errorMessage = "L'heure de fin doit être après l'heure de début"
            return
        }
        isSaving = true
        Task {
            defer { isSaving = false }
            do {
                try await SupabaseService.shared.updateTimeEntry(
                    entryId: entry.id,
                    startedAt: combinedStart,
                    endedAt: combinedEnd
                )
                onSaved()
            } catch {
                errorMessage = "Impossible de mettre à jour l'entrée"
            }
        }
    }

    private func deleteEntry() {
        isDeleting = true
        Task {
            defer { isDeleting = false }
            do {
                try await SupabaseService.shared.deleteTimeEntry(entryId: entry.id)
                onDeleted()
            } catch {
                errorMessage = "Impossible de supprimer l'entrée"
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
