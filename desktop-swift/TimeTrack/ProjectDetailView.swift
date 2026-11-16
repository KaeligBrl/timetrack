import SwiftUI

struct ProjectDetailView: View {
    @StateObject private var vm: ProjectDetailViewModel

    init(projectId: String, projectName: String) {
        _vm = StateObject(wrappedValue: ProjectDetailViewModel(projectId: projectId, projectName: projectName))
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
                            StatusBadge(label: "En cours")
                            Text("\(vm.branches.count) tâche\(vm.branches.count == 1 ? "" : "s")")
                                .font(.system(size: 12))
                                .foregroundStyle(Color.ttMuted)
                        }
                    }
                    Spacer()
                    if let err = vm.timerError {
                        Text(err).font(.system(size: 11)).foregroundStyle(.red)
                    }
                }

                // ── Budget global ─────────────────────────────────────────────
                BudgetOverviewSection(vm: vm)

                // ── Membres ───────────────────────────────────────────────────
                if !vm.members.isEmpty {
                    MembersSection(members: vm.members)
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
            }
        }
    }
}

// ── Membres ───────────────────────────────────────────────────────────────────

struct MembersSection: View {
    let members: [ProjectMember]

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            TTSectionLabel("Membres")
            FlowLayout(spacing: 8) {
                ForEach(Array(members.enumerated()), id: \.element.id) { idx, member in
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
        }
    }
}

// ── Branch card ───────────────────────────────────────────────────────────────

struct BranchCardView: View {
    let branch: BranchWithStats
    var colorIndex: Int = 0
    @ObservedObject var vm: ProjectDetailViewModel
    @State private var showDetail = false
    @State private var isHovered = false

    var body: some View {
        TTCard {
            VStack(spacing: 14) {
                HStack(spacing: 12) {
                    // Avatar + nom + assigné
                    HStack(spacing: 11) {
                        AvatarView(
                            name: branch.branch_assignments.first?.displayName ?? branch.name,
                            size: 36,
                            colorIndex: colorIndex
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

                    // Stats + bouton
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

                        let isActive = vm.activeTimerBranchId == branch.id
                        let isPausedHere = vm.isPaused && vm.pausedBranchId == branch.id
                        let isStarting = vm.startingBranchId == branch.id
                        let anyBusy = isStarting || vm.startingBranchId != nil

                        if isActive {
                            // ── Timer actif : elapsed + Pause + Arrêter ──────
                            HStack(spacing: 6) {
                                Text(formatElapsed(vm.elapsed))
                                    .font(.system(size: 12, weight: .bold, design: .monospaced))
                                    .foregroundStyle(Color.ttAccent)
                                Button { Task { await vm.pauseTimer() } } label: {
                                    HStack(spacing: 3) {
                                        Image(systemName: "pause.fill").font(.system(size: 8))
                                        Text("Pause").font(.system(size: 11, weight: .semibold))
                                    }
                                    .foregroundStyle(Color.ttAccent)
                                    .padding(.horizontal, 8).padding(.vertical, 4)
                                    .background(Color.ttAccentBg)
                                    .clipShape(RoundedRectangle(cornerRadius: 6))
                                }
                                .buttonStyle(.plain)
                                Button { Task { await vm.stopTimer() } } label: {
                                    HStack(spacing: 3) {
                                        Image(systemName: "stop.fill").font(.system(size: 8))
                                        Text("Arrêter").font(.system(size: 11, weight: .semibold))
                                    }
                                    .foregroundStyle(.red)
                                    .padding(.horizontal, 8).padding(.vertical, 4)
                                    .background(Color.red.opacity(0.08))
                                    .clipShape(RoundedRectangle(cornerRadius: 6))
                                }
                                .buttonStyle(.plain)
                            }
                        } else if isPausedHere {
                            // ── En pause : elapsed + Reprendre + Arrêter ────
                            HStack(spacing: 6) {
                                Text(formatElapsed(vm.elapsed))
                                    .font(.system(size: 12, weight: .bold, design: .monospaced))
                                    .foregroundStyle(Color.ttMuted)
                                Button { Task { await vm.resumeTimer() } } label: {
                                    HStack(spacing: 3) {
                                        Image(systemName: "play.fill").font(.system(size: 8))
                                        Text("Reprendre").font(.system(size: 11, weight: .semibold))
                                    }
                                    .foregroundStyle(Color.ttAccent)
                                    .padding(.horizontal, 8).padding(.vertical, 4)
                                    .background(Color.ttAccentBg)
                                    .clipShape(RoundedRectangle(cornerRadius: 6))
                                }
                                .buttonStyle(.plain)
                                Button { Task { await vm.stopTimer() } } label: {
                                    HStack(spacing: 3) {
                                        Image(systemName: "stop.fill").font(.system(size: 8))
                                        Text("Arrêter").font(.system(size: 11, weight: .semibold))
                                    }
                                    .foregroundStyle(.red)
                                    .padding(.horizontal, 8).padding(.vertical, 4)
                                    .background(Color.red.opacity(0.08))
                                    .clipShape(RoundedRectangle(cornerRadius: 6))
                                }
                                .buttonStyle(.plain)
                            }
                        } else {
                            // ── Inactif : Lancer ─────────────────────────────
                            Button {
                                Task { await vm.startTimer(branchId: branch.id) }
                            } label: {
                                HStack(spacing: 4) {
                                    if isStarting {
                                        ProgressView().controlSize(.mini)
                                    } else {
                                        Image(systemName: "play.fill").font(.system(size: 9))
                                    }
                                    Text("Lancer").font(.system(size: 11, weight: .semibold))
                                }
                                .foregroundStyle(Color.ttAccent)
                                .padding(.horizontal, 10).padding(.vertical, 5)
                                .background(Color.ttAccentBg)
                                .clipShape(RoundedRectangle(cornerRadius: 6))
                            }
                            .buttonStyle(.plain)
                            .disabled(anyBusy)
                        }

                        Button {
                            showDetail = true
                        } label: {
                            Text("Détails")
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(Color.ttMuted)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 5)
                                .background(Color(nsColor: .controlBackgroundColor))
                                .clipShape(RoundedRectangle(cornerRadius: 6))
                        }
                        .buttonStyle(.plain)
                    }
                }

                BudgetBar(pct: branch.consumedPct, height: 6)
            }
        }
        .sheet(isPresented: $showDetail) {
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
                        }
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
                        .disabled(vm.isSaving || vm.newBranchName.isEmpty || vm.newBranchHours.isEmpty)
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

// ── Helpers ───────────────────────────────────────────────────────────────────

private func formatElapsed(_ s: Int) -> String {
    String(format: "%02d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60)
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
