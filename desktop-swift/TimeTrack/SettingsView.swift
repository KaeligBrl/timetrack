import SwiftUI

// ── View Model ────────────────────────────────────────────────────────────────

@MainActor
class SettingsViewModel: ObservableObject {
    @Published var allProjects: [Project] = []
    @Published var membersByProject: [String: [ProjectMember]] = [:]
    @Published var isLoading = false
    @Published var errorMessage: String?
    @Published var statusMessage: String?

    // Préférences (Supabase)
    @Published var weekStart: String = "monday"
    @Published var weekEnd: String = "friday"
    @Published var dayStart: String = "08:30"
    @Published var dayEnd: String = "17:00"
    @Published var tauxHoraire: String = ""
    @Published var isSavingPrefs = false

    private let weekdays = ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"]
    var weekdayLabels: [(value: String, label: String)] {
        zip(weekdays, ["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"]).map { ($0.0, $0.1) }
    }

    func savePrefs() async {
        isSavingPrefs = true; defer { isSavingPrefs = false }
        do {
            let taux = Double(tauxHoraire.replacingOccurrences(of: ",", with: "."))
            let prefs = UserPreferences(weekStart: weekStart, weekEnd: weekEnd,
                                        dayStart: dayStart, dayEnd: dayEnd,
                                        tauxHoraire: taux)
            try await SupabaseService.shared.savePreferences(prefs)
            statusMessage = "Préférences enregistrées"
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.statusMessage = nil }
        } catch {
            errorMessage = "Impossible d'enregistrer"
        }
    }

    func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            // Charger les préférences depuis Supabase
            let prefs = try await SupabaseService.shared.getPreferences()
            weekStart   = prefs.weekStart
            weekEnd     = prefs.weekEnd
            dayStart    = prefs.dayStart
            dayEnd      = prefs.dayEnd
            tauxHoraire = prefs.tauxHoraire.map { String($0) } ?? ""

            allProjects = try await SupabaseService.shared.getAllProjects()
            // Load members for each project
            await withTaskGroup(of: (String, [ProjectMember]).self) { group in
                for p in allProjects {
                    group.addTask {
                        let members = (try? await SupabaseService.shared.getProjectMembers(projectId: p.id)) ?? []
                        return (p.id, members)
                    }
                }
                for await (pid, members) in group {
                    membersByProject[pid] = members
                }
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func archive(project: Project) async {
        do {
            try await SupabaseService.shared.setProjectStatus(project.id, status: "archived")
            await load()
        } catch { errorMessage = "Erreur lors de l'archivage" }
    }

    func reactivate(project: Project) async {
        do {
            try await SupabaseService.shared.setProjectStatus(project.id, status: "active")
            await load()
        } catch { errorMessage = "Erreur lors de la réactivation" }
    }
}

// ── Vue principale ────────────────────────────────────────────────────────────

struct SettingsView: View {
    @StateObject private var vm = SettingsViewModel()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Paramètres").font(.largeTitle.bold())
                    Text("Configuration de votre espace SheTime.").foregroundStyle(.secondary)
                }

                TabView {
                    PreferencesTab(vm: vm).tabItem { Label("Préférences", systemImage: "slider.horizontal.3") }
                    TeamManagementView().tabItem { Label("Équipe", systemImage: "person.2") }
                    ProjectsTab(vm: vm).tabItem { Label("Projets", systemImage: "folder") }
                }
                .frame(minHeight: 400)
            }
            .padding(32)
        }
        .task { await vm.load() }
    }
}

// ── Onglet Préférences ────────────────────────────────────────────────────────

struct PreferencesTab: View {
    @ObservedObject var vm: SettingsViewModel

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            GroupBox {
                VStack(alignment: .leading, spacing: 16) {
                    Text("Calendrier et horaires").font(.headline)

                    HStack(spacing: 16) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Début de semaine").font(.system(size: 12, weight: .medium))
                            Picker("", selection: $vm.weekStart) {
                                ForEach(vm.weekdayLabels, id: \.value) { d in
                                    Text(d.label).tag(d.value)
                                }
                            }
                            .labelsHidden()
                        }
                        .frame(maxWidth: 200)

                        VStack(alignment: .leading, spacing: 4) {
                            Text("Fin de semaine").font(.system(size: 12, weight: .medium))
                            Picker("", selection: $vm.weekEnd) {
                                ForEach(vm.weekdayLabels, id: \.value) { d in
                                    Text(d.label).tag(d.value)
                                }
                            }
                            .labelsHidden()
                        }
                        .frame(maxWidth: 200)
                    }

                    HStack(spacing: 16) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Début de journée").font(.system(size: 12, weight: .medium))
                            TextField("08:30", text: $vm.dayStart)
                                .textFieldStyle(.roundedBorder)
                                .frame(maxWidth: 100)
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Fin de journée").font(.system(size: 12, weight: .medium))
                            TextField("17:00", text: $vm.dayEnd)
                                .textFieldStyle(.roundedBorder)
                                .frame(maxWidth: 100)
                        }
                    }

                    Text("Format horaire HH:MM (ex: 08:30, 17:00)")
                        .font(.system(size: 11))
                        .foregroundStyle(.secondary)
                }
                .padding(8)
            }

            GroupBox {
                VStack(alignment: .leading, spacing: 12) {
                    Text("Facturation").font(.headline)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Taux horaire par défaut").font(.system(size: 12, weight: .medium))
                        HStack(spacing: 6) {
                            TextField("ex : 85", text: $vm.tauxHoraire)
                                .textFieldStyle(.roundedBorder)
                                .frame(maxWidth: 100)
                            Text("€/h HT").font(.system(size: 12)).foregroundStyle(.secondary)
                        }
                        Text("Utilisé pour calculer la rentabilité des projets.")
                            .font(.system(size: 11)).foregroundStyle(.secondary)
                    }
                }
                .padding(8)
            }

            if let msg = vm.statusMessage {
                Text(msg).font(.system(size: 12)).foregroundStyle(.teal)
            }
            if let err = vm.errorMessage {
                Text(err).font(.system(size: 12)).foregroundStyle(.red)
            }

            Button(action: { Task { await vm.savePrefs() } }) {
                if vm.isSavingPrefs {
                    ProgressView().controlSize(.small)
                } else {
                    Text("Enregistrer")
                }
            }
            .buttonStyle(.borderedProminent)
            .tint(.teal)
            .disabled(vm.isSavingPrefs)

            Spacer()
        }
        .padding()
    }
}

