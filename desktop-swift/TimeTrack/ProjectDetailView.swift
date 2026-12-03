import SwiftUI

struct ProjectDetailView: View {
    @StateObject private var vm: ProjectDetailViewModel
    var onCancel: (() -> Void)?
    let project: Project?
    @State private var showEditProject = false

    init(projectId: String, projectName: String, project: Project? = nil, onCancel: (() -> Void)? = nil) {
        _vm = StateObject(wrappedValue: ProjectDetailViewModel(projectId: projectId, projectName: projectName, project: project))
        self.project = project
        self.onCancel = onCancel
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {

                // ── Header ────────────────────────────────────────────────────
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 6) {
                        TTSectionLabel("Projet")
                        Text(vm.projectName)
                            .font(.system(size: 24, weight: .bold))
                            .foregroundStyle(Color.ttText)
                        HStack(spacing: 8) {
                            if project?.status == "completed" {
                                StatusBadge(label: "Terminé", color: .blue)
                            } else {
                                StatusBadge(label: "En cours")
                            }
                            Text("\(vm.branches.count) tâche\(vm.branches.count == 1 ? "" : "s")")
                                .font(.system(size: 12))
                                .foregroundStyle(Color.ttMuted)
                        }
                    }
                    Spacer()
                    if project?.status == "completed" {
                        Button(action: { vm.showReactivateConfirm = true }) {
                            Label("Remettre en cours", systemImage: "arrow.uturn.left.circle")
                                .font(.system(size: 12))
                        }
                        .buttonStyle(.bordered)
                        .tint(.blue)
                        .disabled(vm.isCompleting)
                        .confirmationDialog("Remettre en cours ?", isPresented: $vm.showReactivateConfirm, titleVisibility: .visible) {
                            Button("Remettre en cours") {
                                Task { await vm.reactivateProject(onReactivated: { onCancel?() }) }
                            }
                            Button("Annuler", role: .cancel) {}
                        } message: {
                            Text("Le statut \"Terminé\" et la date de complétion seront effacés.")
                        }
                    } else {
                        Button(action: { vm.showCompleteConfirm = true }) {
                            Label("Terminer", systemImage: "checkmark.circle.fill")
                                .font(.system(size: 12))
                        }
                        .buttonStyle(.bordered)
                        .tint(.green)
                        .disabled(vm.isCompleting)
                        .confirmationDialog("Terminer ce projet ?", isPresented: $vm.showCompleteConfirm, titleVisibility: .visible) {
                            Button("Terminer le projet") {
                                Task { await vm.completeProject(onCompleted: { onCancel?() }) }
                            }
                            Button("Annuler", role: .cancel) {}
                        } message: {
                            Text("Le projet sera marqué comme terminé. Le delta entre le temps alloué et le temps réel sera calculé.")
                        }
                    }
                    Button(action: { showEditProject = true }) {
                        Label("Modifier", systemImage: "pencil")
                            .font(.system(size: 12))
                    }
                    .buttonStyle(.bordered)
                    .sheet(isPresented: $showEditProject) {
                        EditProjectSheet(
                            projectId: project?.id ?? vm.projectId,
                            initialName: project?.name ?? vm.projectName,
                            initialColor: project?.color ?? "",
                            onSave: { onCancel?() }
                        )
                    }
                    .onChange(of: showEditProject) { _, isOpen in
                        if !isOpen { Task { await vm.load() } }
                    }
                    Button(role: .destructive, action: { vm.showDeleteConfirm = true }) {
                        Label("Supprimer", systemImage: "trash")
                            .font(.system(size: 12))
                    }
                    .buttonStyle(.bordered)
                    .confirmationDialog("Supprimer ce projet ?", isPresented: $vm.showDeleteConfirm, titleVisibility: .visible) {
                        Button("Supprimer", role: .destructive) {
                            Task { await vm.deleteProject(onDeleted: { onCancel?() }) }
                        }
                        Button("Annuler", role: .cancel) {}
                    } message: {
                        Text("Toutes les tâches et entrées de temps seront supprimées. Cette action est irréversible.")
                    }
                    if let err = vm.timerError {
                        Text(err).font(.system(size: 11)).foregroundStyle(.red)
                    }
                }

                // ── Budget devis ──────────────────────────────────────────────
                ProjectBudgetSection(vm: vm)

                // ── Budget global ─────────────────────────────────────────────
                BudgetOverviewSection(vm: vm)

                // ── Membres ───────────────────────────────────────────────────
                if !vm.members.isEmpty || !vm.allUsers.isEmpty {
                    MembersSection(vm: vm)
                }

