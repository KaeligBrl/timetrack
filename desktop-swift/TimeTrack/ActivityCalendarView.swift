import SwiftUI

// ── Modèle de vue ─────────────────────────────────────────────────────────────

@MainActor
class ActivityCalendarViewModel: ObservableObject {
    @Published var entries: [CalendarEntry] = []
    @Published var isLoading = false
    @Published var viewMode: CalendarMode = .week
    @Published var currentWeekStart: Date = Calendar.current.startOfWeek(for: Date())
    @Published var currentMonthDate: Date = Date()
    @Published var ownOnly: Bool = true

    var projectId: String?
    @Published var dayStartHour: Double = 8.0
    @Published var dayEndHour: Double = 18.0
    @Published var weekStartName: String = "monday"
    @Published var weekEndName: String = "friday"

    private static let dayOrder: [String: Int] = [
        "sunday": 0, "monday": 1, "tuesday": 2, "wednesday": 3,
        "thursday": 4, "friday": 5, "saturday": 6
    ]

    init(projectId: String? = nil) {
        self.projectId = projectId
    }

    func loadPreferences() async {
        let prefs = (try? await SupabaseService.shared.getPreferences()) ?? UserPreferences()
        func parseHour(_ s: String) -> Double {
            let parts = s.split(separator: ":").compactMap { Double($0) }
            guard parts.count == 2 else { return 8 }
            return parts[0] + parts[1] / 60.0
        }
        dayStartHour  = parseHour(prefs.dayStart)
        dayEndHour    = parseHour(prefs.dayEnd)
        weekStartName = prefs.weekStart
        weekEndName   = prefs.weekEnd
    }

    var weekDays: [Date] {
        let startIdx = Self.dayOrder[weekStartName] ?? 1
        let endIdx   = Self.dayOrder[weekEndName]   ?? 5
        let count    = ((endIdx - startIdx + 7) % 7) + 1
        return (0..<count).compactMap { Calendar.current.date(byAdding: .day, value: $0, to: currentWeekStart) }
    }

    var monthDays: [Date?] {
        let cal = Calendar.current
        let comps = cal.dateComponents([.year, .month], from: currentMonthDate)
        guard let firstDay = cal.date(from: comps) else { return [] }
        let weekday = cal.component(.weekday, from: firstDay) // 1=Sunday
        let offset = (weekday - 2 + 7) % 7 // Monday-first
        let range = cal.range(of: .day, in: .month, for: firstDay)!
        var days: [Date?] = Array(repeating: nil, count: offset)
        for d in 0..<range.count {
            days.append(cal.date(byAdding: .day, value: d, to: firstDay))
        }
        while days.count % 7 != 0 { days.append(nil) }
        return days
    }

    func load() async {
        let (from, to): (Date, Date)
        if viewMode == .week {
            from = currentWeekStart
            to = Calendar.current.date(byAdding: .day, value: 7, to: currentWeekStart)!
        } else {
            let cal = Calendar.current
            let comps = cal.dateComponents([.year, .month], from: currentMonthDate)
            let firstDay = cal.date(from: comps)!
            from = cal.date(byAdding: .day, value: -7, to: firstDay)!
            to = cal.date(byAdding: .month, value: 1, to: firstDay)!
        }

        isLoading = true
        defer { isLoading = false }
        do {
            let fetched = try await SupabaseService.shared.getCalendarEntries(
                from: from, to: to, ownOnly: ownOnly, projectId: projectId)
            print("[load] fetched \(fetched.count) entries, was \(entries.count)")
            entries = fetched
            print("[load] entries updated, objectWillChange fired")
        } catch {
            print("Calendar load error:", error)
        }
    }

    func entriesFor(day: Date) -> [MergedBlock] {
        let cal = Calendar.current
        let dayEntries = entries
            .filter { cal.isDate($0.startedAt, inSameDayAs: day) }
            .sorted { $0.startedAt < $1.startedAt }
        return mergeConsecutive(dayEntries)
    }

