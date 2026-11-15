import SwiftUI

struct ProjectDetailView: View {
    @StateObject private var vm: ProjectDetailViewModel

    init(projectId: String, projectName: String) {
        _vm = StateObject(wrappedValue: ProjectDetailViewModel(projectId: projectId, projectName: projectName))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 32) {

                // ── Header ────────────────────────────────────────────────────
                VStack(alignment: .leading, spacing: 4) {
                    Text(vm.projectName)
                        .font(.largeTitle.bold())
                    Text("\(vm.branches.count) \(vm.branches.count == 1 ? "tâche" : "tâches")")
                        .foregroundStyle(.secondary)
                }

                // ── Budget overview ───────────────────────────────────────────
                BudgetOverviewSection(vm: vm)

                // ── Membres ───────────────────────────────────────────────────
                MembersSection(members: vm.members)

                // ── Tâches ────────────────────────────────────────────────────
                if !vm.branches.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        SectionTitle("Tâches")
                        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                            ForEach(vm.branches) { branch in
                                BranchCardView(branch: branch, vm: vm)
                            }
                        }
                    }
                }

                // ── Créer une tâche ───────────────────────────────────────────
                CreateBranchSection(vm: vm)

                // ── Calendrier d'activité ─────────────────────────────────────
                VStack(alignment: .leading, spacing: 8) {
                    SectionTitle("Calendrier d'activité")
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
        .task { await vm.load() }
        .overlay {
            if vm.isLoading { ProgressView() }
        }
    }
}

// ── Budget Overview ───────────────────────────────────────────────────────────

struct BudgetOverviewSection: View {
    @ObservedObject var vm: ProjectDetailViewModel

    var body: some View {
        GroupBox {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Budget consommé")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundStyle(.secondary)
                            .tracking(0.5)
                        Text("\(vm.consumedPct)%")
                            .font(.system(size: 28, weight: .bold))
                    }
                    Spacer()
                    VStack(alignment: .trailing, spacing: 4) {
                        statBadge(label: "Alloué", value: vm.formatDuration(vm.totalAllocatedSeconds))
                        statBadge(label: "Consommé", value: vm.formatDuration(vm.totalLoggedSeconds))
                        statBadge(label: "Restant", value: vm.formatDuration(max(0, vm.totalAllocatedSeconds - vm.totalLoggedSeconds)))
                    }
                }
                GeometryReader { geo in
                    ZStack(alignment: .leading) {
                        RoundedRectangle(cornerRadius: 4)
                            .fill(Color.secondary.opacity(0.15))
                            .frame(height: 8)
                        RoundedRectangle(cornerRadius: 4)
                            .fill(vm.consumedPct > 90 ? Color.red : Color.teal)
                            .frame(width: geo.size.width * CGFloat(vm.consumedPct) / 100, height: 8)
                    }
                }
                .frame(height: 8)
            }
            .padding(4)
        }
    }

    @ViewBuilder
    func statBadge(label: String, value: String) -> some View {
        HStack(spacing: 6) {
            Text(label)
                .font(.system(size: 11))
                .foregroundStyle(.secondary)
            Text(value)
                .font(.system(size: 11, weight: .semibold, design: .monospaced))
        }
    }
}

// ── Membres ───────────────────────────────────────────────────────────────────

struct MembersSection: View {
    let members: [ProjectMember]

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionTitle("Membres")
            if members.isEmpty {
                Text("Aucun membre")
                    .font(.system(size: 13))
                    .foregroundStyle(.secondary)
            } else {
                FlowLayout(spacing: 8) {
                    ForEach(members) { member in
                        HStack(spacing: 6) {
                            Circle()
                                .fill(Color.teal)
                                .frame(width: 22, height: 22)
                                .overlay(
                                    Text(String(member.displayName.prefix(1)).uppercased())
                                        .font(.system(size: 10, weight: .bold))
                                        .foregroundStyle(.white)
                                )
                            Text(member.displayName)
                                .font(.system(size: 12))
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(Color.secondary.opacity(0.08))
                        .clipShape(Capsule())
                    }
                }
            }
        }
    }
}

// ── Branch card ───────────────────────────────────────────────────────────────

struct BranchCardView: View {
    let branch: BranchWithStats
    @ObservedObject var vm: ProjectDetailViewModel
    @State private var showDetail = false