                // ── Avertissement aucune tâche ───────────────────────────────
                if !vm.isLoading && vm.branches.isEmpty {
                    HStack(spacing: 8) {
                        Image(systemName: "exclamationmark.triangle.fill")
                            .foregroundStyle(.yellow)
                        Text("Ce projet n'a pas encore de tâche. Créez-en une ci-dessous.")
                            .font(.system(size: 13))
                            .foregroundStyle(Color.ttMuted)
                    }
                    .padding(12)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color.yellow.opacity(0.1))
                    .cornerRadius(8)
                }

                // ── Tâches ────────────────────────────────────────────────────
                if !vm.branches.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        TTSectionLabel("Tâches")
                        VStack(spacing: 10) {
                            ForEach(Array(vm.branches.enumerated()), id: \.element.id) { idx, branch in
                                BranchCardView(branch: branch, colorIndex: idx, vm: vm)
                            }
                        }
                    }
                }

                // ── Créer une tâche ───────────────────────────────────────────
                CreateBranchSection(vm: vm)

                // ── Calendrier d'activité ─────────────────────────────────────
                VStack(alignment: .leading, spacing: 10) {
                    TTSectionLabel("Calendrier d'activité")
                    ActivityCalendarView(projectId: vm.projectId)
                        .frame(minHeight: 320)
                }

                // ── Assigner un membre ─────────────────────────────────────────
                AssignMemberSection(vm: vm)

                // ── Historique ────────────────────────────────────────────────
                HistorySection(history: vm.history, vm: vm)
            }
            .padding(32)
        }
        .background(Color.ttBg)
        .task { await vm.load() }
        .overlay {
            if vm.isLoading { ProgressView() }
        }
    }
}


// ── Budget Overview ───────────────────────────────────────────────────────────

struct BudgetOverviewSection: View {
    @ObservedObject var vm: ProjectDetailViewModel

    var remaining: Int { max(0, vm.totalAllocatedSeconds - vm.totalLoggedSeconds) }

    var body: some View {
        TTCard {
            VStack(spacing: 16) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 4) {
                        TTSectionLabel("Budget total")
                        HStack(alignment: .lastTextBaseline, spacing: 6) {
                            Text(vm.formatDuration(vm.totalLoggedSeconds))
                                .font(.system(size: 32, weight: .bold))
                                .foregroundStyle(Color.ttText)
                                .monospacedDigit()
                            Text("/ \(vm.formatDuration(vm.totalAllocatedSeconds))")
                                .font(.system(size: 15))
                                .foregroundStyle(Color.ttMuted)
                        }
                    }
                    Spacer()
                    VStack(alignment: .trailing, spacing: 2) {
                        Text("\(vm.consumedPct)%")
                            .font(.system(size: 26, weight: .bold))
                            .foregroundStyle(Color.ttAccent)
                        Text("consommé · \(vm.formatDuration(remaining)) restantes")
                            .font(.system(size: 11))
                            .foregroundStyle(Color.ttMuted)
                    }
                }
                BudgetBar(pct: vm.consumedPct, height: 9)

                if let s = vm.completionSummary {
                    Divider()
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("ALLOUÉ").font(.system(size: 10, weight: .semibold)).foregroundStyle(Color.ttMuted).tracking(0.6)
                            Text(vm.formatDuration(s.allocated_seconds)).font(.system(size: 14, weight: .semibold)).foregroundStyle(Color.ttText)
                        }
                        Spacer()
                        VStack(alignment: .center, spacing: 2) {
                            Text("RÉEL").font(.system(size: 10, weight: .semibold)).foregroundStyle(Color.ttMuted).tracking(0.6)
                            Text(vm.formatDuration(s.actual_seconds)).font(.system(size: 14, weight: .semibold)).foregroundStyle(Color.ttText)
                        }
                        Spacer()
                        VStack(alignment: .trailing, spacing: 2) {
                            Text("DELTA").font(.system(size: 10, weight: .semibold)).foregroundStyle(Color.ttMuted).tracking(0.6)
                            let delta = s.delta_seconds
                            Text(delta >= 0 ? "+\(vm.formatDuration(delta))" : "-\(vm.formatDuration(abs(delta)))")
                                .font(.system(size: 14, weight: .bold))
                                .foregroundStyle(delta >= 0 ? Color.green : Color.red)
                        }
                    }
                }
            }
        }
    }
}

// ── Budget devis ─────────────────────────────────────────────────────────────

struct ProjectBudgetSection: View {
    @ObservedObject var vm: ProjectDetailViewModel

    private func formatEur(_ value: Double) -> String {
        let f = NumberFormatter()
        f.numberStyle = .currency; f.currencyCode = "EUR"; f.locale = Locale(identifier: "fr_FR")
        return f.string(from: NSNumber(value: value)) ?? "\(value) €"
    }

    var body: some View {
        // Budget total = somme des budgets des tâches
        let totalHt = vm.branches.reduce(0.0) { $0 + ($1.budget_ht ?? 0) }
        let hasAnyBudget = vm.branches.contains { $0.budget_ht != nil }
        let allocatedH = Double(vm.branches.reduce(0) { $0 + $1.allocatedSeconds }) / 3600.0
        let tauxCible = vm.tauxHorairePerso ?? (allocatedH > 0 && totalHt > 0 ? totalHt / allocatedH : 0)

        TTCard {
            VStack(alignment: .leading, spacing: 10) {
                TTSectionLabel("Budget devis")
                if hasAnyBudget {
                    HStack(spacing: 20) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("HT").font(.system(size: 10, weight: .semibold)).foregroundStyle(Color.ttMuted).tracking(0.6)
                            Text(formatEur(totalHt)).font(.system(size: 20, weight: .bold)).foregroundStyle(Color.ttText)
                        }
                        VStack(alignment: .leading, spacing: 2) {
                            Text("TTC (20%)").font(.system(size: 10, weight: .semibold)).foregroundStyle(Color.ttMuted).tracking(0.6)
                            Text(formatEur(totalHt * 1.2)).font(.system(size: 20, weight: .bold)).foregroundStyle(Color.ttMuted)
                        }
                        if tauxCible > 0 {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Taux cible").font(.system(size: 10, weight: .semibold)).foregroundStyle(Color.ttMuted).tracking(0.6)
                                Text(formatEur(tauxCible) + "/h").font(.system(size: 20, weight: .bold)).foregroundStyle(Color.ttText)
                            }
                        }
                    }
                } else {
                    Text("Ajoutez un budget sur chaque tâche pour voir le total ici.")
                        .font(.system(size: 13)).foregroundStyle(Color.ttMuted)
                }
            }
        }
    }
}