    struct MergedBlock: Identifiable {
        let id: String
        var lastEntryId: String
        let branchId: String
        let branchName: String
        let branchColor: String?
        let projectName: String
        let startedAt: Date
        var endedAt: Date
        var totalSeconds: Int
        var count: Int
    }

    private func mergeConsecutive(_ sorted: [CalendarEntry]) -> [MergedBlock] {
        // Un seul bloc par tâche par jour, durée totale cumulée
        var byBranch: [String: MergedBlock] = [:]
        var order: [String] = []
        for entry in sorted {
            if var existing = byBranch[entry.branchId] {
                if entry.endedAt > existing.endedAt { existing.endedAt = entry.endedAt }
                existing.lastEntryId   = entry.id
                existing.totalSeconds += entry.durationSeconds
                existing.count        += 1
                byBranch[entry.branchId] = existing
            } else {
                order.append(entry.branchId)
                byBranch[entry.branchId] = MergedBlock(
                    id: entry.id, lastEntryId: entry.id, branchId: entry.branchId,
                    branchName: entry.branchName, branchColor: entry.branchColor,
                    projectName: entry.projectName,
                    startedAt: entry.startedAt, endedAt: entry.endedAt,
                    totalSeconds: entry.durationSeconds, count: 1
                )
            }
        }
        return order.compactMap { byBranch[$0] }
    }

    func updateBlockEnd(blockId: String, day: Date, newEndedAt: Date) async {
        let blocks = entriesFor(day: day)
        guard let block = blocks.first(where: { $0.id == blockId }) else { return }
        do {
            try await SupabaseService.shared.updateTimeEntryEnd(entryId: block.lastEntryId, endedAt: newEndedAt)
            await load()
        } catch {
            print("updateBlockEnd error:", error)
        }
    }

    func updateBlock(blockId: String, day: Date, startedAt: Date, endedAt: Date) async throws {
        print("[updateBlock] blockId=\(blockId) day=\(day) start=\(startedAt) end=\(endedAt)")
        let blocks = entriesFor(day: day)
        print("[updateBlock] found \(blocks.count) blocks for day")
        guard let block = blocks.first(where: { $0.id == blockId }) else {
            print("[updateBlock] ERREUR: bloc introuvable parmi \(blocks.map(\.id))")
            throw NSError(domain: "Calendar", code: -1, userInfo: [NSLocalizedDescriptionKey: "Entrée introuvable"])
        }
        print("[updateBlock] PATCH entryId=\(block.lastEntryId)")
        try await SupabaseService.shared.updateTimeEntry(entryId: block.lastEntryId, startedAt: startedAt, endedAt: endedAt)
        print("[updateBlock] PATCH OK, rechargement...")
        await load()
        print("[updateBlock] rechargement terminé")
    }

    func deleteBlock(blockId: String, day: Date) async {
        let blocks = entriesFor(day: day)
        guard let block = blocks.first(where: { $0.id == blockId }) else { return }
        do {
            try await SupabaseService.shared.deleteTimeEntry(entryId: block.lastEntryId)
            await load()
        } catch {
            print("deleteBlock error:", error)
        }
    }

    func totalSecondsFor(day: Date) -> Int {
        entriesFor(day: day).reduce(0) { $0 + $1.totalSeconds }
    }

    func goBack() {
        if viewMode == .week {
            currentWeekStart = Calendar.current.date(byAdding: .weekOfYear, value: -1, to: currentWeekStart)!
        } else {
            currentMonthDate = Calendar.current.date(byAdding: .month, value: -1, to: currentMonthDate)!
        }
        Task { await load() }
    }

    func goForward() {
        if viewMode == .week {
            currentWeekStart = Calendar.current.date(byAdding: .weekOfYear, value: 1, to: currentWeekStart)!
        } else {
            currentMonthDate = Calendar.current.date(byAdding: .month, value: 1, to: currentMonthDate)!
        }
        Task { await load() }
    }

    func goToday() {
        currentWeekStart = Calendar.current.startOfWeek(for: Date())
        currentMonthDate = Date()
        Task { await load() }
    }

