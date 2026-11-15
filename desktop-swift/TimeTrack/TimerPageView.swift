import SwiftUI

struct TimerPageView: View {
    @StateObject private var vm = TimerViewModel()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {

                VStack(alignment: .leading, spacing: 4) {
                    Text("Timer").font(.largeTitle.bold())
                    Text("Démarrez et gérez votre suivi de temps.").foregroundStyle(.secondary)
                }

                // ── Timer actif ───────────────────────────────────────────────
                if let entry = vm.activeEntry {
                    GroupBox {
                        VStack(alignment: .leading, spacing: 16) {
                            Label("TIMER ACTIF", systemImage: "circle.fill")
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(.teal)

                            HStack(alignment: .top) {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(entry.branches?.name ?? "—")
                                        .font(.system(size: 20, weight: .bold))
                                    Text(entry.branches?.projects?.name ?? "")
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                Text(formatElapsed(vm.elapsed))
                                    .font(.system(size: 48, weight: .bold, design: .monospaced))
                                    .monospacedDigit()
                            }

                            Button(action: { Task { await vm.stop() } }) {
                                Label("Arrêter le timer", systemImage: "stop.fill")
                                    .frame(maxWidth: .infinity)
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(.red)
                            .controlSize(.large)
                        }
                        .padding(8)
                    }
                } else {
                    GroupBox {
                        HStack(spacing: 12) {
                            Image(systemName: "clock").font(.system(size: 28)).foregroundStyle(.secondary)
                            VStack(alignment: .leading) {
                                Text("Aucun timer actif").font(.headline)
                                Text("Sélectionnez un projet et une tâche ci-dessous pour démarrer.")
                                    .font(.system(size: 12)).foregroundStyle(.secondary)
                            }
                        }
                        .padding(8)
                    }
                }

                // ── Démarrer un timer ─────────────────────────────────────────
                if vm.activeEntry == nil {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Démarrer un timer").font(.headline)

                        if vm.projects.isEmpty {
                            Text(vm.isLoading ? "Chargement…" : "Aucun projet actif")
                                .foregroundStyle(.secondary).font(.system(size: 13))
                        } else {
                            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                                ForEach(vm.projects) { project in
                                    ProjectTimerCard(project: project, vm: vm)
                                }
                            }
                        }
                    }
                }

                if let err = vm.errorMessage {
                    Text(err).font(.system(size: 12)).foregroundStyle(.red)
                }
            }
            .padding(32)
        }
        .task { await vm.load() }
        .overlay { if vm.isLoading { ProgressView() } }
    }

    func formatElapsed(_ s: Int) -> String {
        String(format: "%02d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60)
    }
}

struct ProjectTimerCard: View {
    let project: Project
    @ObservedObject var vm: TimerViewModel

    var isExpanded: Bool { vm.selectedProject == project.id }
    var branches: [Branch]  { vm.branches[project.id] ?? [] }

    var body: some View {
        GroupBox {
            VStack(alignment: .leading, spacing: 10) {
                Button(action: {
                    if isExpanded {
                        vm.selectedProject = nil
                    } else {
                        vm.selectedProject = project.id
                        Task { await vm.loadBranches(project: project) }
                    }
                }) {
                    HStack {
                        Circle().fill(.teal).frame(width: 8, height: 8)
                        Text(project.name).font(.system(size: 13, weight: .semibold)).foregroundStyle(.primary)
                        Spacer()
                        Image(systemName: isExpanded ? "chevron.up" : "chevron.down")
                            .font(.system(size: 11)).foregroundStyle(.secondary)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)

                if isExpanded {
                    if vm.loadingBranches == project.id {
                        ProgressView().controlSize(.mini).padding(.leading, 16)
                    } else if branches.isEmpty {
                        Text("Aucune tâche").font(.system(size: 12)).foregroundStyle(.secondary).padding(.leading, 16)
                    } else {
                        VStack(alignment: .leading, spacing: 4) {
                            ForEach(branches) { branch in
                                Button(action: { Task { await vm.start(branch: branch) } }) {
                                    HStack {
                                        Image(systemName: "play.fill").font(.system(size: 10)).foregroundStyle(.teal)
                                        Text(branch.name).font(.system(size: 12)).foregroundStyle(.primary)
                                        Spacer()
                                    }
                                    .padding(.horizontal, 8).padding(.vertical, 5)
                                    .background(Color.teal.opacity(0.06))
                                    .clipShape(RoundedRectangle(cornerRadius: 6))
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
            }
            .padding(4)
        }
    }
}