// ── Membres ───────────────────────────────────────────────────────────────────

struct MembersSection: View {
    @ObservedObject var vm: ProjectDetailViewModel
    @State private var selectedNewUserId = ""
    @State private var isAdding = false
    @State private var addError: String?

    private var availableToAdd: [ProjectMember] {
        let memberIds = Set(vm.members.map { $0.id })
        return vm.allUsers.filter { !memberIds.contains($0.id) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            TTSectionLabel("Membres")
            TTCard {
                VStack(alignment: .leading, spacing: 10) {
                    FlowLayout(spacing: 8) {
                        ForEach(Array(vm.members.enumerated()), id: \.element.id) { idx, member in
                            HStack(spacing: 7) {
                                AvatarView(name: member.displayName, size: 22, colorIndex: idx)
                                Text(member.displayName)
                                    .font(.system(size: 12))
                                    .foregroundStyle(Color.ttText)
                            }
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(Color.ttSurface)
                            .clipShape(Capsule())
                            .overlay(Capsule().strokeBorder(Color.ttBorder, lineWidth: 1))
                        }
                    }
                    if !availableToAdd.isEmpty {
                        Divider()
                        HStack(spacing: 8) {
                            Picker("", selection: $selectedNewUserId) {
                                Text("Ajouter un membre…").tag("")
                                ForEach(availableToAdd) { u in Text(u.displayName).tag(u.id) }
                            }
                            .labelsHidden()
                            Button(action: addMember) {
                                if isAdding { ProgressView().controlSize(.small) }
                                else {
                                    Text("Ajouter")
                                        .font(.system(size: 12, weight: .semibold))
                                        .foregroundStyle(.white)
                                        .padding(.horizontal, 10).padding(.vertical, 5)
                                        .background(Color.ttAccent)
                                        .clipShape(RoundedRectangle(cornerRadius: 7))
                                }
                            }
                            .buttonStyle(.plain)
                            .disabled(isAdding || selectedNewUserId.isEmpty)
                        }
                        if let err = addError {
                            Text(err).font(.system(size: 11)).foregroundStyle(.red)
                        }
                    }
                }
            }
        }
    }

    private func addMember() {
        guard !selectedNewUserId.isEmpty else { return }
        isAdding = true; addError = nil
        Task {
            defer { isAdding = false }
            do {
                try await SupabaseService.shared.addProjectMember(projectId: vm.projectId, userId: selectedNewUserId)
                selectedNewUserId = ""
                await vm.load()
            } catch {
                addError = "Impossible d'ajouter ce membre"
            }
        }
    }
}

// ── Branch card ───────────────────────────────────────────────────────────────

private func formatEurSwift(_ value: Double) -> String {
    let f = NumberFormatter()
    f.numberStyle = .currency
    f.currencyCode = "EUR"
    f.locale = Locale(identifier: "fr_FR")
    return f.string(from: NSNumber(value: value)) ?? "\(value) €"
}

struct BranchBudgetRow: View {
    let branch: BranchWithStats
    @ObservedObject var vm: ProjectDetailViewModel
    @Binding var editingBudget: Bool
    @Binding var budgetInput: String
    @Binding var isSavingBudget: Bool