    func formatDuration(_ seconds: Int) -> String {
        let h = seconds / 3600; let m = (seconds % 3600) / 60
        if h > 0 { return "\(h)h\(String(format: "%02d", m))" }
        return "\(m)m"
    }
}

enum CalendarMode { case week, month }

// ── Vue principale ────────────────────────────────────────────────────────────

struct ActivityCalendarView: View {
    @StateObject private var vm: ActivityCalendarViewModel

    init(projectId: String? = nil) {
        _vm = StateObject(wrappedValue: ActivityCalendarViewModel(projectId: projectId))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            CalendarToolbar(vm: vm)
            Divider()
            if vm.isLoading {
                ProgressView().frame(maxWidth: .infinity, minHeight: 200)
            } else if vm.viewMode == .week {
                WeekCalendarView(vm: vm, dayStartHour: vm.dayStartHour)
            } else {
                MonthCalendarView(vm: vm)
            }
        }
        .background(Color(NSColor.controlBackgroundColor))
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .task {
            await vm.loadPreferences()
            await vm.load()
        }
    }
}

// ── Barre d'outils ────────────────────────────────────────────────────────────

struct CalendarToolbar: View {
    @ObservedObject var vm: ActivityCalendarViewModel

    private static let monthFormatter: DateFormatter = {
        let f = DateFormatter(); f.dateFormat = "MMMM yyyy"; f.locale = Locale(identifier: "fr_FR")
        return f
    }()

    var title: String {
        if vm.viewMode == .week {
            let days = vm.weekDays
            guard let first = days.first, let last = days.last else { return "" }
            let df = DateFormatter(); df.locale = Locale(identifier: "fr_FR")
            df.dateFormat = "d MMM"
            return "\(df.string(from: first)) – \(df.string(from: last))"
        } else {
            return Self.monthFormatter.string(from: vm.currentMonthDate).capitalized
        }
    }

