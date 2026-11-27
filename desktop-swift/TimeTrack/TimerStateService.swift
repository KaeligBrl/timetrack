import Foundation
import Combine

final class TimerStateService {
    static let shared = TimerStateService()
    @Published var isRunning: Bool = false

    private var pollTask: Task<Void, Never>?

    private init() {}

    func startPolling() {
        pollTask?.cancel()
        pollTask = Task {
            while !Task.isCancelled {
                do {
                    if let entry = try await SupabaseService.shared.getActiveTimer() {
                        await TimerStateService.shared.autoStopIfOverdue(entry: entry)
                        await MainActor.run {
                            TimerStateService.shared.isRunning = true
                        }
                    } else {
                        await MainActor.run {
                            TimerStateService.shared.isRunning = false
                        }
                    }
                } catch {}
                try? await Task.sleep(nanoseconds: 5_000_000_000)
            }
        }
    }

    // Vérifie si le timer actif a dépassé l'heure de fin de journée configurée
    // et le stoppe rétroactivement si c'est le cas.
    private func autoStopIfOverdue(entry: TimeEntry) async {
        let prefs = (try? await SupabaseService.shared.getPreferences()) ?? UserPreferences()
        guard let dayEnd = parseDayEnd(prefs.dayEnd, referenceDate: parseDate(entry.started_at) ?? Date()) else { return }
        guard dayEnd < Date() else { return } // pas encore dépassé

        let duration = max(0, Int(dayEnd.timeIntervalSince(parseDate(entry.started_at) ?? dayEnd)))
        try? await SupabaseService.shared.updateTimeEntry(entryId: entry.id, startedAt: parseDate(entry.started_at) ?? dayEnd, endedAt: dayEnd)

        await MainActor.run {
            TimerStateService.shared.isRunning = false
        }
    }

    private func parseDayEnd(_ timeStr: String, referenceDate: Date) -> Date? {
        let parts = timeStr.split(separator: ":").compactMap { Int($0) }
        guard parts.count >= 2 else { return nil }
        var comps = Calendar.current.dateComponents([.year, .month, .day], from: referenceDate)
        comps.hour = parts[0]; comps.minute = parts[1]; comps.second = 0
        return Calendar.current.date(from: comps)
    }

    private func parseDate(_ str: String) -> Date? {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: str) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: str)
    }

    func stopPolling() {
        pollTask?.cancel()
        pollTask = nil
    }
}