    var body: some View {
        let ht = branch.budget_ht ?? 0
        let loggedH = Double(branch.logged_seconds) / 3600.0
        let allocatedH = branch.allocated_hours ?? 0
        let tauxCible = vm.tauxHorairePerso ?? (allocatedH > 0 && ht > 0 ? ht / allocatedH : 0)
        let tauxEffectif: Double? = ht > 0 && loggedH > 0 ? ht / loggedH : nil
        let minLoggedH = max(1.0, allocatedH * 0.2)
        let tauxEffectifFiable = loggedH >= minLoggedH
        let tauxEffectifBetter = tauxEffectif != nil && tauxCible > 0 && tauxEffectif! > tauxCible
        let coutReel = tauxCible * loggedH
        let marge = ht - coutReel
        let isOver = tauxCible > 0 && loggedH > 0 && ht > 0 && coutReel > ht
        let barPct = tauxCible > 0 && loggedH > 0 && ht > 0 ? min(coutReel / ht, 1.0) : 0.0
        let rentaPct = tauxCible > 0 && loggedH > 0 && ht > 0 ? Int(round(marge / ht * 100)) : 0

        VStack(alignment: .leading, spacing: 6) {
            Divider().background(Color.ttBorder)
            HStack {
                Text("Budget devis")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundStyle(Color.ttMuted)
                Spacer()
                if !editingBudget {
                    Button(branch.budget_ht != nil ? "Modifier" : "+ Ajouter") {
                        budgetInput = branch.budget_ht.map { String($0) } ?? ""
                        editingBudget = true
                    }
                    .font(.system(size: 11))
                    .foregroundStyle(Color.ttMuted)
                    .buttonStyle(.plain)
                }
            }

            if editingBudget {
                HStack(spacing: 6) {
                    TextField("Budget HT (€)", text: $budgetInput)
                        .textFieldStyle(.roundedBorder)
                        .font(.system(size: 12))
                    Button("OK") {
                        isSavingBudget = true
                        let val = Double(budgetInput.replacingOccurrences(of: ",", with: "."))
                        Task {
                            try? await SupabaseService.shared.updateBranchBudget(branchId: branch.id, budgetHt: val)
                            await vm.load()
                            editingBudget = false
                            isSavingBudget = false
                        }
                    }
                    .buttonStyle(.plain)
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(Color.ttAccent)
                    .disabled(isSavingBudget)
                    Button("✕") { editingBudget = false }
                        .buttonStyle(.plain)
                        .font(.system(size: 12))
                        .foregroundStyle(Color.ttMuted)
                }
            } else if let budget = branch.budget_ht {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("HT").font(.system(size: 10)).foregroundStyle(Color.ttMuted)
                        Text(formatEurSwift(budget)).font(.system(size: 13, weight: .semibold)).foregroundStyle(Color.ttText)
                    }
                    VStack(alignment: .leading, spacing: 1) {
                        Text("TTC").font(.system(size: 10)).foregroundStyle(Color.ttMuted)
                        Text(formatEurSwift(budget * 1.2)).font(.system(size: 13)).foregroundStyle(Color.ttMuted)
                    }
                    if tauxEffectif != nil {
                        VStack(alignment: .leading, spacing: 1) {
                            Text("Taux effectif").font(.system(size: 10)).foregroundStyle(Color.ttMuted)
                            if tauxEffectifFiable, let te = tauxEffectif {
                                Text(formatEurSwift(te) + "/h")
                                    .font(.system(size: 12, weight: .semibold))
                                    .foregroundStyle(tauxEffectifBetter ? Color.green : Color.red)
                            } else {
                                Text("—")
                                    .font(.system(size: 12, weight: .semibold))
                                    .foregroundStyle(Color.ttMuted)
                            }
                        }
                    }
                }
                if tauxCible > 0 && loggedH > 0 {
                    VStack(alignment: .leading, spacing: 3) {
                        HStack {
                            Text("Rentabilité").font(.system(size: 10)).foregroundStyle(Color.ttMuted)
                            Spacer()
                            Text("\(isOver ? "−" : "+")\(formatEurSwift(abs(marge))) (\(isOver ? "−" : "+")\(abs(rentaPct))%)")
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(isOver ? Color.red : Color.green)
                        }
                        GeometryReader { geo in
                            ZStack(alignment: .leading) {
                                RoundedRectangle(cornerRadius: 3).fill(Color.ttBorder).frame(height: 5)
                                RoundedRectangle(cornerRadius: 3)
                                    .fill(isOver ? Color.red : Color.green)
                                    .frame(width: geo.size.width * barPct, height: 5)
                            }
                        }
                        .frame(height: 5)
                    }
                }
            } else {
                Text("Aucun budget défini")
                    .font(.system(size: 11))
                    .foregroundStyle(Color.ttMuted)
            }
        }
    }
}

struct BranchCardView: View {
    let branch: BranchWithStats
    var colorIndex: Int = 0
    @ObservedObject var vm: ProjectDetailViewModel
    @State private var showDetail = false
    @State private var isHovered = false
    @State private var editingBudget = false
    @State private var budgetInput = ""
    @State private var isSavingBudget = false
    @State private var showManualEntry = false
    @State private var manualHours = "0"
    @State private var manualMinutes = "0"
    @State private var manualDate = Date()
    @State private var isSavingManual = false
    @State private var isTogglingStatus = false