    var body: some View {
        HStack(spacing: 8) {
            Text(title)
                .font(.system(size: 13, weight: .semibold))

            Spacer()

            Picker("", selection: $vm.viewMode) {
                Text("Semaine").tag(CalendarMode.week)
                Text("Mois").tag(CalendarMode.month)
            }
            .pickerStyle(.segmented)
            .frame(width: 160)
            .onChange(of: vm.viewMode) { Task { await vm.load() } }

            Toggle("Moi seul", isOn: $vm.ownOnly)
                .toggleStyle(.checkbox)
                .font(.system(size: 12))
                .onChange(of: vm.ownOnly) { Task { await vm.load() } }

            HStack(spacing: 4) {
                Button(action: vm.goBack) {
                    Image(systemName: "chevron.left").font(.system(size: 11))
                }
                .buttonStyle(.plain)
                Button("Aujourd'hui") { vm.goToday() }
                    .buttonStyle(.bordered)
                    .controlSize(.small)
                Button(action: vm.goForward) {
                    Image(systemName: "chevron.right").font(.system(size: 11))
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
    }
}

// ── Vue semaine ───────────────────────────────────────────────────────────────

struct WeekCalendarView: View {
    @ObservedObject var vm: ActivityCalendarViewModel
    let dayStartHour: Double
    private let hourHeight: CGFloat = 52
    private let leftWidth: CGFloat = 44

    private static let dayFmt: DateFormatter = {
        let f = DateFormatter(); f.locale = Locale(identifier: "fr_FR")
        f.dateFormat = "EEE d"; return f
    }()

    // Heures entières visibles entre dayStart et dayEnd
    var visibleHours: [Int] {
        let start = Int(floor(vm.dayStartHour))
        let end   = Int(ceil(vm.dayEndHour))
        return Array(start...end)
    }

    var totalHeight: CGFloat {
        CGFloat(vm.dayEndHour - vm.dayStartHour) * hourHeight
    }

    var body: some View {
        LazyVStack(spacing: 0, pinnedViews: [.sectionHeaders]) {
            Section(header: WeekDayHeader(days: vm.weekDays, leftWidth: leftWidth)) {
                HStack(alignment: .top, spacing: 0) {
                    // ── axe des heures ─────────────────────────────────────
                    ZStack(alignment: .topTrailing) {
                        Color.clear.frame(width: leftWidth, height: totalHeight)
                        // Heure de début exacte
                        Text(formatHour(vm.dayStartHour))
                            .font(.system(size: 9, weight: .medium)).foregroundStyle(.teal)
                            .padding(.trailing, 4)
                            .frame(width: leftWidth, alignment: .trailing)
                            .offset(y: 0)
                        // Heures entières intermédiaires
                        ForEach(visibleHours, id: \.self) { h in
                            let top = (Double(h) - vm.dayStartHour) * Double(hourHeight)
                            if top > 6 && top < Double(totalHeight) - 6 {
                                Text(String(format: "%02dh", h))
                                    .font(.system(size: 9)).foregroundStyle(.secondary)
                                    .padding(.trailing, 4)
                                    .frame(width: leftWidth, alignment: .trailing)
                                    .offset(y: top)
                            }
                        }
                        // Heure de fin exacte
                        Text(formatHour(vm.dayEndHour))
                            .font(.system(size: 9, weight: .medium)).foregroundStyle(.teal)
                            .padding(.trailing, 4)
                            .frame(width: leftWidth, alignment: .trailing)
                            .offset(y: Double(totalHeight))
                    }
                    // ── colonnes jours ─────────────────────────────────────
                    ForEach(vm.weekDays, id: \.self) { day in
                        WeekDayColumn(day: day, entries: vm.entriesFor(day: day),
                                     hourHeight: hourHeight,
                                     dayStartHour: vm.dayStartHour,
                                     dayEndHour: vm.dayEndHour,
                                     vm: vm)
                    }
                }
            }
        }
        .frame(minHeight: 200)
    }

    func formatHour(_ h: Double) -> String {
        let hours = Int(h); let mins = Int((h.truncatingRemainder(dividingBy: 1)) * 60)
        return String(format: "%02d:%02d", hours, mins)
    }
}

struct WeekDayHeader: View {
    let days: [Date]
    let leftWidth: CGFloat

    private static let fmt: DateFormatter = {
        let f = DateFormatter(); f.locale = Locale(identifier: "fr_FR")
        f.dateFormat = "EEE d"; return f
    }()

    var body: some View {
        HStack(spacing: 0) {
            Color.clear.frame(width: leftWidth)
            ForEach(days, id: \.self) { day in
                let isToday = Calendar.current.isDateInToday(day)
                Text(Self.fmt.string(from: day).capitalized)
                    .font(.system(size: 11, weight: isToday ? .bold : .regular))
                    .foregroundStyle(isToday ? Color.teal : .secondary)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
            }
        }
        .background(Color(NSColor.windowBackgroundColor))
    }
}

struct WeekDayColumn: View {
    let day: Date
    let entries: [ActivityCalendarViewModel.MergedBlock]
    let hourHeight: CGFloat
    let dayStartHour: Double
    let dayEndHour: Double
    @ObservedObject var vm: ActivityCalendarViewModel

    var totalHeight: CGFloat { CGFloat(dayEndHour - dayStartHour) * hourHeight }

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .topLeading) {
                // Lignes d'heure entières visibles
                let startH = Int(floor(dayStartHour))
                let endH   = Int(ceil(dayEndHour))
                ForEach(startH...endH, id: \.self) { h in
                    let top = (Double(h) - dayStartHour) * Double(hourHeight)
                    if top >= 0 && top <= Double(totalHeight) {
                        Divider().offset(y: top)
                    }
                }

                // Blocs positionnés à leur heure réelle de début
                ForEach(entries) { block in
                    let cal = Calendar.current
                    let comps = cal.dateComponents([.hour, .minute, .second], from: block.startedAt)
                    let blockStartHour = Double(comps.hour ?? 0) + Double(comps.minute ?? 0) / 60.0 + Double(comps.second ?? 0) / 3600.0
                    let offsetY = max(0, CGFloat(blockStartHour - dayStartHour) * hourHeight)
                    let blockH  = max(20, CGFloat(block.totalSeconds) / 3600.0 * hourHeight)
                    CalendarBlock(
                        block: block,
                        day: day,
                        width: geo.size.width - 2,
                        blockH: blockH,
                        hourHeight: hourHeight,
                        dayStartHour: dayStartHour,
                        dayEndHour: dayEndHour,
                        vm: vm
                    )
                    .offset(x: 1, y: offsetY)
                }
            }
        }
        .frame(maxWidth: .infinity)
        .frame(height: totalHeight)
        .overlay(alignment: .topLeading) {
            if Calendar.current.isDateInToday(day) {
                Rectangle().fill(Color.teal.opacity(0.06)).allowsHitTesting(false)
            }
        }
    }
}

