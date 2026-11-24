import Foundation
import Combine

final class TimerStateService {
    static let shared = TimerStateService()
    @Published var isRunning: Bool = false
    private init() {}
}