    var body: some View {
        TTCard {
            VStack(spacing: 12) {

                // ── Ligne 1 : Avatar / nom / stats / Détails ─────────────────

                HStack(spacing: 12) {
                    HStack(spacing: 11) {
                        AvatarView(
                            name: branch.branch_assignments.first?.displayName ?? branch.name,
                            size: 34,
                            colorIndex: colorIndex,
                            hexColor: branch.color
                        )
                        VStack(alignment: .leading, spacing: 2) {
                            Text(branch.name)
                                .font(.system(size: 14, weight: .semibold))
                                .foregroundStyle(Color.ttText)
                                .lineLimit(1)
                            Text(branch.branch_assignments.first?.displayName ?? "Non assigné")
                                .font(.system(size: 12))
                                .foregroundStyle(Color.ttMuted)
                        }
                    }

                    Spacer()

                    HStack(spacing: 16) {
                        VStack(alignment: .trailing, spacing: 2) {
                            HStack(alignment: .lastTextBaseline, spacing: 4) {
                                Text(vm.formatDuration(branch.logged_seconds))
                                    .font(.system(size: 14, weight: .bold, design: .monospaced))
                                    .foregroundStyle(Color.ttText)
                                Text("/ \(vm.formatDuration(branch.allocatedSeconds))")
                                    .font(.system(size: 12))
                                    .foregroundStyle(Color.ttMuted)
                            }
                            Text("\(branch.consumedPct)% · \(vm.formatDuration(branch.remainingSeconds)) restant")
                                .font(.system(size: 11))
                                .foregroundStyle(Color.ttMuted)
                        }

                        Button { showDetail = true } label: {
                            Text("Détails")
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(Color.ttMuted)
                                .padding(.horizontal, 10).padding(.vertical, 5)
                                .background(Color(nsColor: .controlBackgroundColor))
                                .clipShape(RoundedRectangle(cornerRadius: 6))
                        }
                        .buttonStyle(.plain)
                    }
                }

                // ── Budget bar (heures) ───────────────────────────────────────
                BudgetBar(pct: branch.consumedPct, height: 6)

                // ── Budget devis ──────────────────────────────────────────────
                BranchBudgetRow(branch: branch, vm: vm, editingBudget: $editingBudget, budgetInput: $budgetInput, isSavingBudget: $isSavingBudget)

                // ── Ligne 2 : zone timer ──────────────────────────────────────
                let isActive     = vm.activeTimerBranchId == branch.id
                let isPausedHere = vm.isPaused && vm.pausedBranchId == branch.id
                let isStarting   = vm.startingBranchId == branch.id
                let anyBusy      = vm.startingBranchId != nil

                Divider().background(Color.ttBorder)

                HStack(spacing: 8) {
                    if isActive {
                        Circle().fill(Color.ttAccent).frame(width: 7, height: 7)
                            .modifier(PulseModifier2())
                        Text(formatElapsed(vm.elapsed))
                            .font(.system(size: 13, weight: .bold, design: .monospaced))
                            .foregroundStyle(Color.ttAccent)
                        Spacer()
                        timerBtn(label: "Pause", icon: "pause.fill", accent: Color.ttAccent, bg: Color.ttAccentBg) {
                            Task { await vm.pauseTimer() }
                        }
                        timerBtn(label: "Arrêter", icon: "stop.fill", accent: .red, bg: Color.red.opacity(0.08)) {
                            Task { await vm.stopTimer() }
                        }
                    } else if isPausedHere {
                        Image(systemName: "pause.fill").font(.system(size: 9)).foregroundStyle(Color.ttMuted)
                        Text("En pause · \(formatElapsed(vm.elapsed))")
                            .font(.system(size: 12, weight: .medium, design: .monospaced))
                            .foregroundStyle(Color.ttMuted)
                        Spacer()
                        timerBtn(label: "Reprendre", icon: "play.fill", accent: Color.ttAccent, bg: Color.ttAccentBg) {
                            Task { await vm.resumeTimer() }
                        }
                        timerBtn(label: "Arrêter", icon: "stop.fill", accent: .red, bg: Color.red.opacity(0.08)) {
                            Task { await vm.stopTimer() }
                        }
                    } else {
                        Text("Timer")
                            .font(.system(size: 12))
                            .foregroundStyle(Color.ttMuted)
                        Spacer()
                        Button {
                            Task { await vm.startTimer(branchId: branch.id) }
                        } label: {
                            HStack(spacing: 5) {
                                if isStarting {
                                    ProgressView().controlSize(.mini)
                                } else {
                                    Image(systemName: "play.fill").font(.system(size: 9))
                                }
                                Text("Lancer").font(.system(size: 12, weight: .semibold))
                            }
                            .foregroundStyle(Color.ttAccent)
                            .padding(.horizontal, 12).padding(.vertical, 6)
                            .background(Color.ttAccentBg)
                            .clipShape(RoundedRectangle(cornerRadius: 7))
                            .overlay(RoundedRectangle(cornerRadius: 7).strokeBorder(Color.ttAccent.opacity(0.25), lineWidth: 1))
                        }
                        .buttonStyle(.plain)
                        .disabled(anyBusy)
                    }
                }
                .frame(minHeight: 28)

                // ── Saisie manuelle + Terminer ────────────────────────────────
                if showManualEntry {
                    Divider().background(Color.ttBorder)
                    VStack(spacing: 8) {
                        HStack(spacing: 8) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Heures").font(.system(size: 10)).foregroundStyle(Color.ttMuted)
                                TextField("0", text: $manualHours)
                                    .textFieldStyle(.roundedBorder).frame(width: 50).font(.system(size: 12))
                            }
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Minutes").font(.system(size: 10)).foregroundStyle(Color.ttMuted)
                                TextField("0", text: $manualMinutes)
                                    .textFieldStyle(.roundedBorder).frame(width: 50).font(.system(size: 12))
                            }
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Date").font(.system(size: 10)).foregroundStyle(Color.ttMuted)
                                DatePicker("", selection: $manualDate, displayedComponents: .date)
                                    .labelsHidden().font(.system(size: 12))
                            }
                            Spacer()
                        }
                        HStack(spacing: 6) {
                            Button(isSavingManual ? "…" : "Ajouter") {
                                Task {
                                    let h = Double(manualHours) ?? 0
                                    let m = Double(manualMinutes) ?? 0
                                    let total = h * 3600 + m * 60
                                    guard total > 0 else { showManualEntry = false; return }
                                    isSavingManual = true
                                    var comps = Calendar.current.dateComponents([.year, .month, .day], from: manualDate)
                                    comps.hour = 9; comps.minute = 0; comps.second = 0
                                    let start = Calendar.current.date(from: comps) ?? manualDate
                                    let end = start.addingTimeInterval(total)
                                    try? await SupabaseService.shared.createManualEntry(branchId: branch.id, startedAt: start, endedAt: end)
                                    await vm.load()
                                    isSavingManual = false
                                    showManualEntry = false
                                    manualHours = "0"; manualMinutes = "0"
                                }
                            }
                            .buttonStyle(.borderedProminent).controlSize(.small).tint(Color.ttAccent)
                            .disabled(isSavingManual)
                            Button("Annuler") { showManualEntry = false }
                                .buttonStyle(.bordered).controlSize(.small)
                        }
                    }
                } else {
                    Divider().background(Color.ttBorder)
                    HStack(spacing: 6) {
                        Button("+ Temps manuel") { showManualEntry = true }
                            .buttonStyle(.bordered).controlSize(.small)
                            .font(.system(size: 11))
                        Spacer()
                        if branch.status != "completed" {
                            Button(isTogglingStatus ? "…" : "✓ Terminer") {
                                Task {
                                    isTogglingStatus = true
                                    try? await SupabaseService.shared.completeBranch(branchId: branch.id)
                                    await vm.load()
                                    isTogglingStatus = false
                                }
                            }
                            .buttonStyle(.bordered).controlSize(.small)
                            .font(.system(size: 11))
                            .foregroundStyle(.green)
                            .disabled(isTogglingStatus)
                        }
                    }
                }

            }
        }
        .overlay {
            if branch.status == "completed" {
                ZStack {
                    Color.green.opacity(0.45)
                    Rectangle()
                        .fill(.ultraThinMaterial)
                        .opacity(0.6)
                    HStack(spacing: 12) {
                        Text("✓ Terminée")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(Color(nsColor: .controlTextColor).opacity(0.85))
                        Button(isTogglingStatus ? "…" : "Reprendre") {
                            Task {
                                isTogglingStatus = true
                                try? await SupabaseService.shared.reactivateBranch(branchId: branch.id)
                                await vm.load()
                                isTogglingStatus = false
                            }
                        }
                        .buttonStyle(.bordered)
                        .controlSize(.small)
                        .disabled(isTogglingStatus)
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 10))
                .allowsHitTesting(true)
            }
        }
        .sheet(isPresented: $showDetail, onDismiss: {
            Task { await vm.load() }
        }) {
            BranchDetailView(
                branch: branch,
                projectId: vm.projectId,
                projectName: vm.projectName,
                onDelete: {
                    showDetail = false
                    Task { await vm.load() }
                }
            )
            .frame(minWidth: 480, minHeight: 500)
        }
    }
}