// ── Bloc calendrier redimensionnable ─────────────────────────────────────────

struct CalendarBlock: View {
    let block: ActivityCalendarViewModel.MergedBlock
    let day: Date
    let width: CGFloat
    let blockH: CGFloat
    let hourHeight: CGFloat
    let dayStartHour: Double
    let dayEndHour: Double
    @ObservedObject var vm: ActivityCalendarViewModel

    @State private var dragDelta: CGFloat = 0
    @State private var isDragging = false
    @State private var showEdit = false
    @State private var editEndTime: Date = Date()

    // Durée affichée pendant le drag
    var liveSeconds: Int {
        let extra = Double(dragDelta) / Double(hourHeight) * 3600
        return max(60, block.totalSeconds + Int(extra))
    }

    var body: some View {
        let currentH = blockH + dragDelta
        let clampedH = max(16, min(currentH, CGFloat(dayEndHour - dayStartHour) * hourHeight - blockH + blockH))

        ZStack(alignment: .bottomTrailing) {
            // ── Corps du bloc ──────────────────────────────────────────────
            VStack(alignment: .leading, spacing: 1) {
                Text(block.branchName)
                    .font(.system(size: 10, weight: .semibold))
                    .lineLimit(1)
                if clampedH > 28 {
                    Text(vm.formatDuration(isDragging ? liveSeconds : block.totalSeconds))
                        .font(.system(size: 9))
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 3)
            .padding(.vertical, 2)
            .frame(width: width, height: clampedH, alignment: .topLeading)
            .background(resolvedColor(hex: block.branchColor, name: block.branchName).opacity(isDragging ? 0.9 : 0.75))
            .foregroundStyle(.white)
            .clipShape(RoundedRectangle(cornerRadius: 3))
            .onTapGesture {
                editEndTime = block.endedAt
                showEdit = true
            }

            // ── Handle de redimensionnement ────────────────────────────────
            RoundedRectangle(cornerRadius: 2)
                .fill(Color.white.opacity(0.6))
                .frame(width: 24, height: 4)
                .padding(.bottom, 3)
                .padding(.trailing, 4)
                .gesture(
                    DragGesture(minimumDistance: 2)
                        .onChanged { value in
                            isDragging = true
                            // Snap à 5 minutes
                            let rawDelta = value.translation.height
                            let secsPerPx = 3600.0 / Double(hourHeight)
                            let snappedSecs = (Int(rawDelta * secsPerPx) / 300) * 300
                            dragDelta = CGFloat(snappedSecs) / CGFloat(secsPerPx)
                        }
                        .onEnded { _ in
                            isDragging = false
                            let extraSecs = Int(Double(dragDelta) / Double(hourHeight) * 3600)
                            let newEndedAt = block.endedAt.addingTimeInterval(TimeInterval(extraSecs))
                            dragDelta = 0
                            guard newEndedAt > block.startedAt else { return }
                            Task { await vm.updateBlockEnd(blockId: block.id, day: day, newEndedAt: newEndedAt) }
                        }
                )
                .onHover { hovering in
                    NSCursor.resizeUpDown.set()
                    if !hovering { NSCursor.arrow.set() }
                }
        }
        .popover(isPresented: $showEdit, arrowEdge: .trailing) {
            BlockEditPopover(block: block, day: day, endTime: $editEndTime, vm: vm, isPresented: $showEdit)
        }
        .help("\(block.branchName) · \(block.projectName)\n\(vm.formatDuration(block.totalSeconds))\(block.count > 1 ? " (\(block.count) sessions)" : "")")
    }
}

// ── Popover d'édition ─────────────────────────────────────────────────────────

struct BlockEditPopover: View {
    let block: ActivityCalendarViewModel.MergedBlock
    let day: Date
    @Binding var endTime: Date
    @ObservedObject var vm: ActivityCalendarViewModel
    @Binding var isPresented: Bool