    var body: some View {
        GroupBox {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(branch.name)
                        .font(.system(size: 13, weight: .semibold))
                        .lineLimit(2)
                    Spacer()
                    Button("Détails") { showDetail = true }
                        .font(.system(size: 11))
                        .buttonStyle(.plain)
                        .foregroundStyle(.teal)
                }

                // Barre de progression
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text("\(branch.consumedPct)% consommé")
                            .font(.system(size: 11))
                            .foregroundStyle(.secondary)
                        Spacer()
                        Text(vm.formatDuration(branch.remainingSeconds) + " restant")
                            .font(.system(size: 11, design: .monospaced))
                            .foregroundStyle(.secondary)
                    }
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            RoundedRectangle(cornerRadius: 3)
                                .fill(Color.secondary.opacity(0.15))
                                .frame(height: 5)
                            RoundedRectangle(cornerRadius: 3)
                                .fill(branch.consumedPct > 100 ? Color.red : Color.teal)
                                .frame(width: geo.size.width * CGFloat(min(branch.consumedPct, 100)) / 100, height: 5)
                        }
                    }
                    .frame(height: 5)
                }

                // Assignés
                if branch.branch_assignments.isEmpty {
                    Text("Aucun membre assigné")
                        .font(.system(size: 11))
                        .foregroundStyle(.secondary)
                } else {
                    VStack(alignment: .leading, spacing: 2) {
                        ForEach(branch.branch_assignments, id: \.user_id) { a in
                            Text("· \(a.displayName)")
                                .font(.system(size: 11))
                                .foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .padding(4)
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

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle("Nouvelle tâche")
            GroupBox {
                VStack(alignment: .leading, spacing: 10) {
                    TextField("Nom de la tâche", text: $vm.newBranchName)
                        .textFieldStyle(.roundedBorder)
                    TextField("Heures allouées (ex: 8)", text: $vm.newBranchHours)
                        .textFieldStyle(.roundedBorder)
                    if let err = vm.errorMessage {
                        Text(err).font(.system(size: 11)).foregroundStyle(.red)
                    }
                    if vm.saveSuccess {
                        Text("Tâche créée !").font(.system(size: 11)).foregroundStyle(.teal)
                    }
                    Button(action: { Task { await vm.createBranch() } }) {
                        if vm.isSaving {
                            ProgressView().controlSize(.small)
                        } else {
                            Text("Créer la tâche")
                                .frame(maxWidth: .infinity)
                        }
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(.teal)
                    .disabled(vm.isSaving || vm.newBranchName.isEmpty || vm.newBranchHours.isEmpty)
                }
                .padding(4)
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
            SectionTitle("Assigner un membre à une tâche")
            GroupBox {
                VStack(alignment: .leading, spacing: 10) {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Tâche").font(.system(size: 12, weight: .medium))
                            Picker("", selection: $selectedBranchId) {
                                Text("Choisir une tâche").tag("")
                                ForEach(vm.branches) { b in
                                    Text(b.name).tag(b.id)
                                }
                            }
                            .labelsHidden()
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Membre").font(.system(size: 12, weight: .medium))
                            Picker("", selection: $selectedMemberId) {
                                Text("Choisir un membre").tag("")
                                ForEach(vm.members) { m in
                                    Text(m.displayName).tag(m.id)
                                }
                            }
                            .labelsHidden()
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text("").font(.system(size: 12))
                            Button(action: assign) {
                                if isAssigning {
                                    ProgressView().controlSize(.small)
                                } else {
                                    Text("Assigner")
                                }
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(.teal)
                            .disabled(isAssigning || selectedBranchId.isEmpty || selectedMemberId.isEmpty)
                        }
                    }
                    if let err = assignError {
                        Text(err).font(.system(size: 11)).foregroundStyle(.red)
                    }
                    if assignSuccess {
                        Text("Membre assigné !").font(.system(size: 11)).foregroundStyle(.teal)
                    }
                }
                .padding(4)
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
                assignError = "Impossible d'assigner ce membre (peut-être déjà assigné ?)"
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
            SectionTitle("Historique")
            if history.isEmpty {
                Text("Aucune session enregistrée")
                    .font(.system(size: 13))
                    .foregroundStyle(.secondary)
            } else {
                Table(history) {
                    TableColumn("Tâche") { e in Text(e.branchName).font(.system(size: 13)) }
                    TableColumn("Membre") { e in Text(e.userName).font(.system(size: 13)).foregroundStyle(.secondary) }
                    TableColumn("Date") { e in Text(e.startedAt, style: .date).font(.system(size: 13)).foregroundStyle(.secondary) }
                    TableColumn("Durée") { e in
                        Text(vm.formatDuration(e.totalSeconds))
                            .font(.system(size: 13, design: .monospaced).bold())
                            .monospacedDigit()
                    }
                }
                .frame(minHeight: 240)
            }
        }
    }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

struct SectionTitle: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text.uppercased())
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(.secondary)
            .tracking(0.8)
    }
}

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
