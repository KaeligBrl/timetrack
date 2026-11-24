import Foundation
import Combine

final class TimerStateService {
    static let shared = TimerStateService()
    @Published var isRunning: Bool = false

    private var pollTask: Task<Void, Never>?

    private init() {}

    func startPolling() {
        pollTask?.cancel()
        pollTask = Task { [weak self] in
            while !Task.isCancelled {
                do {
                    let entry = try await SupabaseService.shared.getActiveTimer()
                    await MainActor.run { self?.isRunning = entry != nil }
                } catch {}
                try? await Task.sleep(nanoseconds: 5_000_000_000)
            }
        }
    }

    func stopPolling() {
        pollTask?.cancel()
        pollTask = nil
    }
}