    @State private var startTime: Date = Date()
    @State private var endTimePicker: Date = Date()
    @State private var isSaving = false
    @State private var isDeleting = false
    @State private var showDeleteConfirm = false
    @State private var errorMessage: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            // ── En-tête ───────────────────────────────────────────────────────
            VStack(alignment: .leading, spacing: 2) {
                Text(block.branchName)
                    .font(.system(size: 13, weight: .semibold))
                Text(block.projectName)
                    .font(.system(size: 11))
                    .foregroundStyle(.secondary)
            }

            Divider()

            // ── Pickers Début / Fin ───────────────────────────────────────────
            HStack(spacing: 16) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Début")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(.secondary)
                    DatePicker("", selection: $startTime, displayedComponents: .hourAndMinute)
                        .labelsHidden()
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text("Fin")
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(.secondary)
                    DatePicker("", selection: $endTimePicker, displayedComponents: .hourAndMinute)
                        .labelsHidden()
                }
            }

            // Durée calculée
            let secs = max(0, Int(endTimePicker.timeIntervalSince(startTime)))
            if secs > 0 {
                Text(formatDuration(secs))
                    .font(.system(size: 11, design: .monospaced))
                    .foregroundStyle(.secondary)
            }

            if let err = errorMessage {
                Text(err).font(.system(size: 11)).foregroundStyle(.red)
            }

            Divider()

            // ── Actions ───────────────────────────────────────────────────────
            HStack(spacing: 8) {
                Button(role: .destructive, action: { showDeleteConfirm = true }) {
                    if isDeleting {
                        ProgressView().controlSize(.mini)
                    } else {
                        Image(systemName: "trash")
                    }
                }
                .buttonStyle(.bordered)
                .controlSize(.small)
                .disabled(isSaving || isDeleting)

                Spacer()

                Button("Annuler") { isPresented = false }
                    .buttonStyle(.plain)
                    .foregroundStyle(.secondary)
                    .controlSize(.small)
                    .disabled(isSaving || isDeleting)

                Button("Enregistrer") {
                    errorMessage = nil
                    isSaving = true
                    Task {
                        defer { isSaving = false }
                        do {
                            try await vm.updateBlock(blockId: block.id, day: day,
                                                     startedAt: combine(day: day, time: startTime),
                                                     endedAt: combine(day: day, time: endTimePicker))
                            isPresented = false
                        } catch {
                            errorMessage = error.localizedDescription
                        }
                    }
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.small)
                .tint(.teal)
                .disabled(isSaving || isDeleting || endTimePicker <= startTime)
            }
        }
        .padding(16)
        .frame(width: 260)
        .onAppear {
            startTime   = block.startedAt
            endTimePicker = block.endedAt
        }
        .confirmationDialog("Supprimer cette entrée ?", isPresented: $showDeleteConfirm, titleVisibility: .visible) {
            Button("Supprimer", role: .destructive) {
                isDeleting = true
                Task {
                    defer { isDeleting = false }
                    await vm.deleteBlock(blockId: block.id, day: day)
                    isPresented = false
                }
            }
            Button("Annuler", role: .cancel) {}
        } message: {
            Text("Cette action est irréversible.")
        }
    }

    private func combine(day: Date, time: Date) -> Date {
        let cal = Calendar.current
        var t = cal.dateComponents([.hour, .minute], from: time)
        let d = cal.dateComponents([.year, .month, .day], from: day)
        t.year = d.year; t.month = d.month; t.day = d.day
        return cal.date(from: t) ?? time
    }

    private func formatDuration(_ s: Int) -> String {
        let h = s / 3600; let m = (s % 3600) / 60
        if h > 0 { return "\(h)h \(String(format: "%02d", m))m" }
        return "\(m)m"
    }
}