// ── Onglet Équipe ─────────────────────────────────────────────────────────────

struct TeamTab: View {
    @ObservedObject var vm: SettingsViewModel

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            if vm.isLoading {
                ProgressView()
            } else {
                ForEach(vm.allProjects.filter { $0.status == "active" }) { project in
                    GroupBox {
                        VStack(alignment: .leading, spacing: 10) {
                            HStack {
                                Circle().fill(Color.teal).frame(width: 8, height: 8)
                                Text(project.name).font(.system(size: 13, weight: .semibold))
                            }
                            let members = vm.membersByProject[project.id] ?? []
                            if members.isEmpty {
                                Text("Aucun membre").font(.system(size: 12)).foregroundStyle(.secondary)
                            } else {
                                VStack(alignment: .leading, spacing: 4) {
                                    ForEach(members) { m in
                                        HStack(spacing: 8) {
                                            Circle()
                                                .fill(Color.teal)
                                                .frame(width: 20, height: 20)
                                                .overlay(Text(String(m.displayName.prefix(1)).uppercased())
                                                    .font(.system(size: 9, weight: .bold)).foregroundStyle(.white))
                                            Text(m.displayName).font(.system(size: 12))
                                            if let email = m.email {
                                                Text("·").foregroundStyle(.secondary)
                                                Text(email).font(.system(size: 11)).foregroundStyle(.secondary)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        .padding(6)
                    }
                }
            }
            Spacer()
        }
        .padding()
    }
}

// ── Onglet Projets ────────────────────────────────────────────────────────────

struct ProjectsTab: View {
    @ObservedObject var vm: SettingsViewModel
    @State private var showCreateProject = false
    @State private var newProjectName = ""
    @State private var newProjectSlug = ""
    @State private var isCreating = false
    @State private var createError: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Text("Tous les projets").font(.headline)
                Spacer()
                Button(action: { showCreateProject.toggle() }) {
                    Label("Nouveau projet", systemImage: "plus")
                }
                .buttonStyle(.borderedProminent)
                .tint(.teal)
                .controlSize(.small)
            }

            if showCreateProject {
                GroupBox {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Créer un projet").font(.system(size: 13, weight: .semibold))
                        TextField("Nom du projet", text: $newProjectName)
                            .textFieldStyle(.roundedBorder)
                            .onChange(of: newProjectName) {
                                newProjectSlug = newProjectName.lowercased()
                                    .replacing(/[^a-z0-9]+/, with: "-")
                                    .trimmingCharacters(in: CharacterSet(charactersIn: "-"))
                            }
                        if let err = createError {
                            Text(err).font(.system(size: 11)).foregroundStyle(.red)
                        }
                        HStack {
                            Button("Créer") {
                                Task {
                                    isCreating = true; defer { isCreating = false }
                                    do {
                                        try await SupabaseService.shared.createProject(name: newProjectName, slug: newProjectSlug)
                                        newProjectName = ""; newProjectSlug = ""
                                        showCreateProject = false
                                        await vm.load()
                                    } catch { createError = error.localizedDescription }
                                }
                            }
                            .buttonStyle(.borderedProminent).tint(.teal)
                            .disabled(newProjectName.isEmpty || newProjectSlug.isEmpty || isCreating)
                            Button("Annuler") { showCreateProject = false }
                                .buttonStyle(.bordered)
                        }
                    }
                    .padding(6)
                }
            }

            if vm.isLoading {
                ProgressView()
            } else {
                VStack(spacing: 1) {
                    ForEach(vm.allProjects) { project in
                        HStack {
                            HStack(spacing: 8) {
                                Circle()
                                    .fill(project.status == "active" ? Color.teal : Color.secondary)
                                    .frame(width: 8, height: 8)
                                Text(project.name).font(.system(size: 13))
                            }
                            Spacer()
                            if project.status == "active" {
                                Button("Archiver") {
                                    Task { await vm.archive(project: project) }
                                }
                                .buttonStyle(.bordered)
                                .controlSize(.small)
                                .foregroundStyle(.orange)
                            } else {
                                Text("Archivé")
                                    .font(.system(size: 11))
                                    .foregroundStyle(.secondary)
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 2)
                                    .background(Color.secondary.opacity(0.1))
                                    .clipShape(Capsule())
                                Button("Réactiver") {
                                    Task { await vm.reactivate(project: project) }
                                }
                                .buttonStyle(.bordered)
                                .controlSize(.small)
                                .foregroundStyle(.teal)
                            }
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 8)
                        .background(Color(NSColor.controlBackgroundColor))
                        .clipShape(RoundedRectangle(cornerRadius: 6))
                    }
                }
            }

            if let err = vm.errorMessage {
                Text(err).font(.system(size: 12)).foregroundStyle(.red)
            }
            Spacer()
        }
        .padding()
    }
}