// ── Créer une tâche ───────────────────────────────────────────────────────────

struct CreateBranchSection: View {
    @ObservedObject var vm: ProjectDetailViewModel
    @State private var expanded = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Button {
                withAnimation(.easeInOut(duration: 0.2)) { expanded.toggle() }
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: expanded ? "minus.circle.fill" : "plus.circle.fill")
                        .foregroundStyle(Color.ttAccent)
                    Text("Nouvelle tâche")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(Color.ttAccent)
                }
            }
            .buttonStyle(.plain)

            if expanded {
                TTCard {
                    VStack(alignment: .leading, spacing: 12) {
                        HStack(spacing: 12) {
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Nom").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.ttMuted)
                                TextField("Nom de la tâche", text: $vm.newBranchName)
                                    .textFieldStyle(.roundedBorder)
                            }
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Heures allouées").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.ttMuted)
                                TextField("ex. 10", text: $vm.newBranchHours)
                                    .textFieldStyle(.roundedBorder)
                                    .frame(maxWidth: 120)
                            }
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Budget HT (€)").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.ttMuted)
                                TextField("ex. 1500", text: $vm.newBranchBudget)
                                    .textFieldStyle(.roundedBorder)
                                    .frame(maxWidth: 120)
                            }
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Assigner à").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.ttMuted)
                            Picker("Assigner à", selection: $vm.newBranchAssignedUserId) {
                                Text("Sélectionner un membre…").tag("")
                                ForEach(vm.allUsers, id: \.id) { u in
                                    Text(u.displayName).tag(u.id)
                                }
                            }
                            .labelsHidden()
                        }
                        ColorPaletteView(selectedColor: $vm.newBranchColor, label: "Couleur (optionnel)")
                        if let err = vm.errorMessage {
                            Text(err).font(.system(size: 11)).foregroundStyle(.red)
                        }
                        if vm.saveSuccess {
                            Text("✓ Tâche créée !").font(.system(size: 11)).foregroundStyle(Color.ttAccent)
                        }
                        Button(action: { Task { await vm.createBranch() } }) {
                            if vm.isSaving {
                                ProgressView().controlSize(.small)
                            } else {
                                Text("Créer la tâche")
                                    .font(.system(size: 13, weight: .semibold))
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 16)
                                    .padding(.vertical, 8)
                                    .background(Color.ttAccent)
                                    .clipShape(RoundedRectangle(cornerRadius: 8))
                            }
                        }
                        .buttonStyle(.plain)
                        .disabled(vm.isSaving || vm.newBranchName.isEmpty || vm.newBranchHours.isEmpty || vm.newBranchAssignedUserId.isEmpty)
                    }
                }
                .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
    }
}

// ── Assigner un membre ────────────────────────────────────────────────────────

