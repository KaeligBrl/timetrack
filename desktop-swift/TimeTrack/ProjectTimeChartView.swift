import SwiftUI
import Charts

struct ProjectTimeChartView: View {
    let totals: [ProjectTimeTotal]

    private func formatHours(_ seconds: Int) -> String {
        let h = seconds / 3600
        let m = (seconds % 3600) / 60
        if h == 0 { return "\(m)m" }
        if m == 0 { return "\(h)h" }
        return "\(h)h\(m)m"
    }

    var body: some View {
        TTCard {
            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    TTSectionLabel("Temps par projet")
                    Text("Total des heures enregistrées sur chaque projet")
                        .font(.system(size: 11))
                        .foregroundStyle(Color.ttMuted)
                }

                Chart(totals) { item in
                    BarMark(
                        x: .value("Projet", item.name.count > 14 ? String(item.name.prefix(12)) + "…" : item.name),
                        y: .value("Heures", item.totalSeconds)
                    )
                    .foregroundStyle(Color.ttAccent.gradient)
                    .cornerRadius(4)
                    .annotation(position: .top, alignment: .center) {
                        Text(formatHours(item.totalSeconds))
                            .font(.system(size: 9, weight: .semibold))
                            .foregroundStyle(Color.ttMuted)
                    }
                }
                .chartYAxis {
                    AxisMarks { value in
                        AxisValueLabel {
                            if let v = value.as(Int.self) {
                                Text(formatHours(v))
                                    .font(.system(size: 10))
                                    .foregroundStyle(Color.ttMuted)
                            }
                        }
                        AxisGridLine(stroke: StrokeStyle(dash: [4]))
                            .foregroundStyle(Color.ttBorder)
                    }
                }
                .chartXAxis {
                    AxisMarks { _ in
                        AxisValueLabel()
                            .font(.system(size: 10))
                    }
                }
                .frame(height: 180)
            }
            .padding(4)
        }
    }
}