// ── Vue mois ──────────────────────────────────────────────────────────────────

struct MonthCalendarView: View {
    @ObservedObject var vm: ActivityCalendarViewModel
    private let columns = Array(repeating: GridItem(.flexible(), spacing: 1), count: 7)
    private let dayNames = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"]

    var body: some View {
        VStack(spacing: 0) {
            // En-têtes jours
            HStack(spacing: 0) {
                ForEach(dayNames, id: \.self) { d in
                    Text(d)
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                }
            }
            Divider()

            // Grille
            let weeks = vm.monthDays.chunks(of: 7)
            VStack(spacing: 1) {
                ForEach(Array(weeks.enumerated()), id: \.offset) { _, week in
                    HStack(spacing: 1) {
                        ForEach(0..<7, id: \.self) { idx in
                            if let day = week[idx] {
                                MonthDayCell(day: day, entries: vm.entriesFor(day: day), vm: vm)
                            } else {
                                Color(NSColor.separatorColor).opacity(0.05)
                                    .frame(maxWidth: .infinity, minHeight: 70)
                            }
                        }
                    }
                }
            }
        }
        .padding(.horizontal, 4)
        .padding(.bottom, 8)
    }
}

struct MonthDayCell: View {
    let day: Date
    let entries: [ActivityCalendarViewModel.MergedBlock]
    @ObservedObject var vm: ActivityCalendarViewModel

    var total: Int { entries.reduce(0) { $0 + $1.totalSeconds } }
    var isToday: Bool { Calendar.current.isDateInToday(day) }
    var dayNum: Int { Calendar.current.component(.day, from: day) }

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack {
                Text("\(dayNum)")
                    .font(.system(size: 11, weight: isToday ? .bold : .regular))
                    .foregroundStyle(isToday ? .white : .primary)
                    .padding(3)
                    .background(isToday ? Color.teal : Color.clear)
                    .clipShape(Circle())
                Spacer()
                if total > 0 {
                    Text(vm.formatDuration(total))
                        .font(.system(size: 9, design: .monospaced))
                        .foregroundStyle(.secondary)
                }
            }

            ForEach(entries.prefix(3)) { e in
                let c = resolvedColor(hex: e.branchColor, name: e.branchName)
                Text(e.branchName)
                    .font(.system(size: 9))
                    .lineLimit(1)
                    .padding(.horizontal, 4)
                    .padding(.vertical, 1)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(c.opacity(0.18))
                    .foregroundStyle(c)
                    .clipShape(RoundedRectangle(cornerRadius: 2))
            }
            if entries.count > 3 {
                Text("+\(entries.count - 3)")
                    .font(.system(size: 9))
                    .foregroundStyle(.secondary)
            }

            Spacer(minLength: 0)
        }
        .padding(4)
        .frame(maxWidth: .infinity, minHeight: 70, alignment: .topLeading)
        .background(Color(NSColor.controlBackgroundColor))
    }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

extension Calendar {
    func startOfWeek(for date: Date) -> Date {
        // Semaine commençant le lundi
        var comps = dateComponents([.yearForWeekOfYear, .weekOfYear], from: date)
        comps.weekday = 2 // lundi
        return self.date(from: comps) ?? date
    }
}

extension Array {
    func chunks(of size: Int) -> [[Element]] {
        stride(from: 0, to: count, by: size).map { Array(self[$0 ..< Swift.min($0 + size, count)]) }
    }
}