struct AssignMemberSection: View {
    @ObservedObject var vm: ProjectDetailViewModel
    @State private var selectedBranchId = ""
    @State private var selectedMemberId = ""
    @State private var isAssigning = false
    @State private var assignSuccess = false
    @State private var assignError: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            TTSectionLabel("Assigner un membre à une tâche")
            TTCard {
                VStack(alignment: .leading, spacing: 12) {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Tâche").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.ttMuted)
                            Picker("", selection: $selectedBranchId) {
                                Text("Choisir une tâche").tag("")
                                ForEach(vm.branches) { b in Text(b.name).tag(b.id) }
                            }
                            .labelsHidden()
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Membre").font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.ttMuted)
                            Picker("", selection: $selectedMemberId) {
                                Text("Choisir un membre").tag("")
                                ForEach(vm.members) { m in Text(m.displayName).tag(m.id) }
                            }
                            .labelsHidden()
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text(" ").font(.system(size: 11))
                            Button(action: assign) {
                                if isAssigning { ProgressView().controlSize(.small) }
                                else {
                                    Text("Assigner")
                                        .font(.system(size: 12, weight: .semibold))
                                        .foregroundStyle(.white)
                                        .padding(.horizontal, 12).padding(.vertical, 6)
                                        .background(Color.ttAccent)
                                        .clipShape(RoundedRectangle(cornerRadius: 7))
                                }
                            }
                            .buttonStyle(.plain)
                            .disabled(isAssigning || selectedBranchId.isEmpty || selectedMemberId.isEmpty)
                        }
                    }
                    if let err = assignError { Text(err).font(.system(size: 11)).foregroundStyle(.red) }
                    if assignSuccess { Text("✓ Membre assigné !").font(.system(size: 11)).foregroundStyle(Color.ttAccent) }
                }
            }
        }
    }

    private func assign() {
        isAssigning = true; assignSuccess = false; assignError = nil
        Task {
            defer { isAssigning = false }
            do {
                try await SupabaseService.shared.assignUserToBranch(branchId: selectedBranchId, userId: selectedMemberId)
                assignSuccess = true
                selectedBranchId = ""; selectedMemberId = ""
                await vm.load()
            } catch {
                assignError = "Impossible d'assigner ce membre"
            }
        }
    }
}

// ── Historique ────────────────────────────────────────────────────────────────

struct HistorySection: View {
    let history: [HistoryEntry]
    @ObservedObject var vm: ProjectDetailViewModel

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            TTSectionLabel("Historique")
            if history.isEmpty {
                Text("Aucune session enregistrée")
                    .font(.system(size: 13))
                    .foregroundStyle(Color.ttMuted)
            } else {
                TTCard {
                    VStack(spacing: 0) {
                        // Header
                        HStack {
                            Text("Date").frame(width: 100, alignment: .leading)
                            Text("Tâche").frame(maxWidth: .infinity, alignment: .leading)
                            Text("Membre").frame(width: 120, alignment: .leading)
                            Text("Durée").frame(width: 70, alignment: .trailing)
                        }
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(Color.ttMuted)
                        .padding(.horizontal, 4)
                        .padding(.bottom, 8)

                        Divider().background(Color.ttBorder)

                        ForEach(history) { entry in
                            HStack {
                                Text(entry.startedAt, style: .date)
                                    .frame(width: 100, alignment: .leading)
                                    .foregroundStyle(Color.ttMuted)
                                Text(entry.branchName)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .fontWeight(.medium)
                                Text(entry.userName)
                                    .frame(width: 120, alignment: .leading)
                                    .foregroundStyle(Color.ttMuted)
                                Text(vm.formatDuration(entry.totalSeconds))
                                    .frame(width: 70, alignment: .trailing)
                                    .fontWeight(.semibold)
                                    .monospacedDigit()
                            }
                            .font(.system(size: 13))
                            .foregroundStyle(Color.ttText)
                            .padding(.horizontal, 4)
                            .padding(.vertical, 10)

                            if entry.id != history.last?.id {
                                Divider().background(Color.ttBorder)
                            }
                        }
                    }
                }
            }
        }
    }
}

// ── Modifier projet ──────────────────────────────────────────────────────────

struct EditProjectSheet: View {
    let projectId: String
    let initialName: String
    let initialColor: String
    var onSave: (() -> Void)?

    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var selectedColor: String? = nil
    @State private var isSaving = false
    @State private var error: String?

    @State private var members: [ProjectMember] = []
    @State private var allUsers: [ProjectMember] = []
    @State private var selectedNewUserId = ""
    @State private var isAddingMember = false
    @State private var memberError: String?

    private var availableToAdd: [ProjectMember] {
        let ids = Set(members.map { $0.id })
        return allUsers.filter { !ids.contains($0.id) }
    }

    private let palette = ["#6366F1","#8B5CF6","#EC4899","#EF4444","#F97316","#EAB308","#22C55E","#14B8A6","#06B6D4","#3B82F6","#64748B","#A3A3A3"]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Text("Modifier le projet").font(.system(size: 18, weight: .bold))

                VStack(alignment: .leading, spacing: 6) {
                    Text("Nom").font(.system(size: 12, weight: .semibold)).foregroundStyle(Color.ttMuted)
                    TextField("Nom du projet", text: $name)
                        .textFieldStyle(.roundedBorder)
                }

                VStack(alignment: .leading, spacing: 8) {
                    Text("Couleur").font(.system(size: 12, weight: .semibold)).foregroundStyle(Color.ttMuted)
                    LazyVGrid(columns: Array(repeating: GridItem(.fixed(32), spacing: 8), count: 6), spacing: 8) {
                        ForEach(palette, id: \.self) { hex in
                            Button(action: { selectedColor = (selectedColor == hex) ? nil : hex }) {
                                Circle()
                                    .fill(Color(hex: hex))
                                    .frame(width: 28, height: 28)
                                    .overlay(Circle().stroke(Color.primary, lineWidth: selectedColor == hex ? 2 : 0))
                                    .padding(2)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }

                VStack(alignment: .leading, spacing: 8) {
                    Text("Membres").font(.system(size: 12, weight: .semibold)).foregroundStyle(Color.ttMuted)
                    VStack(spacing: 0) {
                        ForEach(members) { member in
                            HStack {
                                Text(member.displayName).font(.system(size: 13))
                                Spacer()
                                Button(action: { removeMember(member.id) }) {
                                    Text("Retirer").font(.system(size: 11)).foregroundStyle(.red)
                                }
                                .buttonStyle(.plain)
                            }
                            .padding(.vertical, 6)
                            Divider()
                        }
                    }
                    if !availableToAdd.isEmpty {
                        HStack(spacing: 8) {
                            Picker("", selection: $selectedNewUserId) {
                                Text("Ajouter un membre…").tag("")
                                ForEach(availableToAdd) { u in Text(u.displayName).tag(u.id) }
                            }
                            .labelsHidden()
                            Button(action: addMember) {
                                if isAddingMember { ProgressView().controlSize(.small) }
                                else { Text("Ajouter").font(.system(size: 12, weight: .semibold)) }
                            }
                            .buttonStyle(.borderedProminent)
                            .disabled(isAddingMember || selectedNewUserId.isEmpty)
                        }
                    }
                    if let err = memberError {
                        Text(err).font(.system(size: 11)).foregroundStyle(.red)
                    }
                }

                if let err = error {
                    Text(err).font(.system(size: 12)).foregroundStyle(.red)
                }
                HStack {
                    Button("Enregistrer") {
                        guard !name.isEmpty else { return }
                        Task {
                            isSaving = true; defer { isSaving = false }
                            do {
                                try await SupabaseService.shared.updateProject(projectId: projectId, name: name, color: selectedColor)
                                dismiss()
                                onSave?()
                            } catch {
                                self.error = error.localizedDescription
                            }
                        }
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(isSaving || name.isEmpty)
                    Button("Annuler") { dismiss() }.buttonStyle(.plain)
                }
                Spacer()
            }
            .padding(24)
        }
        .frame(minWidth: 360, minHeight: 420)
        .onAppear {
            name = initialName
            selectedColor = initialColor.isEmpty ? nil : initialColor
            Task { await loadMembers() }
        }
    }

    private func loadMembers() async {
        async let m = SupabaseService.shared.getProjectMembers(projectId: projectId)
        async let u = SupabaseService.shared.getAllUsers()
        members = (try? await m) ?? []
        allUsers = (try? await u) ?? []
    }

    private func addMember() {
        guard !selectedNewUserId.isEmpty else { return }
        isAddingMember = true; memberError = nil
        Task {
            defer { isAddingMember = false }
            do {
                try await SupabaseService.shared.addProjectMember(projectId: projectId, userId: selectedNewUserId)
                selectedNewUserId = ""
                await loadMembers()
            } catch {
                memberError = "Impossible d'ajouter ce membre"
            }
        }
    }

    private func removeMember(_ userId: String) {
        Task {
            do {
                try await SupabaseService.shared.removeProjectMember(projectId: projectId, userId: userId)
                await loadMembers()
            } catch {
                memberError = "Impossible de retirer ce membre"
            }
        }
    }
}

// ── Légende ───────────────────────────────────────────────────────────────────

struct LegendRow: View {
    let label: String
    let text: String
    let color: Color
    var body: some View {
        HStack(alignment: .top, spacing: 6) {
            Text(label).font(.system(size: 10, weight: .semibold)).foregroundStyle(color).frame(width: 90, alignment: .leading)
            Text(text).font(.system(size: 10)).foregroundStyle(Color.ttMuted).fixedSize(horizontal: false, vertical: true)
        }
    }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

private func formatElapsed(_ s: Int) -> String {
    String(format: "%02d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60)
}

@ViewBuilder
private func timerBtn(label: String, icon: String, accent: Color, bg: Color, action: @escaping () -> Void) -> some View {
    Button(action: action) {
        HStack(spacing: 4) {
            Image(systemName: icon).font(.system(size: 8))
            Text(label).font(.system(size: 11, weight: .semibold))
        }
        .foregroundStyle(accent)
        .padding(.horizontal, 10).padding(.vertical, 5)
        .background(bg)
        .clipShape(RoundedRectangle(cornerRadius: 6))
        .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(accent.opacity(0.2), lineWidth: 1))
    }
    .buttonStyle(.plain)
}

struct PulseModifier2: ViewModifier {
    @State private var on = false
    func body(content: Content) -> some View {
        content
            .opacity(on ? 0.3 : 1)
            .onAppear {
                withAnimation(.easeInOut(duration: 1).repeatForever(autoreverses: true)) { on = true }
            }
    }
}

// Rétrocompatibilité
typealias SectionTitle = TTSectionLabel

struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? 0
        var x: CGFloat = 0; var y: CGFloat = 0; var maxH: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x + size.width > width, x > 0 { x = 0; y += maxH + spacing; maxH = 0 }
            maxH = max(maxH, size.height); x += size.width + spacing
        }
        return CGSize(width: width, height: y + maxH)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX; var y = bounds.minY; var maxH: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x + size.width > bounds.maxX, x > bounds.minX { x = bounds.minX; y += maxH + spacing; maxH = 0 }
            view.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
            maxH = max(maxH, size.height); x += size.width + spacing
        }
    }
}
